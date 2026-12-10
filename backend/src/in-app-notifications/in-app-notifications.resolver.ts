import {
  Resolver,
  Query,
  Mutation,
  Subscription,
  Args,
  ID,
  Int,
  Context,
} from '@nestjs/graphql';
import { NotificationType } from '@prisma/client';
import { EventBus } from '../realtime/event-bus';
import { createEventStream } from '../realtime/event-stream';
import { InAppNotificationsService } from './in-app-notifications.service';
import {
  GqlAppNotification,
  GqlNotificationPage,
  GqlUserNotificationEvent,
} from './in-app-notifications.types';

/**
 * Personal notification surface (TODO_V6 #V6-3).
 *
 * No `@RequirePermissions` anywhere on purpose (same reasoning as
 * `systemSettings`): every signed-in session owns an inbox, and every
 * operation here is scoped to the caller's own `userId` — there is no
 * cross-user data for a permission gate to protect. The global JWT guard
 * still applies to all three transports (HTTP query/mutations, WS
 * subscription).
 */
@Resolver(() => GqlAppNotification)
export class InAppNotificationsResolver {
  constructor(
    // Not named `notifications`: that would collide with the query method.
    private readonly inbox: InAppNotificationsService,
    private readonly eventBus: EventBus,
  ) {}

  @Query(() => GqlNotificationPage, { name: 'notifications' })
  notifications(
    @Args('limit', { type: () => Int, nullable: true }) limit: number | null,
    @Args('cursor', { type: () => String, nullable: true }) cursor: string | null,
    @Context('req') req: any,
  ): Promise<GqlNotificationPage> {
    return this.inbox.findPage(this.callerId(req), limit, cursor);
  }

  @Mutation(() => Boolean, { name: 'markNotificationRead' })
  async markNotificationRead(
    @Args('id', { type: () => ID }) id: string,
    @Context('req') req: any,
  ): Promise<boolean> {
    return this.inbox.markRead(this.callerId(req), id);
  }

  /** Returns how many rows were marked, so the client can resync its badge. */
  @Mutation(() => Int, { name: 'markAllNotificationsRead' })
  async markAllNotificationsRead(@Context('req') req: any): Promise<number> {
    return this.inbox.markAllRead(this.callerId(req));
  }

  /**
   * The `userEvents` stream: one full notification snapshot per event, only
   * to its recipient (`userId === caller` — an equality check, not a
   * permission lookup: a notification is never anyone else's business).
   */
  @Subscription(() => GqlUserNotificationEvent, { name: 'userEvents' })
  async userEvents(
    @Context('req') req: any,
  ): Promise<AsyncIterable<{ userEvents: GqlUserNotificationEvent }>> {
    const userId: string = this.callerId(req);
    return createEventStream(
      this.eventBus,
      'user',
      (event) => event.userId === userId,
      (event) => ({
        userEvents: {
          notification: {
            ...event.notification,
            // The snapshot carries the canonical key as a string (keeps the
            // bus module Prisma-free); it was produced from a Notification
            // row, so the value is always a valid enum member.
            type: event.notification.type as NotificationType,
            createdAt: new Date(event.notification.createdAt),
          },
        },
      }),
    );
  }

  private callerId(req: any): string {
    return req?.user?.sub ?? req?.user?.id;
  }
}
