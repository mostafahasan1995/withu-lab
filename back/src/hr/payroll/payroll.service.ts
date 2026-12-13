import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import {
  advanceInstalment,
  AttendanceDay,
  calculatePayroll,
  PayRule,
  TimeBucket,
} from './payroll.calculator';

const asTime = (value: Date | null): string | null =>
  value ? value.toISOString().slice(11, 19) : null;

const bucketJson = (bucket: TimeBucket) => ({
  hours: String(bucket.hours),
  minutes: String(bucket.minutes),
  total_amount: bucket.totalAmount.toString(),
  ratePerMinute: bucket.ratePerMinute.toString(),
});

/** Month filter of the old queries: `whereYear` + `whereMonth` (nothing matches without both). */
function monthRange(year?: string, month?: string) {
  const [y, m] = [Number(year), Number(month)];
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) {
    return null;
  }
  return {
    gte: new Date(Date.UTC(y, m - 1, 1)),
    lt: new Date(Date.UTC(y, m, 1)),
  };
}

@Injectable()
export class PayrollService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * One payroll line per employee of the user for the month. Not paginated, like the old route.
   * Advances take their monthly instalment from the repayment start month until repaid (the old
   * code took every advance dated in the month whole).
   */
  async payroll(userId: string, year?: string, month?: string) {
    const range = monthRange(year, month);
    const inMonth = range ? { date: range } : { id: { in: [] } };
    // Advances whose repayment has started by the end of the month (the instalment decides the rest).
    const repaying: Prisma.AdvanceWhereInput = range
      ? { startDate: { lt: range.lt } }
      : { id: { in: [] } };
    const employees = await this.prisma.employee.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      include: {
        attendances: {
          where: {
            ...inMonth,
            entryTime: { not: null },
            exitTime: { not: null },
          } as Prisma.EmployeeAttendanceWhereInput,
        },
        rewards: { where: inMonth },
        discounts: { where: inMonth },
        advances: { where: repaying },
      },
    });
    const pledges = await this.prisma.pledge.findMany({
      where: { employeeId: { in: employees.map((e) => e.id) }, ...inMonth },
    });
    const rules = await this.rulesOf(userId);

    return employees.map((employee) => {
      const attendances: AttendanceDay[] = employee.attendances.map((day) => ({
        entryTime: asTime(day.entryTime) as string,
        exitTime: asTime(day.exitTime) as string,
      }));
      const result = calculatePayroll({
        salary: employee.salary,
        transportationAllowance: employee.transportationAllowance,
        housingAllowance: employee.housingAllowance,
        profitCommission: employee.profitCommission,
        shiftStart: asTime(employee.shiftStart),
        shiftEnd: asTime(employee.shiftEnd),
        attendances,
        rewards: employee.rewards.map((row) => row.value),
        discounts: employee.discounts.map((row) => row.value),
        advances: employee.advances.map((row) =>
          advanceInstalment(
            {
              amount: row.advanceAmount,
              instalment: row.discountAmount,
              start: row.startDate,
              end: row.endDate,
            },
            Number(year),
            Number(month),
          ),
        ),
        pledges: pledges
          .filter((row) => row.employeeId === employee.id)
          .map((row) => row.amount),
        rules,
      });
      const fixed = (value: Prisma.Decimal | null) =>
        value ? value.toFixed(2) : '0';

      return {
        employee: {
          id: employee.id,
          name: employee.employeeName,
          // New (additive): the names and job title the dashboard shows.
          first_name: employee.firstName,
          last_name: employee.lastName,
          job_title: employee.jobTitle,
          salary: fixed(employee.salary),
          transportation_allowance: fixed(employee.transportationAllowance),
          housing_allowance: fixed(employee.housingAllowance),
          profit_commission: fixed(employee.profitCommission),
        },
        total_delays: bucketJson(result.delays),
        work_hours: result.workHours.toString(),
        overtime_hours: bucketJson(result.overtime),
        total_rewards: result.totalRewards.toString(),
        total_discounts: result.totalDiscounts.toString(),
        total_advances: result.totalAdvances.toString(),
        total_pledges: result.totalPledges.toString(),
        total_salary: result.totalSalary.toString(),
      };
    });
  }

  /** Delay and extra-time rules of the user's latest HR settings. */
  private async rulesOf(userId: string): Promise<PayRule[]> {
    const settings = await this.prisma.settingsHr.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    return Array.isArray(settings?.data)
      ? (settings.data as unknown as PayRule[])
      : [];
  }
}
