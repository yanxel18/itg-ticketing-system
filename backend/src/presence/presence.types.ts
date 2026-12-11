import { ObjectType, Field, ID } from '@nestjs/graphql';

/**
 * The wire payload for one presence transition (TODO_V6 #V6-4). Deliberately
 * minimal — `userId` + the new state + when it happened. The registry is the
 * source of truth for the *current* set, so a client that missed an event
 * reconciles with the `usersOnline` query instead of replaying a stream.
 */
@ObjectType()
export class GqlPresenceEvent {
  @Field(() => ID)
  userId: string;

  /** `true` when the user just came online, `false` when they went offline. */
  @Field()
  online: boolean;

  /** ISO timestamp of the transition. */
  @Field()
  at: Date;
}