export interface SmsMessage {
  /** Phone number as stored. */
  to: string;
  text: string;
  channel: 'sms' | 'whatsapp';
}

/** Sends text messages. The real provider is not chosen yet. */
export interface SmsProvider {
  send(message: SmsMessage): Promise<void>;
}

export const SMS_PROVIDER = Symbol('SMS_PROVIDER');
