import 'reflect-metadata';
import { Module, MiddlewareConsumer } from '@nestjs/common';
import { resolveJwtSecret } from './auth/jwt-secret';
import { normalizeApiPrefix, graphQlPath } from './api-prefix';
import { APP_GUARD } from '@nestjs/core';
import { GraphQLModule } from '@nestjs/graphql';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule, JwtModuleOptions, JwtService } from '@nestjs/jwt';
import { TerminusModule } from '@nestjs/terminus';

import { HealthController } from './health.controller';
import { RateLimitModule } from './common/rate-limit.module';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { TicketsModule } from './tickets/tickets.module';
import { MacrosModule } from './macros/macros.module';
import { RoutingModule } from './routing/routing.module';
import { PermissionsModule } from './permissions/permissions.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { ReferenceModule } from './reference/reference.module';
import { SearchModule } from './search/search.module';
import { SettingsModule } from './settings/settings.module';
import { RealtimeModule } from './realtime/realtime.module';
import { InAppNotificationsModule } from './in-app-notifications/in-app-notifications.module';
import { PresenceModule } from './presence/presence.module';
import { PresenceService } from './presence/presence.service';
import { createPresenceWsHooks } from './presence/presence.ws-hooks';
import { buildGraphqlContext, createWsOnConnect, createWsOnDisconnect } from './realtime/ws-auth';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { PermissionsGuard } from './permissions/guards/permissions.guard';
import { LocaleMiddleware } from './common/locale.middleware';

@Module({
  controllers: [HealthController],
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService): JwtModuleOptions => ({
        // Fail fast when the secret is missing or a well-known weak value —
        // a default secret would let anyone forge ADMIN tokens.
        secret: resolveJwtSecret(config.get<string>('JWT_SECRET')),
        signOptions: { expiresIn: config.get<string>('JWT_EXPIRES_IN', '12h') as any },
      }),
      global: true,
    }),
    GraphQLModule.forRootAsync<ApolloDriverConfig>({
      driver: ApolloDriver,
      // The factory's DI context is the dynamic GraphQL module itself, so a
      // non-global provider must be imported here — `ConfigService` and
      // `JwtService` resolve via their `global` flags, `PresenceService`
      // (V6-4 WS hooks) does not. No cycle: PresenceModule → RealtimeModule
      // → PermissionsModule, none of which import GraphQLModule.
      imports: [PresenceModule],
      inject: [ConfigService, JwtService, PresenceService],
      useFactory: (
        config: ConfigService,
        jwtService: JwtService,
        presenceService: PresenceService,
      ): ApolloDriverConfig => {
        const presenceHooks = createPresenceWsHooks(presenceService);
        return {
          autoSchemaFile: true,
          sortSchema: true,
          // Subpath deployment (v2 #6): GraphQL lives under API_PREFIX when set.
          path: graphQlPath(normalizeApiPrefix(config.get<string>('API_PREFIX'))),
          // One context factory serves both transports; it branches on the
          // first argument (see buildGraphqlContext). TODO_V6 #V6-1.
          context: buildGraphqlContext,
          // Setting `subscriptions` makes the Apollo driver start a graphql-ws
          // server on the same path as the HTTP endpoint. `onConnect` rejects an
          // unauthenticated socket before it is acknowledged (close 4403), and
          // — since V6-4 — the presence hooks register the connection on success
          // and release it on disconnect (ref-counted per user; the registry's
          // pong listener + sweep handle liveness).
          subscriptions: {
            'graphql-ws': {
              onConnect: createWsOnConnect(jwtService, presenceHooks.onAuthorized),
              onDisconnect: createWsOnDisconnect(presenceHooks.onDisconnected),
            },
          },
          buildSchemaOptions: { dateScalarMode: 'isoDate' },
        };
      },
    }),
    TerminusModule,
    RateLimitModule,
    PrismaModule,
    PermissionsModule,
    AuthModule,
    UsersModule,
    TicketsModule,
    MacrosModule,
    RoutingModule,
    NotificationsModule,
    AnalyticsModule,
    ReferenceModule,
    SearchModule,
    SettingsModule,
    RealtimeModule,
    InAppNotificationsModule,
    PresenceModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {
  // Request-scoped Accept-Language so thrown API errors are localized (V3-1).
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(LocaleMiddleware).forRoutes('*');
  }
}