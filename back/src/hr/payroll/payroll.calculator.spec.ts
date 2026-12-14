import {
  AttendanceDay,
  calculatePayroll,
  delayMinutes,
  overtimeMinutes,
  PayrollInput,
  ruleAmount,
  workHours,
} from './payroll.calculator';

// Salary 4800: the minute rate is 4800 / (30 * 8 * 60) = 1/3.
const day = (entryTime: string, exitTime: string): AttendanceDay => ({
  entryTime,
  exitTime,
});

const ATTENDANCES = [
  day('09:10:00', '17:00:00'), // 10 minutes late, 470 minutes worked
  day('09:00:00', '17:30:00'), // 30 minutes overtime, 510 minutes worked
  day('09:20:00', '18:00:00'), // 20 minutes late, 60 minutes overtime, 520 minutes worked
];

const RULES = [
  { type: 'delay', from_minute: 0, to_minute: 30, salary_percentage: 50 },
  { type: 'extra', from_minute: 0, to_minute: 60, salary_percentage: 100 },
];

const EMPLOYEE: PayrollInput = {
  salary: '4800.00',
  transportationAllowance: '300.00',
  housingAllowance: '500.00',
  profitCommission: null,
  shiftStart: '09:00:00',
  shiftEnd: '17:00:00',
  attendances: ATTENDANCES,
  rewards: ['200.00', '100.50'],
  discounts: ['50.00'],
  advances: ['400.00'],
  pledges: ['999.00'],
  rules: RULES,
};

describe('ruleAmount', () => {
  it('pays the rule window at the minute rate: 30 min * 1/3 * 50% = 5.00', () => {
    expect(ruleAmount(RULES, 'delay', '4800').toFixed(2)).toBe('5.00');
  });

  it('pays 60 min * 1/3 * 100% = 20.00 for the extra rule', () => {
    expect(ruleAmount(RULES, 'extra', '4800').toFixed(2)).toBe('20.00');
  });

  it('rounds to 2 decimals: 14400 salary, 10 min at 33.33% = 3.33', () => {
    const rules = [
      {
        type: 'delay',
        from_minute: 5,
        to_minute: 15,
        salary_percentage: 33.33,
      },
    ];
    expect(ruleAmount(rules, 'delay', '14400').toFixed(2)).toBe('3.33');
  });

  it('uses the last rule of the type', () => {
    const rules = [
      { type: 'delay', from_minute: 0, to_minute: 60, salary_percentage: 100 },
      { type: 'delay', from_minute: 0, to_minute: 30, salary_percentage: 50 },
    ];
    expect(ruleAmount(rules, 'delay', '4800').toFixed(2)).toBe('5.00');
  });

  it('is 0 without a rule of the type, or when to_minute is not after from_minute', () => {
    expect(ruleAmount([], 'delay', '4800').toFixed(2)).toBe('0.00');
    expect(ruleAmount(RULES.slice(1), 'delay', '4800').toFixed(2)).toBe('0.00');
    const backwards = [
      { type: 'delay', from_minute: 40, to_minute: 10, salary_percentage: 50 },
    ];
    expect(ruleAmount(backwards, 'delay', '4800').toFixed(2)).toBe('0.00');
  });

  it('is 0 when the employee has no salary', () => {
    expect(ruleAmount(RULES, 'delay', null).toFixed(2)).toBe('0.00');
  });
});

describe('attendance minutes', () => {
  it('sums the minutes after the shift start: 10 + 20 = 30 late', () => {
    expect(delayMinutes(ATTENDANCES, '09:00:00')).toBe(30);
  });

  it('does not count arriving exactly at the shift start or earlier', () => {
    expect(delayMinutes([day('09:00:00', '17:00:00')], '09:00:00')).toBe(0);
    expect(delayMinutes([day('08:30:00', '17:00:00')], '09:00:00')).toBe(0);
  });

  it('sums the minutes after the shift end: 30 + 60 = 90 overtime', () => {
    expect(overtimeMinutes(ATTENDANCES, '17:00:00')).toBe(90);
  });

  it('counts whole minutes only (59 seconds late is 0 minutes)', () => {
    expect(delayMinutes([day('09:00:59', '17:00:00')], '09:00:00')).toBe(0);
    expect(delayMinutes([day('09:01:59', '17:00:00')], '09:00:00')).toBe(1);
  });

  it('is 0 when the employee has no shift', () => {
    expect(delayMinutes(ATTENDANCES, null)).toBe(0);
    expect(overtimeMinutes(ATTENDANCES, null)).toBe(0);
  });

  it('adds up the worked hours: (470 + 510 + 520) / 60 = 25.00', () => {
    expect(workHours(ATTENDANCES).toFixed(2)).toBe('25.00');
  });

  it('rounds worked hours to 2 decimals: 100 minutes = 1.67', () => {
    expect(workHours([day('08:00:00', '09:40:00')]).toFixed(2)).toBe('1.67');
  });
});

describe('calculatePayroll', () => {
  it('builds the month: base + allowances + rewards + overtime - discounts - advances - delays', () => {
    const result = calculatePayroll(EMPLOYEE);

    expect(result.delays).toMatchObject({ hours: 0, minutes: 30 });
    // delay amount = 30 late minutes * 5.00 = 150
    expect(result.delays.totalAmount.toFixed(2)).toBe('150.00');
    expect(result.overtime).toMatchObject({ hours: 1, minutes: 30 });
    // overtime amount = 90 minutes * 20.00 = 1800
    expect(result.overtime.totalAmount.toFixed(2)).toBe('1800.00');
    expect(result.totalRewards.toString()).toBe('300.5');
    expect(result.totalPledges.toString()).toBe('999');
    // 4800 + 300 + 500 + 0 + 300.5 + 1800 - 50 - 400 - 150
    expect(result.totalSalary.toFixed(2)).toBe('7100.50');
  });

  it('does not subtract pledges from the salary', () => {
    const without = calculatePayroll({ ...EMPLOYEE, pledges: [] });
    expect(without.totalSalary.toFixed(2)).toBe('7100.50');
  });

  it('pays only the base salary for a month without attendance, rewards or deductions', () => {
    const result = calculatePayroll({
      ...EMPLOYEE,
      transportationAllowance: null,
      housingAllowance: null,
      attendances: [],
      rewards: [],
      discounts: [],
      advances: [],
      pledges: [],
    });
    expect(result.totalSalary.toFixed(2)).toBe('4800.00');
    expect(result.workHours.toFixed(2)).toBe('0.00');
  });

  it('rounds the total to 2 decimals, ties away from zero', () => {
    const result = calculatePayroll({
      ...EMPLOYEE,
      attendances: [],
      salary: '0.00',
      transportationAllowance: null,
      housingAllowance: null,
      rewards: ['0.005'],
      discounts: [],
      advances: [],
    });
    expect(result.totalSalary.toFixed(2)).toBe('0.01');
  });

  it('can be negative when deductions are bigger than the pay', () => {
    const result = calculatePayroll({
      ...EMPLOYEE,
      attendances: [],
      discounts: ['6000'],
    });
    // 4800 + 300 + 500 + 300.5 - 6000 - 400
    expect(result.totalSalary.toFixed(2)).toBe('-499.50');
  });
});
