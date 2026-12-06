import { ObjectType, Field, ID } from '@nestjs/graphql';
import { GqlCategory } from '../tickets/ticket.types';

@ObjectType()
export class GqlRoutingRule {
  @Field(() => ID)
  id: string;
  @Field(() => GqlCategory)
  category: GqlCategory;
  @Field()
  team: string;
  @Field({ nullable: true })
  assigneeId?: string | null;
  @Field()
  slaMinutes: number;
}