import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'node:crypto';
import { EnvironmentVariables } from '../../config/env.validation';
import { PrismaService } from '../../prisma/prisma.service';
import { Actor } from '../actor';

export interface TokenClaims {
  /** Account id. */
  sub: string;
  /** The actor the token was issued for. */
  aud: Actor;
  /** Token id, used to revoke the token on logout. */
  jti: string;
  iat: number;
  exp: number;
}

/** What login responses add to the account: `access_token`, `token_type`, `expires_in`. */
export interface IssuedToken {
  access_token: string;
  token_type: 'bearer';
  /** Lifetime in minutes, like the old API. */
  expires_in: number;
}

const SECRET_KEYS = {
  business: 'JWT_SECRET_BUSINESS',
  ordinary: 'JWT_SECRET_ORDINARY',
  admin: 'JWT_SECRET_ADMIN',
  employee: 'JWT_SECRET_EMPLOYEE',
} as const satisfies Record<Actor, keyof EnvironmentVariables>;

/**
 * Signs and verifies actor tokens. Each actor has its own secret and `aud`,
 * so a token only opens the routes of the actor it was issued for.
 * Logout stores the token id in `revoked_tokens` until the token expires.
 */
@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService<EnvironmentVariables, true>,
    private readonly prisma: PrismaService,
  ) {}

  async issue(actor: Actor, accountId: string): Promise<IssuedToken> {
    const minutes = this.config.get('JWT_TTL', { infer: true });
    const access_token = await this.jwt.signAsync(
      {},
      {
        secret: this.secret(actor),
        subject: accountId,
        audience: actor,
        jwtid: randomUUID(),
        expiresIn: minutes * 60,
      },
    );
    return { access_token, token_type: 'bearer', expires_in: minutes };
  }

  /** Returns the claims of a valid, not revoked token of `actor`; throws 401 otherwise. */
  async verify(actor: Actor, token: string): Promise<TokenClaims> {
    let claims: TokenClaims;
    try {
      claims = await this.jwt.verifyAsync<TokenClaims>(token, {
        secret: this.secret(actor),
        audience: actor,
        algorithms: ['HS256'],
      });
    } catch {
      throw new UnauthorizedException('auth.unauthenticated');
    }
    const revoked = await this.prisma.revokedToken.findUnique({
      where: { jti: claims.jti },
    });
    if (revoked) {
      throw new UnauthorizedException('auth.unauthenticated');
    }
    return claims;
  }

  /**
   * The account a token was issued for, from its signature, audience and expiry only (no
   * database, so a revoked token still names its account). The rate limiter keys requests by
   * it before the route's guard runs. `null` for anything that is not a valid token.
   */
  async ownerOf(token: string): Promise<{ actor: Actor; id: string } | null> {
    try {
      const audience = this.jwt.decode<{ aud?: unknown } | null>(token)?.aud;
      const actor = (Object.keys(SECRET_KEYS) as Actor[]).find(
        (key) => key === audience,
      );
      if (!actor) {
        return null;
      }
      const claims = await this.jwt.verifyAsync<TokenClaims>(token, {
        secret: this.secret(actor),
        audience: actor,
        algorithms: ['HS256'],
      });
      return claims.sub ? { actor, id: claims.sub } : null;
    } catch {
      return null;
    }
  }

  async revoke(claims: Pick<TokenClaims, 'jti' | 'exp'>): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.revokedToken.deleteMany({
        where: { expiresAt: { lt: now } },
      }),
      this.prisma.revokedToken.upsert({
        where: { jti: claims.jti },
        create: { jti: claims.jti, expiresAt: new Date(claims.exp * 1000) },
        update: {},
      }),
    ]);
  }

  private secret(actor: Actor): string {
    return this.config.get(SECRET_KEYS[actor], { infer: true });
  }
}
