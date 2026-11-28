import { CallHandler, ExecutionContext, Sse } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { I18nModule } from 'nestjs-i18n';
import { lastValueFrom, of } from 'rxjs';
import { i18nOptions } from '../i18n/i18n.options';
import {
  MessagedResponse,
  ResponseMessage,
} from './response-message.decorator';
import { ResponseEnvelopeInterceptor } from './response-envelope.interceptor';

class ProbeController {}
const withMessage = () => undefined;
const withoutMessage = () => undefined;
ResponseMessage('common.ok')(withMessage);
const streaming = () => undefined;
Sse()({}, 'streaming', { value: streaming });

function fakeContext(handler: () => void, lang: string): ExecutionContext {
  return {
    getType: () => 'http',
    getHandler: () => handler,
    getClass: () => ProbeController,
    switchToHttp: () => ({ getRequest: () => ({ i18nContext: { lang } }) }),
  } as unknown as ExecutionContext;
}

const handlerReturning = (value: unknown): CallHandler => ({
  handle: () => of(value),
});

describe('ResponseEnvelopeInterceptor', () => {
  let interceptor: ResponseEnvelopeInterceptor<unknown>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [I18nModule.forRoot(i18nOptions)],
      providers: [Reflector, ResponseEnvelopeInterceptor],
    }).compile();
    interceptor = moduleRef.get(ResponseEnvelopeInterceptor);
  });

  it('leaves the messages of an event stream as they are', async () => {
    const event = { type: 'ping', data: '' };

    const result = await lastValueFrom(
      interceptor.intercept(
        fakeContext(streaming, 'en'),
        handlerReturning(event),
      ),
    );

    expect(result).toBe(event);
  });

  it('wraps data with the translated message of @ResponseMessage', async () => {
    const result = await lastValueFrom(
      interceptor.intercept(
        fakeContext(withMessage, 'ar'),
        handlerReturning({ id: 1 }),
      ),
    );

    expect(result).toEqual({
      success: true,
      message: 'تم نجاح العملية',
      data: { id: 1 },
    });
  });

  it('uses an empty message and null data when nothing is set', async () => {
    const result = await lastValueFrom(
      interceptor.intercept(
        fakeContext(withoutMessage, 'en'),
        handlerReturning(undefined),
      ),
    );

    expect(result).toEqual({ success: true, message: '', data: null });
  });
});

describe('ResponseEnvelopeInterceptor with MessagedResponse', () => {
  it('uses the message carried by the result', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [I18nModule.forRoot(i18nOptions)],
      providers: [Reflector, ResponseEnvelopeInterceptor],
    }).compile();
    const interceptor = moduleRef.get(ResponseEnvelopeInterceptor);
    const result = await lastValueFrom(
      interceptor.intercept(
        fakeContext(withMessage, 'en'),
        handlerReturning(new MessagedResponse('Not Available coupon', false)),
      ),
    );
    expect(result).toEqual({
      success: true,
      message: 'Not Available coupon',
      data: false,
    });
  });
});
