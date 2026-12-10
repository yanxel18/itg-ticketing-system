import { Resolver, Subscription, Context, ObjectType, Field, ID } from '@nestjs/graphql';
import { EventBus } from './event-bus';
import { createEventStream } from './event-stream';
import { canReceiveTicketEvent, TicketEventViewer } from './ticket-scope';
import { PermissionsService } from '../permissions/permissions.service';
import { PERMISSIONS } from '../permissions/permission-keys';
import { RequirePermissions } from '../permissions/decorators/require-permissions.decorator';

/**
 * The wire payload for one real-time ticket event. Deliberately minimal: it
 * carries enough to identify the ticket and label a toast, and nothing else.
 * The client refetches the ticket (V6-2) rather than trusting a delta here, so
 * the event never goes stale and the schema stays stable as events evolve.
 */
@ObjectType()
export class GqlTicketEvent {
  @Field()
  type: string;
  @Field(() => ID)
  ticketId: string;
  @Field({ nullable: true })
  ticketNumber?: string | null;
}

@Resolver()
export class TicketEventsResolver {
  constructor(
    private readonly eventBus: EventBus,
    private readonly permissions: PermissionsService,
  ) {}

  /**
   * The single real-time stream of V6-1. `ticketEvents` yields one
   * {@link GqlTicketEvent} per change the caller is allowed to see.
   *
   * The connection is already authenticated (graphql-ws `onConnect`), and the
   * global guards have run by the time this resolver is reached — `req.user` is
   * set and `ticket.read` is enforced by `@RequirePermissions`. What remains is
   * *row* scoping: resolve the caller's effective permissions once, then filter
   * every event through {@link canReceiveTicketEvent} before it reaches the
   * socket. Permissions are read here rather than trusted from the JWT so a
   * per-user grant or role change takes effect on the next event, exactly as it
   * would on the next queue refresh.
   */
  @Subscription(() => GqlTicketEvent, { name: 'ticketEvents' })
  @RequirePermissions(PERMISSIONS.TICKET_READ)
  async ticketEvents(
    @Context('req') req: any,
  ): Promise<AsyncIterable<{ ticketEvents: GqlTicketEvent }>> {
    const userId: string = req?.user?.sub ?? req?.user?.id;
    const [canSeeAll, canSeeInternal] = await Promise.all([
      this.permissions.hasPermission(userId, PERMISSIONS.TICKET_ASSIGN),
      this.permissions.hasPermission(userId, PERMISSIONS.COMMENT_READ_INTERNAL),
    ]);
    const viewer: TicketEventViewer = { userId, canSeeAll, canSeeInternal };

    return createEventStream(
      this.eventBus,
      'ticket',
      (event) => canReceiveTicketEvent(event, viewer),
      (event) => ({
        ticketEvents: {
          type: event.type,
          ticketId: event.ticketId,
          ticketNumber: event.ticketNumber ?? null,
        },
      }),
    );
  }
}
