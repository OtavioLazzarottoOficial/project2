import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.ts';
import { EnvService } from './env/env.service.ts';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // A importação envia o CSV no corpo JSON; arquivos do ERP passam de 100 kB.
  app.useBodyParser('json', { limit: '5mb' });

  const envService = app.get(EnvService);
  const corsOrigins = envService.get('CORS_ORIGINS');

  app.enableCors({
    origin:
      corsOrigins === '*'
        ? true
        : corsOrigins.split(',').map((origin) => origin.trim()),
    credentials: true,
  });

  const port = envService.get('PORT');

  await app.listen(port);
}
await bootstrap();
