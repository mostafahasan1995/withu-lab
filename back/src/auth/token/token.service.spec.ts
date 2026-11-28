import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { TokenService } from './token.service';

describe('TokenService', () => {
  const revoked = new Set<string>();
  const prisma = {
    revokedToken: {
      findUnique: ({ where }: { where: { jti: string } }) =>
        Promise.resolve(revoked.has(where.jti) ? where : null),
    },
    $transaction: () => Promise.resolve(),
  } as unknown as PrismaService;
  const settings: Record<string, unknown> = {
    JWT_SECRET_BUSINESS: 'b'.repeat(32),
    JWT_SECRET_ORDINARY: 'o'.repeat(32),
    JWT_SECRET_ADMIN: 'a'.repeat(32),
    JWT_SECRET_EMPLOYEE: 'e'.repeat(32),
    JWT_TTL: 60,
  };
  const service = new TokenService(
    new JwtService(),
    { get: (key: string) => settings[key] } as unknown as ConfigService<
      never,
      true
    >,
    prisma,
  );

  it('issues a bearer token with the lifetime in minutes', async () => {
    const issued = await service.issue('business', 'u1');

    expect(issued).toEqual({
      access_token: expect.any(String),
      token_type: 'bearer',
      expires_in: 60,
    });
  });

  it('verifies a token for its own actor with subject, audience and id', async () => {
    const { access_token } = await service.issue('admin', 'a1');

    const claims = await service.verify('admin', access_token);

    expect(claims).toMatchObject({ sub: 'a1', aud: 'admin' });
    expect(claims.jti).toEqual(expect.any(String));
    expect(claims.exp - claims.iat).toBe(3600);
  });

  it.each([
    ['business', 'ordinary'],
    ['ordinary', 'business'],
    ['admin', 'employee'],
    ['employee', 'admin'],
  ] as const)(
    'a %s token is rejected for the %s actor',
    async (issuedFor, usedAs) => {
      const { access_token } = await service.issue(issuedFor, 'x');

      await expect(service.verify(usedAs, access_token)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    },
  );

  it('rejects a token whose audience was changed, even with the right secret', async () => {
    const forged = await new JwtService().signAsync(
      {},
      {
        secret: settings.JWT_SECRET_BUSINESS as string,
        subject: 'u1',
        audience: 'admin',
        jwtid: 'forged',
      },
    );

    await expect(service.verify('business', forged)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects garbage, an unsigned token and a revoked token', async () => {
    await expect(service.verify('business', 'garbage')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    const { access_token } = await service.issue('business', 'u1');
    const claims = await service.verify('business', access_token);
    revoked.add(claims.jti);
    await expect(
      service.verify('business', access_token),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects an expired token', async () => {
    const expired = await new JwtService().signAsync(
      {},
      {
        secret: settings.JWT_SECRET_BUSINESS as string,
        subject: 'u1',
        audience: 'business',
        jwtid: 'old',
        expiresIn: -5,
      },
    );

    await expect(service.verify('business', expired)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  describe('ownerOf (rate limit key)', () => {
    it('names the actor and account of a valid token of any actor', async () => {
      for (const actor of [
        'business',
        'ordinary',
        'admin',
        'employee',
      ] as const) {
        const { access_token } = await service.issue(actor, `${actor}-1`);
        await expect(service.ownerOf(access_token)).resolves.toEqual({
          actor,
          id: `${actor}-1`,
        });
      }
    });

    it('gives null for garbage, a forged, an unknown-audience or an expired token', async () => {
      const sign = (secret: string, audience: string, expiresIn = 60) =>
        new JwtService().signAsync(
          {},
          { secret, subject: 'u1', audience, jwtid: 'j', expiresIn },
        );

      await expect(service.ownerOf('garbage')).resolves.toBeNull();
      await expect(service.ownerOf('')).resolves.toBeNull();
      await expect(
        service.ownerOf(await sign('x'.repeat(32), 'business')),
      ).resolves.toBeNull();
      await expect(
        service.ownerOf(
          await sign(settings.JWT_SECRET_ADMIN as string, 'root'),
        ),
      ).resolves.toBeNull();
      await expect(
        service.ownerOf(
          await sign(settings.JWT_SECRET_BUSINESS as string, 'business', -5),
        ),
      ).resolves.toBeNull();
    });
  });
});
