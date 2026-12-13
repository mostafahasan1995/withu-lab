import { ConfigService } from '@nestjs/config';
import { OtpService, StoredOtp } from './otp.service';

const serviceWith = (settings: Record<string, unknown> = {}) =>
  new OtpService({
    get: (key: string) =>
      ({
        NODE_ENV: 'test',
        OTP_TTL_SECONDS: 180,
        OTP_MAX_ATTEMPTS: 3,
        ...settings,
      })[key],
  } as unknown as ConfigService<never, true>);

describe('OtpService', () => {
  const onWrong = jest.fn().mockResolvedValue(undefined);
  beforeEach(() => onWrong.mockClear());

  it('issues a random 4-digit code, stored only as a hash, that expires', async () => {
    const before = Date.now();
    const otp = await serviceWith().issue();

    expect(otp.code).toMatch(/^[1-9][0-9]{3}$/);
    expect(otp.hash).not.toContain(otp.code);
    expect(otp.expiresAt.getTime()).toBeGreaterThanOrEqual(before + 180_000);
    expect(otp.expiresAt.getTime()).toBeLessThan(before + 182_000);
  });

  it('issues a different code each time (a new code replaces the old one)', async () => {
    const service = serviceWith();
    const codes = new Set(
      await Promise.all(
        Array.from({ length: 20 }, async () => (await service.issue()).code),
      ),
    );

    expect(codes.size).toBeGreaterThan(1);
  });

  it('uses the fixed code outside production', async () => {
    const otp = await serviceWith({ OTP_FIXED_CODE: '0000' }).issue();

    expect(otp.code).toBe('0000');
  });

  it('ignores the fixed code in production', async () => {
    const otp = await serviceWith({
      NODE_ENV: 'production',
      OTP_FIXED_CODE: '0000',
    }).issue();

    expect(otp.code).not.toBe('0000');
  });

  describe('verify', () => {
    const service = serviceWith();
    const stored = async (over: Partial<StoredOtp> = {}) => {
      const otp = await service.issue();
      return {
        code: otp.code,
        entry: {
          hash: otp.hash,
          attempts: 0,
          expiresAt: otp.expiresAt,
          ...over,
        },
      };
    };

    it('accepts the right code', async () => {
      const { code, entry } = await stored();

      expect(await service.verify(entry, code, onWrong)).toBe('ok');
      expect(onWrong).not.toHaveBeenCalled();
    });

    it('reports a missing code', async () => {
      expect(await service.verify(null, '1234', onWrong)).toBe('missing');
    });

    it('counts a wrong code as an attempt', async () => {
      const { entry } = await stored();

      expect(await service.verify(entry, 'x', onWrong)).toBe('wrong');
      expect(onWrong).toHaveBeenCalledTimes(1);
    });

    it('rejects an expired code even when it is right', async () => {
      const { code, entry } = await stored({
        expiresAt: new Date(Date.now() - 1),
      });

      expect(await service.verify(entry, code, onWrong)).toBe('expired');
    });

    it('locks after the attempt limit, even for the right code', async () => {
      const { code, entry } = await stored({ attempts: 3 });

      expect(await service.verify(entry, code, onWrong)).toBe('locked');
      expect(onWrong).not.toHaveBeenCalled();
    });
  });

  it('knows when a stored code was issued (its expiry minus the lifetime)', () => {
    const expiresAt = new Date('2026-01-01T10:03:00Z');
    expect(serviceWith().issuedAt({ expiresAt })).toEqual(
      new Date('2026-01-01T10:00:00Z'),
    );
  });
});
