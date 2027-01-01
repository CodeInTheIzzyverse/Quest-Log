import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { GlobalExceptionFilter } from './common/http-exception.filter';

async function bootstrap() {
  const logger = new Logger('QuestLogBackend');
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api');
  app.enableCors({
    origin: ['http://127.0.0.1:3000'],
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: false,
    }),
  );
  app.useGlobalFilters(new GlobalExceptionFilter());

  const host = '127.0.0.1';
  const port = Number(process.env.PORT || 3001);
  await app.listen(port, host);
  logger.log(`QuestLog Backend ejecutándose en http://${host}:${port}/api`);
}

bootstrap();
