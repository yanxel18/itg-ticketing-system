import { Field, Float, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class GqlSearchHit {
  @Field()
  id: string;

  @Field()
  type: string;

  @Field({ nullable: true })
  ticketId?: string;

  @Field()
  title: string;

  @Field()
  snippet: string;

  @Field()
  ref: string;

  @Field({ nullable: true })
  status?: string;

  @Field({ nullable: true })
  priority?: string;

  @Field({ nullable: true })
  category?: string;

  @Field({ nullable: true })
  requesterName?: string;

  @Field({ nullable: true })
  assigneeName?: string;

  @Field(() => Float)
  score: number;
}