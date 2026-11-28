import { throttleTracker, type TokenOwnerOf } from './throttle-tracker';

describe('throttleTracker', () => {
  const owners: Record<string, { actor: string; id: string }> = {
    'token-a': { actor: 'business', id: 'u1' },
    'token-b': { actor: 'ordinary', id: 'u2' },
  };
  const ownerOf: TokenOwnerOf = (token) =>
    Promise.resolve(owners[token] ?? null);
  const req = (ip: string, authorization?: string) => ({
    ip,
    headers: authorization ? { authorization } : {},
  });

  it('keys a request with a valid token by its account, whatever the IP', async () => {
    await expect(
      throttleTracker(req('10.0.0.5', 'Bearer token-a'), ownerOf),
    ).resolves.toBe('business:u1');
    await expect(
      throttleTracker(req('10.0.0.5', 'bearer token-b'), ownerOf),
    ).resolves.toBe('ordinary:u2');
    await expect(
      throttleTracker(req('203.0.113.9', 'Bearer token-a'), ownerOf),
    ).resolves.toBe('business:u1');
  });

  it('keys by the client IP without a token or with one that is not valid', async () => {
    await expect(throttleTracker(req('203.0.113.9'), ownerOf)).resolves.toBe(
      'ip:203.0.113.9',
    );
    await expect(
      throttleTracker(req('203.0.113.9', 'Bearer forged'), ownerOf),
    ).resolves.toBe('ip:203.0.113.9');
    await expect(
      throttleTracker(req('203.0.113.9', 'Basic token-a'), ownerOf),
    ).resolves.toBe('ip:203.0.113.9');
    await expect(
      throttleTracker(req('203.0.113.9', 'Bearer'), ownerOf),
    ).resolves.toBe('ip:203.0.113.9');
  });

  it('counts an IPv6 client by its /64, like the default tracker', async () => {
    await expect(
      throttleTracker(req('2001:db8:1:2:aaaa::1'), ownerOf),
    ).resolves.toBe(await throttleTracker(req('2001:db8:1:2::ffff'), ownerOf));
  });

  it('never lets an IP key look like an account key', async () => {
    await expect(
      throttleTracker(req('business:u1'), ownerOf),
    ).resolves.not.toBe('business:u1');
  });
});
