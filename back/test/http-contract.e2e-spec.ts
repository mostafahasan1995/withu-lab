import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { IsInt, IsNotEmpty, IsString, Min } from 'class-validator';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { TokenService } from '../src/auth/token/token.service';
import { ResponseMessage } from '../src/common/http/response-message.decorator';
import { UseValidationStyle } from '../src/common/validation/validation-style.decorator';
import { createTestApp } from './create-test-app';

class ProbeDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsInt()
  @Min(1)
  nights: number;
}

// Test-only routes to exercise the shared HTTP behaviour.
@Controller('probe')
class ProbeController {
  @Get()
  @ResponseMessage('common.ok')
  get() {
    return { id: 1 };
  }

  @Post()
  @HttpCode(200)
  create(@Body() dto: ProbeDto) {
    return dto;
  }

  @Post('laravel')
  @HttpCode(200)
  @UseValidationStyle('laravel')
  createLaravel(@Body() dto: ProbeDto) {
    return dto;
  }

  @Get('crash')
  crash(): never {
    throw new Error('boom');
  }
}

describe('HTTP contract (e2e)', () => {
  let app: NestExpressApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp([ProbeController]);
  });

  afterAll(async () => {
    await app.close();
  });

  it('wraps success responses under /api/v1, in Arabic by default', () => {
    return http()
      .get('/api/v1/probe')
      .expect(200)
      .expect({ success: true, message: 'تم نجاح العملية', data: { id: 1 } });
  });

  it('uses the lang header', () => {
    return http()
      .get('/api/v1/probe')
      .set('lang', 'en')
      .expect(200)
      .expect({ success: true, message: 'successfully', data: { id: 1 } });
  });

  it('falls back to English for an unsupported language', () => {
    return http()
      .get('/api/v1/probe')
      .set('lang', 'fr')
      .expect(200)
      .expect({ success: true, message: 'successfully', data: { id: 1 } });
  });

  it('returns a 400 message by default, like BaseRequest', () => {
    return http()
      .post('/api/v1/probe')
      .set('lang', 'en')
      .send({ nights: 0, unknown: 'x' })
      .expect(400)
      .expect({
        success: false,
        message:
          'The name field is required. \n The nights must be at least 1.',
      });
  });

  it('returns Laravel-style 422 on a laravel-style route', () => {
    return http()
      .post('/api/v1/probe/laravel')
      .set('lang', 'en')
      .send({ nights: 0, unknown: 'x' })
      .expect(422)
      .expect({
        success: false,
        message: 'The name field is required. (and 1 more error)',
        errors: {
          name: ['The name field is required.'],
          nights: ['The nights must be at least 1.'],
        },
      });
  });

  it('strips unknown fields from valid input', () => {
    return http()
      .post('/api/v1/probe')
      .send({ name: 'Ali', nights: 2, unknown: 'x' })
      .expect(200)
      .expect({ success: true, message: '', data: { name: 'Ali', nights: 2 } });
  });

  it('returns a translated 404 for unknown routes', () => {
    return http()
      .get('/api/v1/missing')
      .expect(404)
      .expect({ success: false, message: 'غير موجود.' });
  });

  it('returns a generic 500 without leaking the error', () => {
    return http()
      .get('/api/v1/probe/crash')
      .set('lang', 'en')
      .expect(500)
      .expect({ success: false, message: 'Server Error.' });
  });

  it('allows cross-origin requests from any origin', () => {
    return http()
      .options('/api/v1/probe')
      .set('Origin', 'https://withu.sa')
      .set('Access-Control-Request-Method', 'POST')
      .expect(204)
      .expect('Access-Control-Allow-Origin', '*');
  });

  it('serves the OpenAPI document with the lang header', async () => {
    const { body } = await http().get('/docs-json').expect(200);

    expect(body.info.title).toBe('WithU API');
    expect(body.paths['/health'].get.parameters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'lang', in: 'header' }),
      ]),
    );
  });
});

describe('Rate limit (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp([ProbeController]);
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows 60 requests per minute across all routes, then 429', async () => {
    const server = app.getHttpServer();
    for (let i = 0; i < 30; i++) {
      await request(server).get('/api/v1/probe').expect(200);
      await request(server)
        .post('/api/v1/probe')
        .send({ name: 'A', nights: 1 })
        .expect(200);
    }

    await request(server)
      .get('/api/v1/probe')
      .set('lang', 'en')
      .expect(429)
      .expect({ success: false, message: 'Too Many Attempts.' });
    // TRUST_PROXY_HOPS=0: a client's X-Forwarded-For is not its IP.
    await request(server)
      .get('/api/v1/probe')
      .set('X-Forwarded-For', '198.51.100.7')
      .expect(429);
  });

  it('gives every logged-in account its own budget, from the same IP', async () => {
    const server = app.getHttpServer();
    const tokens = app.get(TokenService);
    const bearer = async () =>
      `Bearer ${(await tokens.issue('ordinary', randomUUID())).access_token}`;
    const first = await bearer();
    const second = await bearer();

    for (let i = 0; i < 60; i++) {
      await request(server)
        .get('/api/v1/probe')
        .set('Authorization', first)
        .expect(200);
    }
    await request(server)
      .get('/api/v1/probe')
      .set('Authorization', first)
      .expect(429);
    const other = await request(server)
      .get('/api/v1/probe')
      .set('Authorization', second)
      .expect(200);
    expect(other.headers['x-ratelimit-remaining']).toBe('59');
    // A token that does not verify counts against the IP (spent by the test above).
    await request(server)
      .get('/api/v1/probe')
      .set('Authorization', `${first}x`)
      .expect(429);
  });
});

describe('Rate limit behind a proxy (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp([ProbeController]);
    // TRUST_PROXY_HOPS=1, like the web and admin servers in front of the API.
    app.set('trust proxy', 1);
  });

  afterAll(async () => {
    await app.close();
  });

  it('counts the IP the proxy forwarded, not one the client put in front of it', async () => {
    const server = app.getHttpServer();
    const from = (forwardedFor: string) =>
      request(server).get('/api/v1/probe').set('X-Forwarded-For', forwardedFor);

    for (let i = 0; i < 60; i++) {
      await from('203.0.113.1').expect(200);
    }
    await from('203.0.113.1').expect(429);
    await from('198.51.100.7, 203.0.113.1').expect(429);
    const other = await from('203.0.113.2').expect(200);
    expect(other.headers['x-ratelimit-remaining']).toBe('59');
  });
});
