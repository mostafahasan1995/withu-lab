import { Injectable } from '@nestjs/common';
import {
  CREDITOR_E_INVOICE_MORPH_TYPE,
  ELECTRONIC_INVOICE_MORPH_TYPE,
} from '../../common/morph-types';
import type {
  BusinessTenant,
  Prisma,
  User,
} from '../../generated/prisma/client';
import {
  buildTotals,
  toUblLines,
  type RawLine,
} from '../invoice/document-totals';
import type { UblAddress, UblDocument, UblParty } from '../invoice/types';

/** The document fields that do not depend on the chain. */
export type DocumentInput = Omit<UblDocument, 'icv' | 'previousHash' | 'uuid'>;

export interface MappedDocument {
  userId: string;
  submissionType: 'reporting' | 'clearance';
  input: DocumentInput;
}

type Address = Pick<
  User,
  | 'nationalAddressStreet'
  | 'nationalAddressBuildingNum'
  | 'nationalAddressNeighborhood'
  | 'nationalAddressPostalCode'
>;

const day = (date: Date) => date.toISOString().slice(0, 10);

/** Saudi time (UTC+3, no daylight saving) of the moment the document was created. */
const riyadhTime = (date: Date) =>
  new Date(date.getTime() + 3 * 3_600_000).toISOString().slice(11, 19);

// ZATCA-VERIFY: the business has no city column; the neighborhood fills both city fields.
const address = (value: Address): UblAddress => ({
  street: value.nationalAddressStreet ?? '',
  buildingNumber: value.nationalAddressBuildingNum ?? '',
  citySubdivision: value.nationalAddressNeighborhood ?? '',
  city: value.nationalAddressNeighborhood ?? '',
  postalZone: value.nationalAddressPostalCode ?? '',
});

export const sellerOf = (user: User): UblParty => ({
  name: user.companyName ?? user.username ?? '',
  vatNumber: user.taxNumber ?? undefined,
  crn: user.commercialRegistrationNo ?? undefined,
  address: address(user),
});

const customerOf = (
  tenant: BusinessTenant | null,
  invoice: { clientName: string | null; clientTaxNumber: string | null },
  standard: boolean,
): UblParty => {
  const name = invoice.clientName ?? tenant?.username ?? 'Customer';
  if (!standard || !tenant) return { name };
  return {
    name,
    vatNumber: invoice.clientTaxNumber ?? tenant.taxNumber ?? undefined,
    address: address({
      nationalAddressStreet: tenant.nationalAddressStreet,
      nationalAddressBuildingNum: tenant.nationalAddressBuildingNum,
      nationalAddressNeighborhood: tenant.nationalAddressNeighborhood,
      nationalAddressPostalCode: tenant.nationalAddressPostalCode,
    }),
  };
};

const rawLines = (
  rows: Prisma.ElectronicInvoiceProductGetPayload<object>[],
): RawLine[] =>
  rows.map((row) => ({
    name: row.itemName,
    quantity: row.quantity,
    price: row.price,
    totalPrice: row.totalPrice,
    taxPercent: row.taxPercent,
    taxAmount: row.taxAmount,
  }));

/** Builds the UBL input of an invoice or a credit note from its rows. */
@Injectable()
export class DocumentInputMapper {
  async forInvoice(
    tx: Prisma.TransactionClient,
    invoiceId: string,
  ): Promise<MappedDocument> {
    const invoice = await tx.electronicInvoice.findUniqueOrThrow({
      where: { id: invoiceId },
      include: { seller: true, client: true },
    });
    const lines = rawLines(
      await tx.electronicInvoiceProduct.findMany({
        where: {
          invoiceableType: ELECTRONIC_INVOICE_MORPH_TYPE,
          invoiceableId: invoiceId,
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      }),
    );
    const standard = invoice.invoiceType === 'tax';
    return {
      userId: invoice.from ?? '',
      submissionType: standard ? 'clearance' : 'reporting',
      input: {
        kind: 'invoice',
        subtype: standard ? 'standard' : 'simplified',
        number: invoice.uniqueId ?? invoice.id,
        issueDate: day(invoice.date),
        issueTime: riyadhTime(invoice.createdAt),
        supplyDate: day(invoice.supplyDate),
        supplier: sellerOf(invoice.seller as User),
        customer: customerOf(invoice.client, invoice, standard),
        lines: toUblLines(lines),
        ...buildTotals(lines, invoice.totalVat, invoice.totalIncludingVat),
      },
    };
  }

  async forCreditNote(
    tx: Prisma.TransactionClient,
    creditNoteId: string,
  ): Promise<MappedDocument> {
    const note = await tx.creditorEInvoice.findUniqueOrThrow({
      where: { id: creditNoteId },
      include: {
        user: true,
        electronicInvoice: { include: { client: true } },
      },
    });
    const original = note.electronicInvoice;
    if (!original) throw new Error('A credit note needs its invoice');
    const lines = rawLines(
      await tx.electronicInvoiceProduct.findMany({
        where: {
          invoiceableType: CREDITOR_E_INVOICE_MORPH_TYPE,
          invoiceableId: creditNoteId,
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      }),
    );
    const standard = original.invoiceType === 'tax';
    return {
      userId: note.userId ?? '',
      submissionType: standard ? 'clearance' : 'reporting',
      input: {
        kind: 'credit_note',
        subtype: standard ? 'standard' : 'simplified',
        number: note.uniqueId ?? note.id,
        issueDate: day(note.date),
        issueTime: riyadhTime(note.createdAt),
        supplyDate: day(note.date),
        supplier: sellerOf(note.user as User),
        customer: customerOf(original.client, original, standard),
        lines: toUblLines(lines),
        ...buildTotals(lines, note.totalVat, note.totalIncludingVat),
        billing: {
          number: original.uniqueId ?? original.id,
          issueDate: day(original.date),
        },
        reason: 'Returned goods',
      },
    };
  }
}
