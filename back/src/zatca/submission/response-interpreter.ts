import type { ZatcaResponse } from '../api/zatca-api-client';

export type SubmissionType = 'reporting' | 'clearance';

export interface Outcome {
  status: 'reported' | 'cleared' | 'rejected' | 'failed';
  /** A technical failure: the job must throw so the queue retries it. */
  retry: boolean;
  /** Stored in `zatca_documents.response_payload`. */
  payload: Record<string, unknown>;
  /** Clearance only: the XML ZATCA returned (decoded). */
  clearedXml?: string;
}

/**
 * ZATCA-VERIFY: status handling. 200 = accepted, 202 = accepted with warnings, 400 = refused with
 * validation errors (final), anything else (401, 409, 429, 5xx) is treated as technical and retried.
 */
export function interpretResponse(
  type: SubmissionType,
  response: ZatcaResponse,
): Outcome {
  const body = response.body ?? {};
  const { clearedInvoice, ...rest } = body;
  const payload = { httpStatus: response.status, ...rest };

  if (response.status === 200 || response.status === 202) {
    const cleared = typeof clearedInvoice === 'string' ? clearedInvoice : null;
    return {
      status: type === 'clearance' ? 'cleared' : 'reported',
      retry: false,
      payload,
      clearedXml: cleared
        ? Buffer.from(cleared, 'base64').toString('utf8')
        : undefined,
    };
  }
  if (response.status === 400) {
    return { status: 'rejected', retry: false, payload };
  }
  return { status: 'failed', retry: true, payload };
}
