import {
  BadRequestException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ValidationFailedException } from '../../common/validation/validation-failed.exception';
import type { User, ZatcaSetting } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  ZATCA_API_CLIENT,
  type ZatcaApiClient,
  type ZatcaResponse,
} from '../api/zatca-api-client';
import { sellerOf } from '../documents/document-input.mapper';
import { FIRST_PREVIOUS_HASH } from '../invoice/first-hash';
import { parseCertificate } from '../invoice/certificate-info';
import {
  INVOICE_XML_BUILDER,
  type InvoiceXmlBuilder,
} from '../invoice/ubl-invoice-builder';
import { XADES_SIGNER, type InvoiceSigner } from '../invoice/xades-signer';
import { ZatcaConfig } from '../zatca-config';
import { complianceSamples } from './compliance-samples';
import { CSR_BUILDER, type CsrBuilder } from './csr-builder';
import { ComplianceCsidDto } from './dto/compliance-csid.dto';
import { KEY_PAIR_GENERATOR, type KeyPairGenerator } from './key-pair';
import { ZatcaCredentials } from './zatca-credentials';

const VAT_NUMBER = /^3\d{13}3$/;

const failure = (path: string, message: string) =>
  new ValidationFailedException([
    { path, rule: 'custom', args: {}, fallback: message },
  ]);

/** The first readable text of a ZATCA error body. */
function messageOf(response: ZatcaResponse): string {
  const body = response.body ?? {};
  const results = body.validationResults as
    { errorMessages?: Array<{ message?: string }> } | undefined;
  const text =
    results?.errorMessages?.[0]?.message ??
    (typeof body.message === 'string' ? body.message : undefined) ??
    (typeof body.error === 'string' ? body.error : undefined);
  return text ?? `ZATCA answered HTTP ${response.status}`;
}

const accepted = (response: ZatcaResponse) =>
  (response.status === 200 || response.status === 202) &&
  (response.body?.validationResults as { status?: string } | undefined)
    ?.status !== 'ERROR';

