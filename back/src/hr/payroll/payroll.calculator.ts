import Decimal from 'decimal.js';
import { money, MoneyInput, round2, sum } from '../../common/money';

/** Old `PayrollRepository::calculatePay`: 30 working days of 8 hours a month. */
const MINUTES_PER_MONTH = 30 * 8 * 60;

export type PayType = 'delay' | 'extra';

/** One row of the HR settings form (`settings_hr.data`). */
export interface PayRule {
  type: string;
  from_minute?: number | string;
  to_minute?: number | string;
  salary_percentage?: number | string;
}

export interface AttendanceDay {
  /** `HH:MM:SS`. */
  entryTime: string;
  exitTime: string;
}

export interface PayrollInput {
  salary: MoneyInput;
  transportationAllowance: MoneyInput;
  housingAllowance: MoneyInput;
  profitCommission: MoneyInput;
  shiftStart: string | null;
  shiftEnd: string | null;
  attendances: AttendanceDay[];
  rewards: MoneyInput[];
  discounts: MoneyInput[];
  /** What each advance takes this month (`advanceInstalment`). */
  advances: MoneyInput[];
  pledges: MoneyInput[];
  rules: PayRule[];
  /**
   * Employee share % of the employee's social insurance plan (`employee_share`); 0 or null
   * without a plan.
   */
  socialInsuranceShare?: MoneyInput;
}

export interface TimeBucket {
  hours: number;
  minutes: number;
  totalAmount: Decimal;
  ratePerMinute: Decimal;
}

export interface PayrollResult {
  delays: TimeBucket;
  overtime: TimeBucket;
  workHours: Decimal;
  totalRewards: Decimal;
  totalDiscounts: Decimal;
  totalAdvances: Decimal;
  totalPledges: Decimal;
  /** The employee's social insurance (GOSI) share of the month, taken from the net. */
  totalSocialInsurance: Decimal;
  totalSalary: Decimal;
}

const toSeconds = (time: string): number => {
  const [hours, minutes, seconds = '0'] = time.split(':');
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
};

/** Carbon `diffInMinutes`: whole minutes, never negative. */
const wholeMinutes = (fromTime: string, toTime: string): number =>
  Math.floor(Math.abs(toSeconds(toTime) - toSeconds(fromTime)) / 60);

const toInt = (value: unknown): number => {
  const parsed = Number.parseInt(
    typeof value === 'string' || typeof value === 'number'
      ? String(value)
      : '0',
    10,
  );
  return Number.isNaN(parsed) ? 0 : parsed;
};

/**
 * Old "rate per minute" of a delay or extra-time rule. Despite its name it is the pay
 * of the whole rule window: `(to_minute - from_minute) * minute rate * percentage / 100`,
 * rounded to 2 decimals. The last rule of the type wins; no rule means 0.
 */
export function ruleAmount(
  rules: PayRule[],
  type: PayType,
  salary: MoneyInput,
): Decimal {
  const rule = rules.filter((item) => item?.type === type).at(-1);
  if (!rule) {
    return money(0);
  }
  const windowMinutes = Math.max(
    0,
    toInt(rule.to_minute) - toInt(rule.from_minute),
  );
  const minuteRate = money(salary).div(MINUTES_PER_MONTH);
  const percentage = money(Number(rule.salary_percentage ?? 0) || 0);
  return round2(minuteRate.times(windowMinutes).times(percentage).div(100));
}

function bucket(totalMinutes: number, rate: Decimal): TimeBucket {
  return {
    hours: Math.trunc(totalMinutes / 60),
    minutes: totalMinutes % 60,
    totalAmount: rate.times(totalMinutes),
    ratePerMinute: rate,
  };
}

/** Minutes after the shift start, summed over the days that start late. */
export function delayMinutes(
  attendances: AttendanceDay[],
  shiftStart: string | null,
): number {
  if (!shiftStart) {
    return 0;
  }
  return attendances
    .filter((day) => toSeconds(day.entryTime) > toSeconds(shiftStart))
    .reduce((total, day) => total + wholeMinutes(shiftStart, day.entryTime), 0);
}

