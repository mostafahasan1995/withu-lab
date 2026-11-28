export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

/** Sends emails. The real transport is not chosen yet. */
export interface MailSender {
  send(message: MailMessage): Promise<void>;
}

export const MAIL_SENDER = Symbol('MAIL_SENDER');
