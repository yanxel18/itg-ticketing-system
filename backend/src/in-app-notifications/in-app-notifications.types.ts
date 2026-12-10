import {
  ObjectType,
  Field,
  ID,
  Int,
  registerEnumType,
} from '@nestjs/graphql';
import { NotificationType } from '@prisma/client';

/**
 * The Prisma `NotificationType` enum is registered as the GraphQL enum
 * directly (no parallel `Gql*` mirror): the values are canonical keys the
 * frontend maps to icon + accent colour, and reusing the Prisma type keeps
 * service code cast-free end to end. Every locale renders the text from its
 * own i18n bundle — the values are never user-facing strings.
 */
registerEnumType(NotificationType, { name: 'NotificationType' });

@ObjectType()
export class GqlAppNotification {
  @Field(() => ID)
  id: string;

  @Field(() => NotificationType)
  type: NotificationType;

  /** Snapshot reference — no live ticket row is guaranteed (deletions). */
  @Field({ nullable: true })
  ticketId?: string | null;

  @Field({ nullable: true })
  ticketNumber?: string | null;

  /** Ticket subject snapshot, rendered without a refetch. */
  @Field({ nullable: true })
  subject?: string | null;

  /** Display name of the user whose action triggered it (null = system). */
  @Field({ nullable: true })
  actorName?: string | null;

  /**
   * Type-specific rendering detail: for status changes a
   * "OLD_STATUS → NEW_STATUS" pair of canonical keys (the frontend splits on
   * the arrow and localises each key), for comments a truncated body excerpt,
   * for settings changes a human-readable description.
   */
  @Field({ nullable: true })
  detail?: string | null;

  @Field()
  read: boolean;

  @Field()
  createdAt: Date;
}

/**
 * One page of a user's notification history (cursor-paginated for the lazy
 * loading the owner asked for). `nextCursor` is opaque; null means "no more".
 * `unreadCount` rides along so the bell badge refreshes with every page.
 */
@ObjectType()
export class GqlNotificationPage {
  @Field(() => [GqlAppNotification])
  items: GqlAppNotification[];

  @Field({ nullable: true })
  nextCursor?: string | null;

  @Field(() => Int)
  unreadCount: number;
}

/**
 * The `userEvents` subscription payload: one full notification snapshot per
 * event, so the recipient's open panel can prepend it with no refetch.
 */
@ObjectType()
export class GqlUserNotificationEvent {
  @Field(() => GqlAppNotification)
  notification: GqlAppNotification;
}
