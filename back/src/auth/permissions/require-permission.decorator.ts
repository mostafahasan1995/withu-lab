import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { ApiForbiddenResponse } from '@nestjs/swagger';
import { PermissionGuard, REQUIRED_PERMISSION } from './permission.guard';

/**
 * Requires the employee permission `name` (e.g. `show_employee`) on the route.
 * Business tokens pass (the owner may do everything); only employee tokens are checked.
 * Decorators run bottom-up, so write it ABOVE the auth decorator (or put the auth
 * decorator on the controller): `@RequirePermission('x') @BusinessOrEmployeeAuth()`.
 */
export const RequirePermission = (name: string) =>
  applyDecorators(
    SetMetadata(REQUIRED_PERMISSION, name),
    UseGuards(PermissionGuard),
    ApiForbiddenResponse({ description: 'The employee lacks the permission.' }),
  );
