// Reference data the business screens need, the bank accounts, the terms and the contracts.
import { dataOf, rowsOf } from '../client.mjs';
import { ensureEach, indexBy, norm } from '../context.mjs';
import {
  BANK_ACCOUNTS,
  CITIES,
  CONTRACTS,
  EMPLOYEE_TYPES,
  TERMS,
} from '../data.mjs';

/**
 * Cities and employee types are shared lookups that only an admin can add. Cities are added only
 * when the server has none at all (warehouses need a city); each employee type is added when the
 * server does not have it yet (employees need a type, testers need several to pick from).
 */
export async function lookups(ctx) {
  const cities = rowsOf(await ctx.api.get('public/cities', { per_page: 100 }));
  if (cities.length) {
    ctx.note(
      'cities',
      `server already has ${cities.length} cities; none added`,
    );
  } else {
    const { token } = await ctx.admin();
    await ensureEach(ctx, 'cities', CITIES, {
      keyOf: (city) => city.name,
      existing: new Map(),
      create: async (city) => {
        const row = dataOf(
          await ctx.api.post(
            'admin/cities',
            {
              name: city.name,
              name_en: city.name_en,
              center_latitude: String(city.center[0]),
              center_longitude: String(city.center[1]),
              southwest_latitude: String(city.sw[0]),
              southwest_longitude: String(city.sw[1]),
              northeast_latitude: String(city.ne[0]),
              northeast_longitude: String(city.ne[1]),
            },
            token,
          ),
        );
        return { id: row?.id, name: city.name };
      },
    });
  }
  const all = rowsOf(await ctx.api.get('public/cities', { per_page: 100 }));
  ctx.refs.cities = new Map(all.map((city) => [norm(city.name), city.id]));
  ctx.refs.cityList = all;

  const types = rowsOf(
    await ctx.get('business/humanResourcesSection/employeeType/index', {
      per_page: 100,
    }),
  );
  const knownTypes = indexBy(types, (row) => row.name);
  if (EMPLOYEE_TYPES.some((name) => !knownTypes.has(norm(name)))) {
    const { token } = await ctx.admin();
    await ensureEach(ctx, 'employee_types', EMPLOYEE_TYPES, {
      keyOf: (name) => name,
      existing: knownTypes,
      create: async (name) => {
        const row = dataOf(
          await ctx.api.post(
            'admin/humanResourcesSection/employeeType/add',
            { name },
            token,
          ),
        );
        return { id: row?.id, name };
      },
    });
  }
  ctx.refs.employeeTypes = rowsOf(
    await ctx.get('business/humanResourcesSection/employeeType/index', {
      per_page: 100,
    }),
  ).map((row) => row.id);

  const tree = dataOf(
    await ctx.get('business/ERP/Accounting/COA/account-tree/index'),
  );
  ctx.refs.accounts = new Map();
  const walk = (nodes) => {
    for (const node of nodes ?? []) {
      ctx.refs.accounts.set(node.code, node.id);
      walk(node.children);
    }
  };
  walk(Array.isArray(tree) ? tree : []);
  const methods = rowsOf(
    await ctx.get('business/paymentMethod', { per_page: 50 }),
  );
  ctx.refs.methods = new Map(methods.map((m) => [norm(m.name), m.id]));
  ctx.refs.taxes = rowsOf(await ctx.get('business/taxes'));
  ctx.refs.paymentTerms =
    dataOf(
      await ctx.get('business/ERP/Accounting/accountingInvoice/payment-terms'),
    ) ?? [];
}

/** Account code -> id; fails loudly when the chart of accounts lacks it. */
export function account(ctx, code) {
  const id = ctx.refs.accounts.get(code);
  if (!id) throw new Error(`account ${code} is not in the chart of accounts`);
  return id;
}

export async function bankAccounts(ctx) {
  const options = dataOf(
    await ctx.get(
      'business/ERP/Accounting/COA/account-tree/add/available-accounts',
      { context: 'bank_account' },
    ),
  );
  const linkTo = Array.isArray(options) && options[0] ? options[0].id : null;
  const rows = await ctx.list('business/ERP/bankAccounts');
  await ensureEach(ctx, 'bank_accounts', BANK_ACCOUNTS, {
    keyOf: (bank) => bank.iban_number,
    existing: indexBy(rows, (row) => row.iban_number),
    create: async (bank) => {
      const row = dataOf(
        await ctx.post('business/ERP/bankAccounts', {
          bank_name: bank.bank_name,
          account_name: bank.account_name,
          account_number: bank.account_number,
          iban_number: bank.iban_number,
          account_tree_bank: bank.link ? linkTo : null,
          account_tree_network: bank.link ? linkTo : null,
        }),
      );
      return {
        id: row?.id,
        bank: bank.bank_name,
        account_name: bank.account_name,
      };
    },
  });
  const all = await ctx.list('business/ERP/bankAccounts');
  const first =
    all.find((row) => row.iban_number === BANK_ACCOUNTS[0].iban_number) ??
    all[0];
  ctx.refs.bankId = first?.id ?? null;
}

export async function terms(ctx) {
  const current = dataOf(await ctx.get('business/terms'));
  if (current && (current.conditions || current.id)) {
    ctx.existing('terms', 'terms', current.id);
    return;
  }
  try {
    const row = dataOf(await ctx.post('business/terms', TERMS));
    ctx.created('terms', 'terms', { id: row?.id ?? null });
  } catch (error) {
    ctx.failed('terms', 'terms', error);
  }
}

export async function contracts(ctx) {
  const rows = rowsOf(await ctx.get('business/contract', { per_page: 100 }));
  await ensureEach(ctx, 'contracts', CONTRACTS, {
    keyOf: (contract) => contract.name,
    existing: indexBy(rows, (row) => row.name),
    create: async (contract) => {
      const row = dataOf(await ctx.post('business/contract/add', contract));
      return { id: row?.id, name: contract.name };
    },
  });
}
