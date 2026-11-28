import { Injectable } from '@nestjs/common';
import { ZatcaConfig } from '../zatca-config';
import type {
  ApiCredentials,
  InvoicePayload,
  ZatcaApiClient,
  ZatcaResponse,
} from './zatca-api-client';

const TIMEOUT_MS = 30_000;

/** The real Fatoora gateway over `fetch`. */
@Injectable()
export class FetchZatcaApiClient implements ZatcaApiClient {
  constructor(private readonly config: ZatcaConfig) {}

  requestComplianceCsid(csr: string, otp: string): Promise<ZatcaResponse> {
    return this.post(
      '/compliance',
      { csr: Buffer.from(csr).toString('base64') },
      { OTP: otp },
    );
  }

  checkCompliance(credentials: ApiCredentials, payload: InvoicePayload) {
    return this.post('/compliance/invoices', payload, this.auth(credentials));
  }

  requestProductionCsid(credentials: ApiCredentials, requestId: string) {
    return this.post(
      '/production/csids',
      { compliance_request_id: requestId },
      this.auth(credentials),
    );
  }

  reportInvoice(credentials: ApiCredentials, payload: InvoicePayload) {
    return this.post('/invoices/reporting/single', payload, {
      ...this.auth(credentials),
      'Clearance-Status': '0',
    });
  }

  clearInvoice(credentials: ApiCredentials, payload: InvoicePayload) {
    return this.post('/invoices/clearance/single', payload, {
      ...this.auth(credentials),
      'Clearance-Status': '1',
    });
  }

  // ZATCA-VERIFY: Basic auth is base64(base64(certificate) + ':' + secret), as in the old prototype.
  private auth({ certificate, secret }: ApiCredentials) {
    const token = Buffer.from(
      `${Buffer.from(certificate).toString('base64')}:${secret}`,
    ).toString('base64');
    return { Authorization: `Basic ${token}` };
  }

  private async post(
    path: string,
    body: unknown,
    headers: Record<string, string>,
  ): Promise<ZatcaResponse> {
    const response = await fetch(`${this.config.baseUrl}${path}`, {
      method: 'POST',
      headers: {
        'Accept-Version': 'V2',
        'Accept-Language': 'en',
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...headers,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const text = await response.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : null;
    } catch {
      parsed = { raw: text };
    }
    return { status: response.status, body: parsed };
  }
}