/** Onboarding of one business: keys and CSR, compliance CSID, compliance checks, production CSID. */
@Injectable()
export class ZatcaOnboardingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ZatcaConfig,
    private readonly credentials: ZatcaCredentials,
    @Inject(KEY_PAIR_GENERATOR) private readonly keys: KeyPairGenerator,
    @Inject(CSR_BUILDER) private readonly csrBuilder: CsrBuilder,
    @Inject(ZATCA_API_CLIENT) private readonly api: ZatcaApiClient,
    @Inject(INVOICE_XML_BUILDER) private readonly builder: InvoiceXmlBuilder,
    @Inject(XADES_SIGNER) private readonly signer: InvoiceSigner,
  ) {}

  async status(userId: string) {
    const setting = await this.prisma.zatcaSetting.findUnique({
      where: { userId },
    });
    return this.present(setting);
  }

  /** Creates a key pair and a CSR, and exchanges them with the one-time password for the compliance CSID. */
  async requestComplianceCsid(user: User, dto: ComplianceCsidDto) {
    const existing = await this.prisma.zatcaSetting.findUnique({
      where: { userId: user.id },
    });
    if (existing?.status === 'active') {
      throw new BadRequestException('zatca.already_onboarded');
    }
    const vatNumber = user.taxNumber ?? '';
    if (!VAT_NUMBER.test(vatNumber)) {
      throw failure(
        'tax_number',
        'The business tax number must be 15 digits, starting and ending with 3.',
      );
    }
    const organizationUnitName =
      dto.organization_unit_name ?? user.username ?? 'Main';
    // The 11th digit of the VAT number is 1 for a branch, which then needs its 10-digit TIN as unit name.
    if (vatNumber[10] === '1' && !/^\d{10}$/.test(organizationUnitName)) {
      throw failure(
        'organization_unit_name',
        'A branch must send its 10-digit number as organization_unit_name.',
      );
    }
    const subject = {
      vatNumber,
      egsSerialNumber:
        dto.egs_serial_number ?? `1-WithU|2-1.0|3-${randomUUID()}`,
      commonName: dto.common_name ?? `EGS1-${vatNumber}`,
      organizationUnitName,
      organizationName: user.companyName ?? user.username ?? '',
      invoiceTypes: dto.invoice_types ?? '1100',
      registeredAddress:
        [user.nationalAddressStreet, user.nationalAddressNeighborhood]
          .filter(Boolean)
          .join(' ') || 'Saudi Arabia',
      businessCategory: dto.business_category ?? 'Short-term rental',
    };
    const privateKey = this.keys.generatePrivateKeyPem();
    const csr = this.csrBuilder.build(
      privateKey,
      subject,
      this.config.environment,
    );

    const response = await this.gateway(() =>
      this.api.requestComplianceCsid(csr, dto.otp),
    );
    const csid = this.readCsid(response);
    if (!csid) throw failure('otp', messageOf(response));

    const data = {
      environment: this.config.environment,
      status: 'compliance' as const,
      egsSerialNumber: subject.egsSerialNumber,
      commonName: subject.commonName,
      organizationUnitName: subject.organizationUnitName,
      invoiceTypes: subject.invoiceTypes,
      csr,
      privateKey: this.credentials.encrypt(privateKey),
      complianceCertificate: this.credentials.encrypt(csid.certificate),
      complianceSecret: this.credentials.encrypt(csid.secret),
      complianceRequestId: csid.requestId,
      productionCertificate: null,
      productionSecret: null,
      certificateExpiresAt: null,
      lastIcv: 0,
      lastInvoiceHash: null,
    };
    const saved = await this.prisma.zatcaSetting.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...data },
      update: data,
    });
    return this.present(saved);
  }

  /** Runs the compliance checks with signed samples, then requests the production CSID. */
  async requestProductionCsid(user: User) {
    const setting = await this.prisma.zatcaSetting.findUnique({
      where: { userId: user.id },
    });
    if (setting?.status === 'active') {
      throw new BadRequestException('zatca.already_onboarded');
    }
    const stage = setting && this.credentials.forCompliance(setting);
    if (!setting || setting.status !== 'compliance' || !stage) {
      throw new BadRequestException('zatca.compliance_required');
    }

    await this.runComplianceChecks(setting, user, stage);

    const response = await this.gateway(() =>
      this.api.requestProductionCsid(
        stage.api,
        setting.complianceRequestId ?? '',
      ),
    );
    const csid = this.readCsid(response);
    if (!csid) throw failure('compliance', messageOf(response));

    const saved = await this.prisma.zatcaSetting.update({
      where: { userId: user.id },
      data: {
        status: 'active',
        productionCertificate: this.credentials.encrypt(csid.certificate),
        productionSecret: this.credentials.encrypt(csid.secret),
        certificateExpiresAt: parseCertificate(csid.certificate).validTo,
        lastIcv: 0,
        lastInvoiceHash: null,
      },
    });
    return this.present(saved);
  }

  private async runComplianceChecks(
    setting: ZatcaSetting,
    user: User,
    stage: NonNullable<ReturnType<ZatcaCredentials['forCompliance']>>,
  ): Promise<void> {
    let previousHash = FIRST_PREVIOUS_HASH;
    const failures: string[] = [];
    const samples = complianceSamples(setting.invoiceTypes, sellerOf(user));
    for (const [index, sample] of samples.entries()) {
      const uuid = randomUUID();
      const signed = this.signer.sign(
        this.builder.build({
          ...sample,
          uuid,
          icv: index + 1,
          previousHash,
        }),
        stage.signing,
        new Date(),
      );
      previousHash = signed.invoiceHash;
      const response = await this.gateway(() =>
        this.api.checkCompliance(stage.api, {
          invoiceHash: signed.invoiceHash,
          uuid,
          invoice: Buffer.from(signed.xml).toString('base64'),
        }),
      );
      if (!accepted(response)) {
        failures.push(`${sample.number}: ${messageOf(response)}`);
      }
    }
    if (failures.length > 0) throw failure('compliance', failures.join(' | '));
  }

  /** ZATCA returns the base64 certificate text base64-encoded once more. */
  private readCsid(response: ZatcaResponse) {
    const body = response.body;
    if (
      response.status !== 200 ||
      typeof body?.binarySecurityToken !== 'string' ||
      typeof body.secret !== 'string'
    ) {
      return null;
    }
    return {
      certificate: Buffer.from(body.binarySecurityToken, 'base64').toString(
        'utf8',
      ),
      secret: body.secret,
      requestId:
        typeof body.requestID === 'string' || typeof body.requestID === 'number'
          ? String(body.requestID)
          : '',
    };
  }

  private async gateway(call: () => Promise<ZatcaResponse>) {
    try {
      return await call();
    } catch {
      throw new ServiceUnavailableException('zatca.gateway_unreachable');
    }
  }

  private present(setting: ZatcaSetting | null) {
    return {
      onboarding_status: setting?.status ?? 'not_started',
      environment: setting?.environment ?? this.config.environment,
      egs_serial_number: setting?.egsSerialNumber ?? null,
      common_name: setting?.commonName ?? null,
      organization_unit_name: setting?.organizationUnitName ?? null,
      invoice_types: setting?.invoiceTypes ?? null,
      has_compliance_csid: Boolean(setting?.complianceCertificate),
      has_production_csid: Boolean(setting?.productionCertificate),
      certificate_expires_at: setting?.certificateExpiresAt ?? null,
      last_icv: setting?.lastIcv ?? 0,
    };
  }
}
