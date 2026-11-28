import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '../../generated/prisma/client';
import { JOB_QUEUE, type JobQueue } from '../../infra/queue';
import {
  INVOICE_XML_BUILDER,
  type InvoiceXmlBuilder,
} from '../invoice/ubl-invoice-builder';
import { XADES_SIGNER, type InvoiceSigner } from '../invoice/xades-signer';
import { ZatcaCredentials } from '../onboarding/zatca-credentials';
import {
  SUBMIT_JOB,
  ZATCA_QUEUE,
  type SubmitJob,
} from '../submission/zatca-submission.processor';
import {
  DocumentInputMapper,
  type MappedDocument,
} from './document-input.mapper';
import { InvoiceChainService } from './invoice-chain.service';

export interface IssuedDocument {
  documentId: string;
  /** False when the seller is not onboarded: nothing was signed and nothing will be sent. */
  submit: boolean;
}

type Source = { electronicInvoiceId: string } | { creditorEInvoiceId: string };

/**
 * Creates the signed ZATCA document of an invoice or a credit note, inside the caller's
 * transaction, and queues its submission once that transaction has committed.
 */
@Injectable()
export class ZatcaDocumentService {
  constructor(
    private readonly mapper: DocumentInputMapper,
    private readonly chain: InvoiceChainService,
    private readonly credentials: ZatcaCredentials,
    @Inject(INVOICE_XML_BUILDER) private readonly builder: InvoiceXmlBuilder,
    @Inject(XADES_SIGNER) private readonly signer: InvoiceSigner,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
  ) {}

  async issueForInvoice(
    tx: Prisma.TransactionClient,
    invoiceId: string,
  ): Promise<IssuedDocument> {
    return this.issue(tx, await this.mapper.forInvoice(tx, invoiceId), {
      electronicInvoiceId: invoiceId,
    });
  }

  async issueForCreditNote(
    tx: Prisma.TransactionClient,
    creditNoteId: string,
  ): Promise<IssuedDocument> {
    return this.issue(tx, await this.mapper.forCreditNote(tx, creditNoteId), {
      creditorEInvoiceId: creditNoteId,
    });
  }

  /** Call after the transaction committed. */
  async enqueue(issued: IssuedDocument): Promise<void> {
    if (issued.submit) {
      await this.queue.add<SubmitJob>(ZATCA_QUEUE, SUBMIT_JOB, {
        documentId: issued.documentId,
      });
    }
  }

  private async issue(
    tx: Prisma.TransactionClient,
    mapped: MappedDocument,
    source: Source,
  ): Promise<IssuedDocument> {
    const { userId, submissionType, input } = mapped;
    const setting = await tx.zatcaSetting.findUnique({ where: { userId } });
    const stage =
      setting?.status === 'active'
        ? this.credentials.forProduction(setting)
        : null;
    const base = {
      userId,
      ...source,
      documentUuid: randomUUID(),
      submissionType,
    };

    if (!stage) {
      const skipped = await tx.zatcaDocument.create({
        data: { ...base, status: 'notOnboarded' },
      });
      return { documentId: skipped.id, submit: false };
    }

    const document = await this.chain.append(tx, userId, async (link) => {
      const unsigned = this.builder.build({
        ...input,
        uuid: base.documentUuid,
        icv: link.icv,
        previousHash: link.previousHash,
      });
      const signed = this.signer.sign(unsigned, stage.signing, new Date());
      const created = await tx.zatcaDocument.create({
        data: {
          ...base,
          icv: link.icv,
          invoiceHash: signed.invoiceHash,
          previousInvoiceHash: link.previousHash,
          signedXml: signed.xml,
          qrCode: signed.qrCode,
          status: 'pending',
        },
      });
      return { invoiceHash: signed.invoiceHash, created };
    });
    return { documentId: document.created.id, submit: true };
  }
}
