import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: true, credentials: true });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: false }),
  );
  const port = process.env.PORT ? Number(process.env.PORT) : 4000;
  // Bind explicitly to all interfaces so the API is reachable via the
  // machine's Tailscale/LAN IPs when run directly (no docker/nginx).
  await app.listen(port, '0.0.0.0');
  // eslint-disable-next-line no-console
  console.log(`Ticketing GraphQL API ready at /graphql on port ${port}`);
}

bootstrap();