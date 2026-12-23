// HR: pay rules, employees, attendance, bonuses, deductions, advances, social insurance plans and
// end-of-service entitlements.
import { dataOf } from '../client.mjs';
import { day, ensureEach, indexBy, norm } from '../context.mjs';
import {
  ADVANCES,
  ATTENDANCE,
  DISCOUNTS,
  EMPLOYEES,
  END_OF_SERVICE,
  HR_RULES,
  INSURANCE_PLANS,
  REWARDS,
} from '../data.mjs';
import { account } from './setup.mjs';

const HR = 'business/humanResourcesSection';

/** Riyadh-area coordinates of the check-in points (near the properties). */
const SPOTS = [
  ['46.7765', '24.7322'],
  ['46.4189', '24.8231'],
  ['39.1258', '21.7495'],
];

export async function all(ctx) {
  await settings(ctx);
  await employees(ctx);
  await records(ctx);
}

async function settings(ctx) {
  const current = dataOf(await ctx.get(`${HR}/settings`));
  const rules = current?.data ?? current?.rules ?? current?.settings?.data;
  if (Array.isArray(rules) && rules.length) {
    ctx.existing('hr_settings', 'rules', current.id);
    return;
  }
  try {
    const row = dataOf(await ctx.post(`${HR}/settings`, { data: HR_RULES }));
    ctx.created('hr_settings', 'rules', {
      id: row?.id ?? null,
      rules: HR_RULES.length,
    });
  } catch (error) {
    ctx.failed('hr_settings', 'rules', error);
  }
}

async function employees(ctx) {
  const types = ctx.refs.employeeTypes ?? [];
  if (!types.length) {
    ctx.skipped(
      'employees',
      'the server has no employee types and an employee needs one',
    );
    return;
  }
  const rows = await ctx.list(`${HR}/employee/index`);
  await ensureEach(ctx, 'employees', EMPLOYEES, {
    keyOf: (employee) => employee.ide,
    existing: indexBy(rows, (row) => row.ide),
    create: async (e) => {
      const saudi = e.nationality.startsWith('سعودي');
      const row = dataOf(
        await ctx.post(`${HR}/employee/add`, {
          first_name: e.first_name,
          last_name: e.last_name,
          birth_date: e.birth_date,
          gender: e.gender,
          nationality: e.nationality,
          employee_type_id: types[e.type] ?? types[0],
          job_title: e.job_title,
          ide: e.ide,
          mobile_number: `+${e.mobile}`,
          bank_name: e.bank,
          account_number: e.account,
          salary: e.salary,
          housing_allowance: e.housing,
          transportation_allowance: e.transport,
          ratio: 0,
          profit_commission: 0,
          shift_start: e.job_title === 'حارس أمن' ? '20:00' : '08:00',
          shift_end: e.job_title === 'حارس أمن' ? '23:59' : '16:00',
          overtime_start: '16:00',
          overtime_end: '20:00',
          holidays: ['friday'],
          social_welfare: saudi ? '9.75' : '2',
          calculation_method: 'على الراتب الأساسي والسكن',
          dashboard: false,
        }),
      );
      return {
        id: row?.id,
        ide: e.ide,
        name: `${e.first_name} ${e.last_name}`,
      };
    },
  });
  const all = await ctx.list(`${HR}/employee/index`);
  ctx.refs.employees = new Map(all.map((row) => [row.ide, row]));
}

export async function loadEmployees(ctx) {
  if (ctx.refs.employees) return;
  const all = await ctx.list(`${HR}/employee/index`);
  ctx.refs.employees = new Map(all.map((row) => [row.ide, row]));
}

const employeeId = (ctx, ide) => {
  const row = ctx.refs.employees?.get(ide);
  if (!row) throw new Error(`employee ${ide} missing`);
  return row.id;
};

const rowEmployee = (row) => row.employee_id ?? row.employee?.id;
const rowDate = (row) => String(row.date ?? '').slice(0, 10);

