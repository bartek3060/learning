import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { API_PORT } from './config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  await app.listen(API_PORT);
  console.log(`Lab API on http://localhost:${API_PORT}`);
}

void bootstrap();
