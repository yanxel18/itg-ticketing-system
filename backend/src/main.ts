import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

/**
 * CORS allowlist (security audit v2 #5): reflecting any origin
 * (`origin: true`) is unsafe. Allow same-host dev origins plus explicit
 * CORS_ORIGINS entries; requests without an Origin header (curl,
 * server-to-server, the Vite proxy) still pass.
 */
function buildCorsOrigin() {
  const allowed = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const isLocalhost = (origin: string) =>
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  return (
    origin: string | undefined,
    callback: (err: Error | null, allow?: boolean) => void,
  ) => {
    if (!origin || isLocalhost(origin) || allowed.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`Origin ${origin} not allowed by CORS`), false);
    }
  };
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: buildCorsOrigin(), credentials: true });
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