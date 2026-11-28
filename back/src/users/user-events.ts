/**
 * Emitted (EventEmitter2) after a business user is created. The old `User::created`
 * hook seeded the chart of accounts and accounting settings; the accounting module listens.
 */
export const BUSINESS_USER_CREATED = 'business-user.created';

export interface BusinessUserCreated {
  userId: string;
}
