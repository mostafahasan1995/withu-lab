import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { Actor } from '../actor';
import {
  ActorAuthGuard,
  AUTH_ACTORS,
  AUTH_FAILURE_MESSAGE,
} from './actor-auth.guard';

function actorAuth(actors: Actor[], failureMessage?: string) {
  return applyDecorators(
    SetMetadata(AUTH_ACTORS, actors),
    SetMetadata(AUTH_FAILURE_MESSAGE, failureMessage),
    UseGuards(ActorAuthGuard),
    ApiBearerAuth(),
    ApiUnauthorizedResponse({ description: 'Unauthenticated.' }),
  );
}

/** Business account (`users`, old guard `api`). */
export const BusinessAuth = () => actorAuth(['business']);
/** Tenant account (`user_ordinaries`, old guard `api_ord`). */
export const OrdinaryAuth = () => actorAuth(['ordinary']);
/** Platform admin (old guard `api_admin`). Optional i18n key for the 401 message. */
export const AdminAuth = (failureMessage?: string) =>
  actorAuth(['admin'], failureMessage);
/** Employee of a business account (old guard `api_employees`). */
export const EmployeeAuth = () => actorAuth(['employee']);
/** Routes the business owner and its employees share; pair with `@RequirePermission`. */
export const BusinessOrEmployeeAuth = () => actorAuth(['business', 'employee']);
