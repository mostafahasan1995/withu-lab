import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../prisma/prisma.service';
import { Actor } from '../actor';
import { AuthRequest, findAccount } from '../accounts';
import { TokenService } from '../token/token.service';

export const AUTH_ACTORS = 'auth_actors';
export const AUTH_FAILURE_MESSAGE = 'auth_failure_message';
const DEFAULT_FAILURE = 'auth.unauthenticated';

/**
 * Accepts a bearer token of one of the actors listed by the auth decorator.
 * A bad, expired, revoked or wrong-actor token, or a deactivated account, gives 401.
 */
@Injectable()
export class ActorAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    const actors = this.reflector.getAllAndOverride<Actor[]>(
      AUTH_ACTORS,
      targets,
    );
    const failure =
      this.reflector.getAllAndOverride<string | undefined>(
        AUTH_FAILURE_MESSAGE,
        targets,
      ) ?? DEFAULT_FAILURE;

    const request = context.switchToHttp().getRequest<AuthRequest>();
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      throw new UnauthorizedException(failure);
    }

    for (const actor of actors) {
      const claims = await this.tokens
        .verify(actor, token)
        .catch(() => undefined);
      if (!claims) {
        continue;
      }
      const user = await findAccount(this.prisma, actor, claims.sub);
      if (!user) {
        break;
      }
      request.auth = { actor, user, claims };
      return true;
    }
    throw new UnauthorizedException(failure);
  }
}
