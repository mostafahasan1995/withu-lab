import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export const SWAGGER_PATH = 'docs';

export function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('WithU API')
    .setVersion('1.0')
    .addBearerAuth()
    .addGlobalParameters({
      name: 'lang',
      in: 'header',
      required: false,
      schema: { type: 'string', enum: ['ar', 'en'], default: 'ar' },
    })
    .build();

  SwaggerModule.setup(
    SWAGGER_PATH,
    app,
    () => SwaggerModule.createDocument(app, config),
    { swaggerOptions: { persistAuthorization: true } },
  );
}
