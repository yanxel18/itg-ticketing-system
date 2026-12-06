import { ObjectType, Field, ID } from '@nestjs/graphql';

@ObjectType()
export class GqlMacro {
  @Field(() => ID)
  id: string;
  @Field()
  name: string;
  @Field()
  shortcut: string;
  @Field()
  body: string;
  @Field()
  createdAt: Date;
  @Field()
  updatedAt: Date;
}