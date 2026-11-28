import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AuthContext, AuthRequest } from '../accounts';

/**
 * The authenticated account row. Pass the expected row type:
 * `@CurrentUser() user: User` (cast, the guard cannot know which actor the route uses).
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthRequest>().auth?.user,
);

/** Actor, account and token claims of the request (e.g. `jti` for logout). */
export const CurrentAuth = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthContext | undefined =>
    context.switchToHttp().getRequest<AuthRequest>().auth,
);
