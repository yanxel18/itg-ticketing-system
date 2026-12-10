import { Module } from '@nestjs/common';
import { EventBus, InProcessEventBus } from './event-bus';
import { TicketEventsResolver } from './ticket-events.resolver';
import { PermissionsModule } from '../permissions/permissions.module';

/**
 * The real-time backbone (TODO_V6 #V6-1). Owns the {@link EventBus} — provided
 * as a singleton and exported so the ticket service can publish while this
 * module's subscription resolver delivers — and the `ticketEvents` resolver.
 *
 * `EventBus` is the abstract-class DI token; the in-process implementation is
 * bound here. Swapping in the Redis adapter (V6-6) is a one-line change to this
 * `useClass` binding — nothing that publishes or subscribes changes.
 */
@Module({
  imports: [PermissionsModule],
  providers: [
    { provide: EventBus, useClass: InProcessEventBus },
    TicketEventsResolver,
  ],
  exports: [EventBus],
})
export class RealtimeModule {}
