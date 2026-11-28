import type {
  ApiCredentials,
  InvoicePayload,
  ZatcaApiClient,
  ZatcaResponse,
} from '../api/zatca-api-client';
import { issueTestCertificate } from './test-ca';

type Method = keyof ZatcaApiClient;
type Scripted = ZatcaResponse | Error;

export interface RecordedCall {
  method: Method;
  args: unknown[];
}

const ok = (body: Record<string, unknown>): ZatcaResponse => ({
  status: 200,
  body,
});

/**
 * ZATCA stand-in for tests: answers like the sandbox does on success and records every call.
 * `script(method, ...answers)` queues answers (a response or an Error to throw) for the next calls.
 */
export class FakeZatcaApiClient implements ZatcaApiClient {
  readonly calls: RecordedCall[] = [];
  private readonly scripts = new Map<Method, Scripted[]>();
  private csr = '';

  script(method: Method, ...answers: Scripted[]): void {
    this.scripts.set(method, [...(this.scripts.get(method) ?? []), ...answers]);
  }

  callsOf(method: Method): RecordedCall[] {
    return this.calls.filter((call) => call.method === method);
  }

  reset(): void {
    this.calls.length = 0;
    this.scripts.clear();
  }

  requestComplianceCsid(csr: string, otp: string) {
    this.csr = csr;
    return this.answer('requestComplianceCsid', [csr, otp], () =>
      ok(this.csid('compliance')),
    );
  }

  checkCompliance(credentials: ApiCredentials, payload: InvoicePayload) {
    return this.answer('checkCompliance', [credentials, payload], () =>
      ok({
        validationResults: { status: 'PASS' },
        reportingStatus: 'REPORTED',
      }),
    );
  }

  requestProductionCsid(credentials: ApiCredentials, requestId: string) {
    return this.answer('requestProductionCsid', [credentials, requestId], () =>
      ok(this.csid('production')),
    );
  }

  reportInvoice(credentials: ApiCredentials, payload: InvoicePayload) {
    return this.answer('reportInvoice', [credentials, payload], () =>
      ok({
        reportingStatus: 'REPORTED',
        validationResults: { status: 'PASS', warningMessages: [] },
      }),
    );
  }

  clearInvoice(credentials: ApiCredentials, payload: InvoicePayload) {
    return this.answer('clearInvoice', [credentials, payload], () =>
      ok({
        clearanceStatus: 'CLEARED',
        clearedInvoice: payload.invoice,
        validationResults: { status: 'PASS', warningMessages: [] },
      }),
    );
  }

  private csid(kind: 'compliance' | 'production'): Record<string, unknown> {
    const certificate = issueTestCertificate(this.csr);
    return {
      requestID: kind === 'compliance' ? 1234567890123 : 1234567890124,
      // ZATCA returns the base64 certificate text base64-encoded once more.
      binarySecurityToken: Buffer.from(certificate).toString('base64'),
      secret: `${kind}-secret`,
      dispositionMessage: 'ISSUED',
    };
  }

  private answer(
    method: Method,
    args: unknown[],
    fallback: () => ZatcaResponse,
  ): Promise<ZatcaResponse> {
    this.calls.push({ method, args });
    const next = this.scripts.get(method)?.shift();
    if (next instanceof Error) return Promise.reject(next);
    return Promise.resolve(next ?? fallback());
  }
}
