import { ObjectType, Field, ID, registerEnumType } from '@nestjs/graphql';

export enum GqlUserRole {
  ADMIN = 'ADMIN',
  AGENT = 'AGENT',
  REQUESTER = 'REQUESTER',
}
registerEnumType(GqlUserRole, { name: 'UserRole' });

@ObjectType()
export class GqlUserAccount {
  @Field(() => ID)
  id: string;
  @Field()
  email: string;
  @Field()
  name: string;
  @Field({ nullable: true })
  title?: string | null;
  @Field(() => GqlUserRole)
  role: GqlUserRole;
  @Field()
  active: boolean;
  @Field()
  createdAt: Date;
}