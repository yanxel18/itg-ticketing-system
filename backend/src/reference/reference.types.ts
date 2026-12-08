import { Field, ID, ObjectType, registerEnumType } from '@nestjs/graphql';
import { ReferenceKind } from '@prisma/client';

/** Kinds of editable reference data (V3-4). */
export enum GqlReferenceKind {
  TICKET_STATUS = 'TICKET_STATUS',
  TICKET_PRIORITY = 'TICKET_PRIORITY',
  CATEGORY = 'CATEGORY',
  ENVIRONMENT = 'ENVIRONMENT',
}
registerEnumType(GqlReferenceKind, { name: 'ReferenceKind' });

@ObjectType()
export class GqlReferenceValue {
  @Field(() => ID)
  id: string;

  @Field(() => GqlReferenceKind)
  kind: ReferenceKind;

  /** Machine key used in API payloads and i18n bundle lookups. */
  @Field()
  key: string;

  /** Display label; empty means "use the localized key". */
  @Field()
  label: string;

  @Field()
  sortOrder: number;

  @Field()
  active: boolean;

  @Field()
  createdAt: Date;

  @Field()
  updatedAt: Date;
}