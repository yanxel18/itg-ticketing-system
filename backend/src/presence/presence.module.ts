import { Module } from '@nestjs/common';
import { RealtimeModule } from '../realtime/realtime.module';
import { PresenceRegistry } from './presence-registry';
import { PresenceService } from './presence.service';
import { PresenceResolver } from './presence.resolver';

/**
 * Presence (TODO_V6 #V6-4): the in-process connection registry, the
 * transition/sweep policy, and the `usersOnline` / `presenceEvents` surface.
 *
 * `PresenceService` is exported because `AppModule` injects it into the
 * WebSocket hooks (`createPresenceWsHooks`) that feed the registry from the
 * connection lifecycle. The registry stays a plain in-process `Map` — the
 * Redis-backed swap for multi-instance deployments is V6-6, behind the same
 * two classes.
 */
@Module({
  imports: [RealtimeModule],
  providers: [PresenceRegistry, PresenceService, PresenceResolver],
  exports: [PresenceService, PresenceRegistry],
})
export class PresenceModule {}