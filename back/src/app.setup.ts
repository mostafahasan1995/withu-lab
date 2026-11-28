import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { setupSwagger } from './common/swagger/setup-swagger';
import {
  Environment,
  EnvironmentVariables,
  StorageDriver,
} from './config/env.validation';
import { serveLocalUploads } from './infra/storage/serve-uploads';

export const API_PREFIX = 'api/v1';

/** App-level settings that cannot live in a module; shared by main.ts and e2e tests. */
export function configureApp(app: NestExpressApplication): void {
  const config =
    app.get<ConfigService<EnvironmentVariables, true>>(ConfigService);
  const origin = config.get('CORS_ORIGIN', { infer: true });

  app.setGlobalPrefix(API_PREFIX, { exclude: ['health'] });
  app.enableCors({ origin: origin === '*' ? '*' : origin.split(',') });
  // Express 5 parses `a[]=1&b[c]=2` only in extended mode; the old clients send PHP-style arrays.
  app.set('query parser', 'extended');
  app.set('trust proxy', config.get('TRUST_PROXY_HOPS', { infer: true }));
  app.enableShutdownHooks();

  // S3 serves its own files; the local disk is served here, under STORAGE_PUBLIC_URL's path.
  if (config.get('STORAGE_DRIVER', { infer: true }) === StorageDriver.Local) {
    serveLocalUploads(
      app,
      config.get('STORAGE_LOCAL_DIR', { infer: true }),
      config.get('STORAGE_PUBLIC_URL', { infer: true }),
    );
  }

  if (config.get('NODE_ENV', { infer: true }) !== Environment.Production) {
    setupSwagger(app);
  }
}
