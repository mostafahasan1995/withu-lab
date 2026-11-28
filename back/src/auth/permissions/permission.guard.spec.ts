import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthContext } from '../accounts';
import { PermissionGuard, REQUIRED_PERMISSION } from './permission.guard';

describe('PermissionGuard', () => {
  const count = jest.fn();
  const prisma = { employeePermission: { count } } as unknown as PrismaService;
  const guardFor = (required?: string) => {
    const reflector = {
      getAllAndOverride: (key: string) =>
        key === REQUIRED_PERMISSION ? required : undefined,
    } as unknown as Reflector;
    return new PermissionGuard(reflector, prisma);
  };
  const contextFor = (auth?: Partial<AuthContext>) =>
    ({
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({ getRequest: () => ({ auth }) }),
    }) as never;

  beforeEach(() => count.mockReset());

  it('lets a route without a required permission through', async () => {
    await expect(guardFor().canActivate(contextFor())).resolves.toBe(true);
  });

  it('answers 401 when nobody is authenticated yet', async () => {
    await expect(
      guardFor('show_employee').canActivate(contextFor()),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('lets a business owner pass without checking permissions', async () => {
    const auth = { actor: 'business', user: { id: 'u1' } } as AuthContext;

    await expect(
      guardFor('show_employee').canActivate(contextFor(auth)),
    ).resolves.toBe(true);
    expect(count).not.toHaveBeenCalled();
  });

  it('lets an employee with the permission pass', async () => {
    count.mockResolvedValue(1);
    const auth = { actor: 'employee', user: { id: 'e1' } } as AuthContext;

    await expect(
      guardFor('show_employee').canActivate(contextFor(auth)),
    ).resolves.toBe(true);
    expect(count).toHaveBeenCalledWith({
      where: { employeeId: 'e1', permission: { name: 'show_employee' } },
    });
  });

  it('answers 403 for an employee without the permission', async () => {
    count.mockResolvedValue(0);
    const auth = { actor: 'employee', user: { id: 'e1' } } as AuthContext;

    await expect(
      guardFor('show_employee').canActivate(contextFor(auth)),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
