import { ObjectType, Field, ID, registerEnumType } from '@nestjs/graphql';

export enum GqlUserRole {
  ADMIN = 'ADMIN',
  AGENT = 'AGENT',
  REQUESTER = 'REQUESTER',
}
registerEnumType(GqlUserRole, { name: 'UserRole' });

export enum GqlUserBase {
  JTY = 'JTY',
  CGTY = 'CGTY',
  KKTY = 'KKTY',
  MSTY = 'MSTY',
  CCTY = 'CCTY',
}
registerEnumType(GqlUserBase, { name: 'UserBase' });

@ObjectType()
export class GqlUserAccount {
  @Field(() => ID)
  id: string;
  @Field()
  email: string;
  /** GID-format username (e.g. jt0191340). Format is not enforced. */
  @Field({ nullable: true })
  username?: string | null;
  @Field()
  name: string;
  @Field({ nullable: true })
  title?: string | null;
  @Field(() => GqlUserBase)
  base: GqlUserBase;
  @Field(() => GqlUserRole)
  role: GqlUserRole;
  @Field()
  active: boolean;
  @Field()
  createdAt: Date;
}