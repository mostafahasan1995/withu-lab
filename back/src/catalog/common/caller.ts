/** Who calls a route: the business owner of the data, or an admin (old guards `api` and `api_admin`). */
export type Caller = { kind: 'business'; userId: string } | { kind: 'admin' };

export const businessCaller = (userId: string): Caller => ({
  kind: 'business',
  userId,
});

export const ADMIN_CALLER: Caller = { kind: 'admin' };
