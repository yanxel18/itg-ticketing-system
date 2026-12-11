import { Resolver, Query, Subscription, ID } from '@nestjs/graphql';
import { EventBus, REALTIME_EVENTS } from '../realtime/event-bus';
import { createEventStream } from '../realtime/event-stream';
import { PresenceService } from './presence.service';
import { GqlPresenceEvent } from './presence.types';

/**
 * The presence surface (TODO_V6 #V6-4): who is online right now, and the
 * stream of online/offline transitions.
 *
 * No `@RequirePermissions` anywhere — same reasoning as `systemSettings` and
 * the notification inbox: presence is visible to **every signed-in session**
 * (the ticket's privacy decision; documented in `docs/api/realtime.md`). The
 * global JWT guard is the gate: an unauthenticated socket is closed 4403 at
 * the handshake and can never reach either operation. What a client does with
 * the set is a UI concern — the online dots render in User Management
 * (admin-only page) and the assignee pickers.
 */
@Resolver(() => GqlPresenceEvent)
export class PresenceResolver {
  constructor(
    private readonly presence: PresenceService,
    private readonly eventBus: EventBus,
  ) {}

  /** The user ids of everyone connected right now, sorted. */
  @Query(() => [ID!], { name: 'usersOnline' })
  usersOnline(): string[] {
    return this.presence.onlineUserIds();
  }

  /**
   * One event per user-level transition — `presence.online` on a user's first
   * connection, `presence.offline` on their last. A user holding two tabs
   * produces one event per direction, not one per tab (the registry
   * ref-counts). Everyone signed in sees the same stream; there is no
   * per-caller filtering because there is nothing to filter — presence is
   * not sensitive data beyond "this account has an open session".
   */
  @Subscription(() => GqlPresenceEvent, { name: 'presenceEvents' })
  presenceEvents(): AsyncIterable<{ presenceEvents: GqlPresenceEvent }> {
    return createEventStream(
      this.eventBus,
      'presence',
      () => true,
      (event) => ({
        presenceEvents: {
          userId: event.userId,
          online: event.type === REALTIME_EVENTS.PRESENCE_ONLINE,
          at: new Date(event.at),
        },
      }),
    );
  }
}