import {
  ACCOUNT_TYPES,
  TEMPLATE_ACCOUNTS,
  TEMPLATE_ACCOUNT_TYPES,
  USER_ACCOUNTS_NESTED,
  USER_ACCOUNTS_ROOT,
} from './account-seed.data';
import { DEFAULT_SETTING_ACCOUNTS } from './chart-seeder.service';
import { planUserAccounts } from './user-accounts-plan';

let counter = 0;
const newId = () => `id-${++counter}`;

describe('default chart data (from the old seeders)', () => {
  it('has the shared accounts, the types and the per-business accounts', () => {
    expect(TEMPLATE_ACCOUNTS).toHaveLength(18);
    expect(USER_ACCOUNTS_ROOT.length + USER_ACCOUNTS_NESTED.length).toBe(70);
    const typeIds = new Set(ACCOUNT_TYPES.map((type) => type.id));
    for (const link of TEMPLATE_ACCOUNT_TYPES) {
      expect(typeIds.has(link.typeId)).toBe(true);
    }
    for (const seed of [...USER_ACCOUNTS_ROOT, ...USER_ACCOUNTS_NESTED]) {
      expect(typeIds.has(seed.typeId)).toBe(true);
    }
  });

  it('keeps the account codes the settings point to', () => {
    const codes = new Set(
      [...USER_ACCOUNTS_ROOT, ...USER_ACCOUNTS_NESTED].map((seed) => seed.code),
    );
    for (const code of Object.values(DEFAULT_SETTING_ACCOUNTS)) {
      expect(codes.has(code)).toBe(true);
    }
  });
});

describe('planUserAccounts', () => {
  beforeEach(() => (counter = 0));

  it('plans every account for a new business, parents before children', () => {
    const planned = planUserAccounts(new Map(), newId);
    expect(planned).toHaveLength(70);

    const templateIds = new Set(TEMPLATE_ACCOUNTS.map((account) => account.id));
    const created = new Set<string>();
    for (const { id, parentId } of planned) {
      expect(templateIds.has(parentId) || created.has(parentId)).toBe(true);
      created.add(id);
    }
  });

  it('puts property rental revenue under the sales revenue account of the same business', () => {
    const planned = planUserAccounts(new Map(), newId);
    const sales = planned.find((entry) => entry.seed.code === '04.01.01');
    const rental = planned.find((entry) => entry.seed.code === '04.01.01.01');
    expect(rental?.parentId).toBe(sales?.id);
  });

  it('is idempotent: a seeded business gets nothing more', () => {
    const first = planUserAccounts(new Map(), newId);
    const existing = new Map(first.map((entry) => [entry.seed.code, entry.id]));
    expect(planUserAccounts(existing, newId)).toEqual([]);
  });

  it('only adds what is missing and attaches it to the existing parent', () => {
    const first = planUserAccounts(new Map(), newId);
    const existing = new Map(
      first
        .filter((entry) => entry.seed.code !== '01.01.01.02')
        .map((entry) => [entry.seed.code, entry.id]),
    );
    const again = planUserAccounts(existing, newId);
    expect(again.map((entry) => entry.seed.code)).toEqual(['01.01.01.02']);
    expect(again[0].parentId).toBe(existing.get('01.01.01'));
  });

  it('keeps codes unique', () => {
    const codes = planUserAccounts(new Map(), newId).map(
      (entry) => entry.seed.code,
    );
    expect(new Set(codes).size).toBe(codes.length);
  });
});
