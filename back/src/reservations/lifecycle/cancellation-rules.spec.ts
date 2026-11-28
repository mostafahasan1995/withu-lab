import {
  cancellationBlocker,
  type CancellationFacts,
} from './cancellation-rules';

const facts = (extra: Partial<CancellationFacts> = {}): CancellationFacts => ({
  status: 'accept',
  source: 'with_u',
  startDay: '2030-03-10',
  today: '2030-03-01',
  terms: null,
  isRequest: true,
  actor: 'ordinary',
  ...extra,
});

describe('cancellationBlocker', () => {
  it('allows a request for an accepted WithU reservation', () => {
    expect(cancellationBlocker(facts())).toBeNull();
  });

  it('refuses a reservation that has started', () => {
    expect(cancellationBlocker(facts({ today: '2030-03-10' }))).toMatch(
      /date has passed/,
    );
  });

  it('refuses a direct cancellation of a WithU reservation: it must be requested', () => {
    expect(cancellationBlocker(facts({ isRequest: false }))).toMatch(
      /submit a cancellation request/,
    );
  });

  it('lets the lessor cancel a reception booking, not the tenant', () => {
    const reception = { source: 'reception' as const, isRequest: false };
    expect(
      cancellationBlocker(facts({ ...reception, actor: 'business' })),
    ).toBeNull();
    expect(cancellationBlocker(facts({ ...reception }))).toMatch(
      /reception desk/,
    );
  });

  it('applies the lessor window of no cancellation', () => {
    const terms = {
      numberCancellationDays: true,
      numberCancellationDaysValue: 12,
    };
    expect(cancellationBlocker(facts({ terms }))).toMatch(/12 days/);
  });

  it('does not apply the window or the source rules to a waiting request', () => {
    const terms = {
      numberCancellationDays: true,
      numberCancellationDaysValue: 12,
    };
    expect(
      cancellationBlocker(
        facts({ status: 'pending', terms, isRequest: false }),
      ),
    ).toBeNull();
  });
});
