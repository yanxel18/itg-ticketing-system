import {
  ObjectType,
  Field,
  ID,
  registerEnumType,
  Int,
} from '@nestjs/graphql';
import { GqlUserBase } from '../users/users.types';

export enum GqlTicketStatus {
  OPEN = 'OPEN',
  IN_PROGRESS = 'IN_PROGRESS',
  PENDING_CUSTOMER = 'PENDING_CUSTOMER',
  ESCALATED = 'ESCALATED',
  RESOLVED = 'RESOLVED',
  CLOSED = 'CLOSED',
}

export enum GqlTicketPriority {
  CRITICAL = 'CRITICAL',
  HIGH = 'HIGH',
  MEDIUM = 'MEDIUM',
  LOW = 'LOW',
}

export enum GqlCategory {
  INFRASTRUCTURE_CLOUD = 'INFRASTRUCTURE_CLOUD',
  IDENTITY_IAM = 'IDENTITY_IAM',
  NETWORK_VPN = 'NETWORK_VPN',
  ENDPOINT_HARDWARE = 'ENDPOINT_HARDWARE',
  ENTERPRISE_SAAS = 'ENTERPRISE_SAAS',
  SECURITY_INCIDENT = 'SECURITY_INCIDENT',
}

export enum GqlEnvironment {
  PRODUCTION = 'PRODUCTION',
  STAGING = 'STAGING',
  CORPORATE_HQ = 'CORPORATE_HQ',
  REMOTE = 'REMOTE',
}

export enum GqlCommentVisibility {
  PUBLIC = 'PUBLIC',
  INTERNAL = 'INTERNAL',
}

registerEnumType(GqlTicketStatus, { name: 'TicketStatus' });
registerEnumType(GqlTicketPriority, { name: 'TicketPriority' });
registerEnumType(GqlCategory, { name: 'Category' });
registerEnumType(GqlEnvironment, { name: 'Environment' });
registerEnumType(GqlCommentVisibility, { name: 'CommentVisibility' });

@ObjectType()
export class GqlUser {
  @Field(() => ID)
  id: string;
  @Field()
  email: string;
  @Field()
  name: string;
  @Field({ nullable: true })
  title?: string | null;
  // Lets the ticket queue filter by the requester's business-unit base
  // (V5-16); the account model already carries it.
  @Field(() => GqlUserBase, { nullable: true })
  base?: string | null;
  @Field()
  role: string;
}

@ObjectType()
export class GqlComment {
  @Field(() => ID)
  id: string;
  @Field()
  body: string;
  @Field(() => GqlCommentVisibility)
  visibility: GqlCommentVisibility;
  @Field()
  edited: boolean;
  @Field(() => GqlUser)
  author: GqlUser;
  @Field()
  createdAt: Date;
  @Field()
  updatedAt: Date;
}

@ObjectType()
export class GqlSubtask {
  @Field(() => ID)
  id: string;
  @Field()
  title: string;
  @Field()
  completed: boolean;
  @Field(() => GqlUser, { nullable: true })
  assignee?: GqlUser | null;
  @Field()
  createdAt: Date;
}

@ObjectType()
export class GqlAuditLog {
  @Field(() => ID)
  id: string;
  @Field()
  action: string;
  @Field(() => GqlUser)
  actor: GqlUser;
  @Field()
  createdAt: Date;
}

@ObjectType()
export class GqlTicket {
  @Field(() => ID)
  id: string;
  @Field()
  ticketNumber: string;
  @Field()
  subject: string;
  @Field()
  description: string;
  @Field(() => GqlTicketStatus)
  status: GqlTicketStatus;
  @Field(() => GqlTicketPriority)
  priority: GqlTicketPriority;
  @Field(() => GqlCategory)
  category: GqlCategory;
  @Field(() => GqlEnvironment)
  environment: GqlEnvironment;
  @Field({ nullable: true })
  assignedTeam?: string | null;
  @Field({ nullable: true })
  asset?: string | null;
  @Field(() => Int)
  slaTargetMinutes: number;
  @Field(() => Int)
  slaRemainingMinutes: number;
  @Field({ nullable: true })
  resolutionNotes?: string | null;
  @Field(() => [String])
  tags: string[];
  @Field(() => GqlUser)
  requester: GqlUser;
  @Field(() => GqlUser, { nullable: true })
  assignee?: GqlUser | null;
  @Field(() => [GqlComment])
  comments: GqlComment[];
  @Field(() => [GqlSubtask])
  subtasks: GqlSubtask[];
  @Field(() => [GqlAuditLog])
  auditLogs: GqlAuditLog[];
  @Field()
  createdAt: Date;
  @Field()
  updatedAt: Date;
}