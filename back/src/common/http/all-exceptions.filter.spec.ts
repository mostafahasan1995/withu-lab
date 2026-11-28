import {
  ArgumentsHost,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { I18nModule } from 'nestjs-i18n';
import { i18nOptions } from '../i18n/i18n.options';
import { ValidationFailedException } from '../validation/validation-failed.exception';
import { ValidationStyle } from '../validation/validation-style.decorator';
import { AllExceptionsFilter } from './all-exceptions.filter';

function fakeHost(lang: string, style?: ValidationStyle) {
  const response = { status: jest.fn(), json: jest.fn() };
  response.status.mockReturnValue(response);
  const host = {
    getType: () => 'http',
    switchToHttp: () => ({
      getRequest: () => ({ i18nContext: { lang }, validationStyle: style }),
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;
  return { host, response };
}

describe('AllExceptionsFilter', () => {
  let filter: AllExceptionsFilter;
  let logError: jest.SpyInstance;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [I18nModule.forRoot(i18nOptions)],
      providers: [AllExceptionsFilter],
    }).compile();
    filter = moduleRef.get(AllExceptionsFilter);
  });

  beforeEach(() => {
    logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });

  it('translates a thrown i18n key', () => {
    const { host, response } = fakeHost('en');

    filter.catch(
      new ServiceUnavailableException('common.database_unavailable'),
      host,
    );

    expect(response.status).toHaveBeenCalledWith(503);
    expect(response.json).toHaveBeenCalledWith({
      success: false,
      message: 'The database is currently unavailable.',
    });
  });

  it("hides Nest's own messages behind the generic status text", () => {
    const { host, response } = fakeHost('ar');

    filter.catch(new NotFoundException('Cannot GET /api/v1/x'), host);

    expect(response.status).toHaveBeenCalledWith(404);
    expect(response.json).toHaveBeenCalledWith({
      success: false,
      message: 'غير موجود.',
    });
  });

  it('returns 500 for unknown errors and logs them', () => {
    const { host, response } = fakeHost('en');

    filter.catch(new Error('boom'), host);

    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith({
      success: false,
      message: 'Server Error.',
    });
    expect(logError).toHaveBeenCalled();
  });

  describe('validation errors (laravel style, 422)', () => {
    const exception = new ValidationFailedException([
      { path: 'name', rule: 'required', args: {}, fallback: '' },
      { path: 'nights', rule: 'min_numeric', args: { min: 1 }, fallback: '' },
      { path: 'phone', rule: 'isPhoneNumber', args: {}, fallback: 'bad phone' },
    ]);

    it('formats Arabic messages with translated attributes', () => {
      const { host, response } = fakeHost('ar', 'laravel');

      filter.catch(exception, host);

      expect(response.status).toHaveBeenCalledWith(422);
      expect(response.json).toHaveBeenCalledWith({
        success: false,
        message: 'الاسم مطلوب. (و2 أخطاء أخرى)',
        errors: {
          name: ['الاسم مطلوب.'],
          nights: ['يجب أن تكون قيمة nights مساوية أو أكبر لـ 1.'],
          phone: ['bad phone'],
        },
      });
    });

    it('formats English messages like Laravel', () => {
      const { host, response } = fakeHost('en', 'laravel');

      filter.catch(
        new ValidationFailedException(exception.issues.slice(0, 2)),
        host,
      );

      expect(response.json).toHaveBeenCalledWith({
        success: false,
        message: 'The name field is required. (and 1 more error)',
        errors: {
          name: ['The name field is required.'],
          nights: ['The nights must be at least 1.'],
        },
      });
    });
  });
  describe('validation errors (default message style, 400)', () => {
    const exception = new ValidationFailedException([
      { path: 'phone', rule: 'required', args: {}, fallback: '' },
      { path: 'phone', rule: 'min_string', args: { min: 9 }, fallback: '' },
      { path: 'code', rule: 'required', args: {}, fallback: '' },
    ]);

    it('joins the first error of each field with a newline', () => {
      const { host, response } = fakeHost('en');

      filter.catch(exception, host);

      expect(response.status).toHaveBeenCalledWith(400);
      expect(response.json).toHaveBeenCalledWith({
        success: false,
        message: 'The phone field is required. \n The code field is required.',
      });
    });

    it('returns only the errors map in errors style (422)', () => {
      const { host, response } = fakeHost('en', 'errors');

      filter.catch(exception, host);

      expect(response.status).toHaveBeenCalledWith(422);
      expect(response.json).toHaveBeenCalledWith({
        errors: {
          phone: ['The phone field is required.', expect.any(String)],
          code: ['The code field is required.'],
        },
      });
    });
  });
});
