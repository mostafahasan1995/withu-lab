import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthRequest } from '../accounts';

export const REQUIRED_PERMISSION = 'required_permission';

/** 403 when an employee token lacks the permission. Runs after the auth guard. */
@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string | undefined>(
      REQUIRED_PERMISSION,
      [context.getHandler(), context.getClass()],
    );
    if (!required) {
      return true;
    }

    const auth = context.switchToHttp().getRequest<AuthRequest>().auth;
    if (!auth) {
      throw new UnauthorizedException('auth.unauthenticated');
    }
    if (auth.actor !== 'employee') {
      return true;
    }

    const granted = await this.prisma.employeePermission.count({
      where: { employeeId: auth.user.id, permission: { name: required } },
    });
    if (granted === 0) {
      throw new ForbiddenException();
    }
    return true;
  }
}
