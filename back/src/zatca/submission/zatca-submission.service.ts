import { Inject, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ZATCA_API_CLIENT, type ZatcaApiClient } from '../api/zatca-api-client';
import { ZatcaCredentials } from '../onboarding/zatca-credentials';
import { interpretResponse } from './response-interpreter';

const OPEN = ['pending', 'failed'] as const;

/** The QR payload ZATCA stamped into a cleared invoice. */
const clearedQr = (xml: string) =>
  /<cbc:ID>QR<\/cbc:ID>[\s\S]*?<cbc:EmbeddedDocumentBinaryObject[^>]*>([^<]+)</
    .exec(xml)?.[1]
    ?.trim();

/**
 * Sends one document to ZATCA and stores the answer. Safe to run again: a document that was
 * accepted or refused is never sent twice. A technical failure marks the document `failed` and
 * throws, so the queue retries with backoff.
 */
@Injectable()
export class ZatcaSubmissionService {
  private readonly logger = new Logger(ZatcaSubmissionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly credentials: ZatcaCredentials,
    @Inject(ZATCA_API_CLIENT) private readonly api: ZatcaApiClient,
  ) {}

  async submit(documentId: string): Promise<void> {
    const document = await this.prisma.zatcaDocument.findUnique({
      where: { id: documentId },
    });
    if (!document || !OPEN.some((status) => status === document.status)) return;
    if (!document.signedXml || !document.invoiceHash) return;

    const setting = await this.prisma.zatcaSetting.findUnique({
      where: { userId: document.userId },
    });
    const stage = setting && this.credentials.forProduction(setting);
    if (!stage) {
      await this.save(document.id, 'failed', {
        error: 'The seller has no production CSID',
      });
      throw new Error(`No production credentials for document ${document.id}`);
    }

    const payload = {
      invoiceHash: document.invoiceHash,
      uuid: document.documentUuid,
      invoice: Buffer.from(document.signedXml).toString('base64'),
    };
    let outcome;
    try {
      const response =
        document.submissionType === 'clearance'
          ? await this.api.clearInvoice(stage.api, payload)
          : await this.api.reportInvoice(stage.api, payload);
      outcome = interpretResponse(document.submissionType, response);
    } catch (error) {
      await this.save(document.id, 'failed', {
        error: error instanceof Error ? error.message : 'Network error',
      });
      throw error;
    }

    const qrCode = outcome.clearedXml && clearedQr(outcome.clearedXml);
    await this.save(
      document.id,
      outcome.status,
      outcome.clearedXml
        ? { ...outcome.payload, clearedInvoiceXml: outcome.clearedXml }
        : outcome.payload,
      qrCode || undefined,
    );
    if (outcome.retry) {
      this.logger.warn(
        `ZATCA answered ${String(outcome.payload.httpStatus)} for document ${document.id}`,
      );
      throw new Error(`ZATCA answered ${String(outcome.payload.httpStatus)}`);
    }
  }

  private async save(
    id: string,
    status: 'reported' | 'cleared' | 'rejected' | 'failed',
    responsePayload: Record<string, unknown>,
    qrCode?: string,
  ): Promise<void> {
    // Only open documents move, so a late duplicate job cannot overwrite a final answer.
    await this.prisma.zatcaDocument.updateMany({
      where: { id, status: { in: [...OPEN] } },
      data: {
        status,
        responsePayload: responsePayload as Prisma.InputJsonObject,
        submittedAt: new Date(),
        ...(qrCode ? { qrCode } : {}),
      },
    });
  }
}
