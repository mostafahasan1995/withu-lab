import { SetMetadata } from '@nestjs/common';

export const RESPONSE_MESSAGE = 'response_message';

/** i18n key of the `message` returned with a successful response. */
export const ResponseMessage = (key: string) =>
  SetMetadata(RESPONSE_MESSAGE, key);

/** A result that carries its own message (when it depends on the result, e.g. "Available coupon"). */
export class MessagedResponse<T> {
  constructor(
    readonly message: string,
    readonly data: T,
  ) {}
}
