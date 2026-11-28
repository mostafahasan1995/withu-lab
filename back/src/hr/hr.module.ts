import { Module } from '@nestjs/common';
import { AdjustmentsController } from './adjustments/adjustments.controller';
import { DiscountsService } from './adjustments/discounts.service';
import { RewardsService } from './adjustments/rewards.service';
import {
  AdminEmployeeTypesController,
  BusinessEmployeeTypesController,
} from './employee-types/employee-types.controller';
import { EmployeeTypesService } from './employee-types/employee-types.service';
import { EmployeesController } from './employees/employees.controller';
import { EmployeesService } from './employees/employees.service';
import { HrLookups } from './hr-lookups';
import { InsuranceService } from './insurance/insurance.service';
import { PayrollService } from './payroll/payroll.service';
import { PermissionsController } from './permissions.controller';
import { PermissionsService } from './permissions.service';
import { RecordsController } from './records/records.controller';
import { RecordsService } from './records/records.service';
import { SettingsController } from './settings/settings.controller';
import { SettingsService } from './settings/settings.service';

/** ERP human resources: employees, settings, rewards, discounts, insurance, payroll and permissions. */
@Module({
  controllers: [
    EmployeesController,
    SettingsController,
    AdjustmentsController,
    RecordsController,
    BusinessEmployeeTypesController,
    AdminEmployeeTypesController,
    PermissionsController,
  ],
  providers: [
    HrLookups,
    EmployeesService,
    SettingsService,
    RewardsService,
    DiscountsService,
    InsuranceService,
    RecordsService,
    PayrollService,
    EmployeeTypesService,
    PermissionsService,
  ],
})
export class HrModule {}
