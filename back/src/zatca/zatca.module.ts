import { Module } from '@nestjs/common';
import { FetchZatcaApiClient } from './api/fetch-zatca-api-client';
import { ZATCA_API_CLIENT } from './api/zatca-api-client';
import { AesGcmCipher, SECRET_CIPHER } from './crypto/secret-cipher';
import { DocumentInputMapper } from './documents/document-input.mapper';
import { InvoiceChainService } from './documents/invoice-chain.service';
import { ZatcaDocumentService } from './documents/zatca-document.service';
import { INVOICE_HASHER, Sha256InvoiceHasher } from './invoice/invoice-hasher';
import {
  INVOICE_XML_BUILDER,
  UblInvoiceBuilder,
} from './invoice/ubl-invoice-builder';
import { XADES_SIGNER, XadesInvoiceSigner } from './invoice/xades-signer';
import { CSR_BUILDER, Pkcs10CsrBuilder } from './onboarding/csr-builder';
import {
  KEY_PAIR_GENERATOR,
  Secp256k1KeyPairGenerator,
} from './onboarding/key-pair';
import { ZatcaCredentials } from './onboarding/zatca-credentials';
import { ZatcaOnboardingService } from './onboarding/zatca-onboarding.service';
import { ZatcaSettingsController } from './onboarding/zatca-settings.controller';
import { ZatcaSubmissionProcessor } from './submission/zatca-submission.processor';
import { ZatcaSubmissionService } from './submission/zatca-submission.service';
import { ZatcaConfig } from './zatca-config';

/** ZATCA Phase 2: onboarding, signed invoice documents and their submission to the Fatoora API. */
@Module({
  controllers: [ZatcaSettingsController],
  providers: [
    ZatcaConfig,
    ZatcaCredentials,
    DocumentInputMapper,
    InvoiceChainService,
    ZatcaDocumentService,
    ZatcaSubmissionService,
    ZatcaSubmissionProcessor,
    ZatcaOnboardingService,
    {
      provide: SECRET_CIPHER,
      inject: [ZatcaConfig],
      useFactory: (config: ZatcaConfig) =>
        new AesGcmCipher(config.encryptionKey),
    },
    { provide: ZATCA_API_CLIENT, useClass: FetchZatcaApiClient },
    { provide: KEY_PAIR_GENERATOR, useClass: Secp256k1KeyPairGenerator },
    { provide: CSR_BUILDER, useClass: Pkcs10CsrBuilder },
    { provide: INVOICE_HASHER, useClass: Sha256InvoiceHasher },
    { provide: INVOICE_XML_BUILDER, useClass: UblInvoiceBuilder },
    {
      provide: XADES_SIGNER,
      inject: [INVOICE_HASHER],
      useFactory: (hasher: Sha256InvoiceHasher) =>
        new XadesInvoiceSigner(hasher),
    },
  ],
  exports: [ZatcaDocumentService],
})
export class ZatcaModule {}
