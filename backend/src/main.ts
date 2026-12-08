import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { normalizeApiPrefix } from './api-prefix';
import { buildCorsOrigin } from './cors';
import { securityHeaders } from './security-headers';
import { resolveTrustProxy } from './trust-proxy';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Security headers (V4-4) must be installed before any route is registered.
  app.use(securityHeaders());
  // Rate limiting counts per client IP (V4-3). Behind a reverse proxy `req.ip`
  // would otherwise be the proxy's address, collapsing every client into one
  // bucket; `trust proxy` makes Express populate `req.ips` from
  // X-Forwarded-For, which the throttler guard reads.
  app.set('trust proxy', resolveTrustProxy(process.env.TRUST_PROXY));
  // Subpath deployment (v2 #6): move HTTP routes (e.g. /health) under
  // API_PREFIX when set. The GraphQL path is handled by GraphQLModule.
  const apiPrefix = normalizeApiPrefix(
    app.get(ConfigService).get<string>('API_PREFIX'),
  );
  if (apiPrefix) app.setGlobalPrefix(apiPrefix);
  app.enableCors({ origin: buildCorsOrigin(), credentials: true });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: false }),
  );
  const port = process.env.PORT ? Number(process.env.PORT) : 4000;
  // Bind explicitly to all interfaces so the API is reachable via the
  // machine's Tailscale/LAN IPs when run directly (no docker/nginx).
  await app.listen(port, '0.0.0.0');
  // eslint-disable-next-line no-console
  console.log(
    `Ticketing GraphQL API ready at ${apiPrefix ? `${apiPrefix}/graphql` : '/graphql'} on port ${port}`,
  );
}

bootstrap();