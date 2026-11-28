import { toLaravelTimestamp } from '../../common/serialization/to-api-row';
import { Employee, Permission } from '../../generated/prisma/client';
import { apiRow } from '../hr-support';

/** Old Spatie morph type of the employee permission rows. */
const EMPLOYEE_MORPH = 'App\\Models\\HumanResourcesSection\\Employee';
const DAMASCUS_OFFSET_MS = 3 * 3_600_000;

/**
 * Employee as Laravel showed it: no timestamps or password, `permissions` (with their
 * pivot) only when loaded.
 */
export function employeeJson(
  employee: Employee,
  permissions?: { permission: Permission }[],
) {
  const json = apiRow(employee, {
    hidden: ['createdAt', 'updatedAt', 'password'],
    times: ['shiftStart', 'shiftEnd', 'overtimeStart', 'overtimeEnd'],
  });
  // The old `date` cast showed midnight of the Damascus day in UTC.
  if (employee.birthDate) {
    json.birth_date = toLaravelTimestamp(
      new Date(employee.birthDate.getTime() - DAMASCUS_OFFSET_MS),
    );
  }
  if (permissions) {
    json.permissions = permissions.map(({ permission }) => ({
      ...apiRow(permission),
      pivot: {
        model_id: employee.id,
        permission_id: permission.id,
        model_type: EMPLOYEE_MORPH,
      },
    }));
  }
  return json;
}

/** Employee with its type, as listed inside rewards, discounts and attendances. */
export function employeeWithTypeJson(
  employee: Employee & { employeeType: { id: string } & object },
) {
  const { employeeType, ...row } = employee;
  return {
    ...employeeJson(row as Employee),
    employee_type: apiRow(employeeType, { hidden: ['createdAt', 'updatedAt'] }),
  };
}