/** Minutes after the shift end, summed over the days that leave late. */
export function overtimeMinutes(
  attendances: AttendanceDay[],
  shiftEnd: string | null,
): number {
  if (!shiftEnd) {
    return 0;
  }
  return attendances
    .filter((day) => toSeconds(day.exitTime) > toSeconds(shiftEnd))
    .reduce((total, day) => total + wholeMinutes(shiftEnd, day.exitTime), 0);
}

/** Hours between entry and exit, summed per day (whole minutes / 60), rounded to 2 decimals. */
export function workHours(attendances: AttendanceDay[]): Decimal {
  const hours = attendances.map((day) =>
    money(wholeMinutes(day.entryTime, day.exitTime)).div(60),
  );
  return round2(sum(hours));
}

/** An advance (`advances` row): the amount lent, its monthly instalment and repayment period. */
export interface AdvanceInput {
  amount: MoneyInput;
  /** Taken from each month's salary (`discount_amount`). */
  instalment: MoneyInput;
  /** Repayment starts in this month (`start_date`). */
  start: Date | null;
  /** No instalment after this month (`end_date`); null: until repaid. */
  end: Date | null;
}

const monthIndex = (date: Date) =>
  date.getUTCFullYear() * 12 + date.getUTCMonth();

/**
 * What one advance takes from the salary of a month (`month` 1-12): its monthly instalment from
 * the start month on, until the advance is repaid (the last one is only what is left), and
 * nothing after the end month. Never the whole advance at once, never before the start.
 */
export function advanceInstalment(
  advance: AdvanceInput,
  year: number,
  month: number,
): Decimal {
  const amount = money(advance.amount);
  const instalment = money(advance.instalment);
  if (!advance.start || amount.lte(0) || instalment.lte(0)) {
    return money(0);
  }
  const current = year * 12 + month - 1;
  const first = monthIndex(advance.start);
  if (current < first || (advance.end && current > monthIndex(advance.end))) {
    return money(0);
  }
  const repaid = Decimal.min(amount, instalment.times(current - first));
  return round2(Decimal.min(instalment, amount.minus(repaid)));
}

/**
 * The employee's social insurance (GOSI) of a month: the plan's employee share % of the basic
 * salary plus the housing allowance, rounded to 2 decimals like the rest of payroll. Nothing else
 * counts (transport, commission, rewards, overtime). 0 without a plan or with a 0 share.
 */
export function socialInsurance(
  salary: MoneyInput,
  housingAllowance: MoneyInput,
  share: MoneyInput,
): Decimal {
  const percent = money(share);
  if (percent.lte(0)) {
    return money(0);
  }
  return round2(sum([salary, housingAllowance]).times(percent).div(100));
}

/** Monthly payroll line of one employee. */
export function calculatePayroll(input: PayrollInput): PayrollResult {
  const delays = bucket(
    delayMinutes(input.attendances, input.shiftStart),
    ruleAmount(input.rules, 'delay', input.salary),
  );
  const overtime = bucket(
    overtimeMinutes(input.attendances, input.shiftEnd),
    ruleAmount(input.rules, 'extra', input.salary),
  );
  const totalRewards = sum(input.rewards);
  const totalDiscounts = sum(input.discounts);
  const totalAdvances = sum(input.advances);
  const totalSocialInsurance = socialInsurance(
    input.salary,
    input.housingAllowance,
    input.socialInsuranceShare,
  );

  const totalSalary = sum([
    input.salary,
    input.transportationAllowance,
    input.housingAllowance,
    input.profitCommission,
    totalRewards,
    overtime.totalAmount,
  ])
    .minus(totalDiscounts)
    .minus(totalAdvances)
    .minus(totalSocialInsurance)
    .minus(delays.totalAmount);

  return {
    delays,
    overtime,
    workHours: workHours(input.attendances),
    totalRewards,
    totalDiscounts,
    totalAdvances,
    totalPledges: sum(input.pledges),
    totalSocialInsurance,
    totalSalary: round2(totalSalary),
  };
}
