import { interpretResponse } from './response-interpreter';

describe('interpretResponse', () => {
  it('accepts 200 and 202, keeping the warnings', () => {
    const reported = interpretResponse('reporting', {
      status: 202,
      body: { validationResults: { warningMessages: [{ code: 'W' }] } },
    });
    expect(reported).toMatchObject({ status: 'reported', retry: false });
    expect(reported.payload).toMatchObject({ httpStatus: 202 });
    expect(
      interpretResponse('clearance', { status: 200, body: {} }).status,
    ).toBe('cleared');
  });

  it('decodes the cleared invoice and keeps it out of the payload', () => {
    const outcome = interpretResponse('clearance', {
      status: 200,
      body: { clearedInvoice: Buffer.from('<Invoice/>').toString('base64') },
    });
    expect(outcome.clearedXml).toBe('<Invoice/>');
    expect(outcome.payload).not.toHaveProperty('clearedInvoice');
  });

  it('rejects on 400 without a retry', () => {
    expect(interpretResponse('reporting', { status: 400, body: null })).toEqual(
      {
        status: 'rejected',
        retry: false,
        payload: { httpStatus: 400 },
      },
    );
  });

  it('retries on any other status', () => {
    for (const status of [401, 409, 429, 500, 503]) {
      const outcome = interpretResponse('reporting', { status, body: null });
      expect(outcome).toMatchObject({ status: 'failed', retry: true });
    }
  });
});