async function records(ctx) {
  await loadEmployees(ctx);
  if (!ctx.refs.employees.size) {
    ctx.skipped('attendance', 'no employees');
    return;
  }

  const attendance = await ctx.list(`${HR}/employeeAttendance`);
  await ensureEach(ctx, 'attendance', ATTENDANCE, {
    keyOf: ([ide, offset]) => `${ide} ${day(offset)}`,
    existing: new Map(
      attendance.map((row) => {
        const ide = [...ctx.refs.employees.values()].find(
          (e) => e.id === rowEmployee(row),
        )?.ide;
        return [norm(`${ide} ${rowDate(row)}`), row.id];
      }),
    ),
    create: async ([ide, offset, entry, exit], index = 0) => {
      const [lng, lat] =
        SPOTS[ide.charCodeAt(ide.length - 1) % SPOTS.length] ??
        SPOTS[index % 3];
      const row = dataOf(
        await ctx.post(`${HR}/employeeAttendance`, {
          employee_id: employeeId(ctx, ide),
          date: day(offset),
          entry_time: entry,
          longitude_entry: lng,
          latitude_entry: lat,
          exit_time: exit,
          longitude_exit: lng,
          latitude_exit: lat,
        }),
      );
      return { id: row?.id, employee: ide, date: day(offset) };
    },
  });

  const adjustment = async (group, path, items) => {
    const rows = await ctx.list(`${HR}/${path}`);
    await ensureEach(ctx, group, items, {
      keyOf: ([ide, offset, type]) => `${ide} ${day(offset)} ${type}`,
      existing: new Map(
        rows.map((row) => {
          const ide = [...ctx.refs.employees.values()].find(
            (e) => e.id === rowEmployee(row),
          )?.ide;
          return [norm(`${ide} ${rowDate(row)} ${row.type}`), row.id];
        }),
      ),
      create: async ([ide, offset, type, value, description]) => {
        const row = dataOf(
          await ctx.post(`${HR}/${path}`, {
            date: day(offset),
            type,
            employee_id: employeeId(ctx, ide),
            value,
            description,
          }),
        );
        return { id: row?.id, employee: ide, value };
      },
    });
  };
  await adjustment('bonuses', 'reward', REWARDS);
  await adjustment('deductions', 'discount', DISCOUNTS);

  const advances = await ctx.list(`${HR}/advance`);
  await ensureEach(ctx, 'advances', ADVANCES, {
    keyOf: ([ide, offset]) => `${ide} ${day(offset)}`,
    existing: new Map(
      advances.map((row) => {
        const ide = [...ctx.refs.employees.values()].find(
          (e) => e.id === rowEmployee(row),
        )?.ide;
        return [norm(`${ide} ${rowDate(row)}`), row.id];
      }),
    ),
    create: async ([ide, offset, amount, monthly, start, end]) => {
      const employee = ctx.refs.employees.get(ide);
      if (!employee) throw new Error(`employee ${ide} missing`);
      const row = dataOf(
        await ctx.post(`${HR}/advance`, {
          employee_id: employee.id,
          employee_name:
            `${employee.first_name ?? ''} ${employee.last_name ?? ''}`.trim(),
          job_name: employee.job_title ?? '-',
          // Saudi form without the plus (the API takes 05…, 5… or 9665…).
          phone: String(employee.mobile_number ?? '').replace(/\D/g, ''),
          advance_amount: amount,
          discount_amount: monthly,
          date: day(offset),
          start_date: day(start),
          end_date: day(end),
        }),
      );
      return { id: row?.id, employee: ide, amount };
    },
  });

  const plans = await ctx.list(`${HR}/socialInsurance`);
  await ensureEach(ctx, 'insurance_plans', INSURANCE_PLANS, {
    keyOf: (plan) => plan.name,
    existing: indexBy(plans, (row) => row.name),
    create: async (plan) => {
      const row = dataOf(
        await ctx.post(`${HR}/socialInsurance`, {
          ...plan,
          account_tree_deductions: account(ctx, '02.01.08'),
          account_tree_expenses: account(ctx, '05.02.07'),
        }),
      );
      return { id: row?.id, name: plan.name };
    },
  });

  const ends = await ctx.list(`${HR}/endOfService`);
  await ensureEach(ctx, 'end_of_service', END_OF_SERVICE, {
    keyOf: ([ide]) => ide,
    existing: new Map(
      ends.map((row) => [
        norm(
          [...ctx.refs.employees.values()].find(
            (e) => e.id === rowEmployee(row),
          )?.ide,
        ),
        row.id,
      ]),
    ),
    create: async ([ide, reason, offset, amount, note]) => {
      const row = dataOf(
        await ctx.post(`${HR}/endOfService`, {
          employee_id: employeeId(ctx, ide),
          reason,
          date: day(offset),
          amount,
          note,
        }),
      );
      return { id: row?.id, employee: ide, reason };
    },
  });
}
