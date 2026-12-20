// Manual journal entries, custody and sales e-invoices.
import { dataOf } from '../client.mjs';
import { day, ensureEach, indexBy, norm } from '../context.mjs';
import { CUSTODY, E_INVOICES, JOURNALS, PRODUCTS } from '../data.mjs';
import { loadCustomers } from './bookings.mjs';
import { loadEmployees } from './hr.mjs';
import { account } from './setup.mjs';

const ACCOUNTING = 'business/ERP/Accounting';

export async function journals(ctx) {
  const rows = await ctx.list(`${ACCOUNTING}/COA/manual-journals`);
  await ensureEach(ctx, 'journal_entries', JOURNALS, {
    keyOf: (entry) => entry.description,
    existing: indexBy(rows, (row) => row.description),
    create: async (entry) => {
      const row = dataOf(
        await ctx.post(`${ACCOUNTING}/COA/journals`, {
          type: 'manual',
          date: day(entry.date),
          description: entry.description,
          lines: entry.lines.map(([code, debit, credit, comment]) => ({
            account_tree_id: account(ctx, code),
            debit,
            credit,
            ...(comment ? { comment } : {}),
          })),
        }),
      );
      return { id: row?.id ?? null, description: entry.description };
    },
  });
}

export async function custody(ctx) {
  await loadEmployees(ctx);
  const rows = await ctx.list(`${ACCOUNTING}/pledge`);
  const nameOf = (item) => {
    if (item.name) return item.name;
    const employee = ctx.refs.employees.get(item.employee);
    return employee
      ? `${employee.first_name ?? ''} ${employee.last_name ?? ''}`.trim()
      : item.employee;
  };
  await ensureEach(ctx, 'custody', CUSTODY, {
    keyOf: (item) => `${nameOf(item)} ${day(item.date)}`,
    existing: new Map(
      rows.map((row) => [
        norm(`${row.employee_name} ${String(row.date ?? '').slice(0, 10)}`),
        row.id,
      ]),
    ),
    create: async (item) => {
      const employee = item.employee
        ? ctx.refs.employees.get(item.employee)
        : null;
      if (item.employee && !employee)
        throw new Error(`employee ${item.employee} missing`);
      const row = dataOf(
        await ctx.post(`${ACCOUNTING}/pledge`, {
          cash_pledge: item.cash,
          ...(item.cash && { amount: item.amount }),
          is_hr: Boolean(employee),
          ...(employee && { employee_id: employee.id }),
          employee_name: nameOf(item),
          job_title: employee?.job_title ?? item.job,
          date: day(item.date),
          receive_place: item.place,
          data_pledge: item.items.map((line) => ({
            ...line,
            notes: line.notes || null,
          })),
        }),
      );
      return { id: row?.id, employee: nameOf(item) };
    },
  });
}

export async function eInvoices(ctx) {
  const zatca = dataOf(await ctx.get('business/ERP/zatca/settings'));
  if (zatca?.onboarding_status === 'active' || zatca?.has_production_csid) {
    ctx.skipped(
      'e_invoices',
      'the account is onboarded with ZATCA: a new invoice would be sent to ZATCA',
    );
    return;
  }
  await loadCustomers(ctx);
  const products = await ctx.list('business/ERP/Inventory/product');
  const tax =
    ctx.refs.taxes.find((t) => Number(t.value) === 15) ?? ctx.refs.taxes[0];
  const cash = ctx.refs.methods.get('cash');
  const rows = await ctx.list('business/ERP/electronicInvoices');
  const known = ctx.manifest.records.e_invoices ?? {};

  for (const [index, invoice] of E_INVOICES.entries()) {
    const key = `EI-${index + 1} ${invoice.customer}`;
    // `to` is the customer row of the business (not the tenant account).
    const customer = ctx.refs.customerRows[invoice.customer];
    const tenant = customer?.id;
    const madeBefore =
      known[key] && rows.some((row) => row.id === known[key].id);
    const sameRow = rows.find(
      (row) =>
        row.to === tenant &&
        String(row.supply_date ?? '').slice(0, 10) === day(invoice.date),
    );
    if (madeBefore || sameRow) {
      ctx.existing('e_invoices', key, known[key]?.id ?? sameRow?.id);
      continue;
    }
    try {
      if (!tenant) throw new Error(`customer ${invoice.customer} missing`);
      const items = invoice.items.map((item) => {
        const product = products.find((row) => row.code === item.product);
        const spec = PRODUCTS.find((p) => p.code === item.product);
        if (!product || !spec)
          throw new Error(`product ${item.product} missing`);
        return {
          product_id: product.id,
          item_name: product.name,
          price: spec.sale,
          quantity: item.quantity,
          unit: spec.unit,
          category_name: spec.category,
          tax_id: tax?.id,
        };
      });
      const gross =
        items.reduce((sum, item) => sum + item.price * item.quantity, 0) * 1.15;
      const paid =
        invoice.pay === 'full' ? Math.round(gross * 100) / 100 : invoice.pay;
      const row = dataOf(
        await ctx.post('business/ERP/electronicInvoices', {
          invoice_type: invoice.type,
          to: tenant,
          client_name: customer.company_name || customer.username,
          client_phone: customer.phone,
          ...(customer.tax_number && {
            client_tax_number: customer.tax_number,
          }),
          items,
          supply_date: day(invoice.date),
          has_vat: true,
          ...(paid > 0 && { payment_method: [{ id: cash, amount: paid }] }),
        }),
      );
      ctx.created('e_invoices', key, {
        id: row?.id,
        customer: invoice.customer,
        total: row?.total_including_vat ?? null,
      });
    } catch (error) {
      ctx.failed('e_invoices', key, error);
    }
  }
}
