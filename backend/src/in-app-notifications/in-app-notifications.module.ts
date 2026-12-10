import { Module } from '@nestjs/common';
import { RealtimeModule } from '../realtime/realtime.module';
import { InAppNotificationsService } from './in-app-notifications.service';
import { InAppNotificationsResolver } from './in-app-notifications.resolver';

/**
 * In-app notifications (TODO_V6 #V6-3). Imports `RealtimeModule` for the
 * `EventBus`: the service listens on the `ticket` scope to create rows and
 * publishes on the `user` scope; the resolver subscribes the recipient's
 * stream. `PrismaModule` is global, so no import is needed for it.
 *
 * Deliberately separate from the email `NotificationsModule` (v2 #9) — email
 * and in-app are different delivery channels with different lifecycles; the
 * TODO_V6 ticket says so explicitly ("email outbox stays as-is").
 */
@Module({
  imports: [RealtimeModule],
  providers: [InAppNotificationsService, InAppNotificationsResolver],
  // The settings service (and any future producer) injects this service to
  // raise non-ticket notifications — it must be exported, not just provided.
  exports: [InAppNotificationsService],
})
export class InAppNotificationsModule {}
