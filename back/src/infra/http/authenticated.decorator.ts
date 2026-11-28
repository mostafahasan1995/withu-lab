import { applyDecorators } from '@nestjs/common';
import { AdminAuth, BusinessAuth } from '../../auth/guards/auth.decorators';

/** Who may call a route: the old guards `auth:api` (business) and `auth:api_admin` (admin). */
export type Actor = 'business' | 'admin';

/** Protects a route for an actor with the real JWT guards. */
export const Authenticated = (actor: Actor) =>
  applyDecorators(actor === 'admin' ? AdminAuth() : BusinessAuth());
