/** Provider name of the Fatoora gateway client. */
export const ZATCA_API_CLIENT = 'ZATCA_API_CLIENT';

/** The gateway answer. HTTP errors are data (`status`); only network failures throw. */
export interface ZatcaResponse {
  status: number;
  body: Record<string, unknown> | null;
}

/** CSID credentials: the certificate (base64 DER text) and its API secret. */
export interface ApiCredentials {
  certificate: string;
  secret: string;
}

export interface InvoicePayload {
  invoiceHash: string;
  uuid: string;
  /** The signed XML, base64. */
  invoice: string;
}

/** Everything the module needs from the ZATCA Fatoora API. Real adapter: `FetchZatcaApiClient`. */
export interface ZatcaApiClient {
  /** Compliance CSID: exchanges a CSR and the one-time password for a compliance certificate. */
  requestComplianceCsid(csr: string, otp: string): Promise<ZatcaResponse>;
  /** Sends a sample document to the compliance checks. */
  checkCompliance(
    credentials: ApiCredentials,
    payload: InvoicePayload,
  ): Promise<ZatcaResponse>;
  /** Production CSID for a passed compliance request. */
  requestProductionCsid(
    credentials: ApiCredentials,
    complianceRequestId: string,
  ): Promise<ZatcaResponse>;
  /** Simplified invoices (B2C). */
  reportInvoice(
    credentials: ApiCredentials,
    payload: InvoicePayload,
  ): Promise<ZatcaResponse>;
  /** Standard invoices (B2B). */
  clearInvoice(
    credentials: ApiCredentials,
    payload: InvoicePayload,
  ): Promise<ZatcaResponse>;
}
