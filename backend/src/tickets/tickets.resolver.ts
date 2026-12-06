import {
  Resolver,
  Query,
  Mutation,
  Args,
  ID,
  Context,
  Field,
  ObjectType,
} from '@nestjs/graphql';
import { InputType } from '@nestjs/graphql';
import {
  GqlTicket,
  GqlComment,
  GqlSubtask,
  GqlTicketStatus,
  GqlTicketPriority,
  GqlCategory,
  GqlEnvironment,
  GqlCommentVisibility,
} from './ticket.types';
import { TicketsService } from './tickets.service';
import { RequirePermissions } from '../permissions/decorators/require-permissions.decorator';
import { PERMISSIONS } from '../permissions/permission-keys';

@InputType()
export class CreateTicketInput {
  @Field()
  subject: string;
  @Field()
  description: string;
  @Field(() => GqlCategory)
  category: GqlCategory;
  @Field(() => GqlEnvironment, { nullable: true })
  environment?: GqlEnvironment;
  @Field(() => GqlTicketPriority, { nullable: true })
  priority?: GqlTicketPriority;
  @Field({ nullable: true })
  asset?: string;
  @Field(() => [String], { nullable: true })
  tags?: string[];
}

@InputType()
export class UpdateTicketInput {
  @Field(() => GqlTicketStatus, { nullable: true })
  status?: GqlTicketStatus;
  @Field(() => GqlTicketPriority, { nullable: true })
  priority?: GqlTicketPriority;
  @Field(() => GqlCategory, { nullable: true })
  category?: GqlCategory;
  @Field(() => GqlEnvironment, { nullable: true })
  environment?: GqlEnvironment;
  @Field({ nullable: true })
  subject?: string;
  @Field({ nullable: true })
  description?: string;
  @Field({ nullable: true })
  assignedTeam?: string;
  @Field({ nullable: true })
  asset?: string;
  @Field(() => ID, { nullable: true })
  assigneeId?: string;
  @Field({ nullable: true })
  resolutionNotes?: string;
  @Field(() => [String], { nullable: true })
  tags?: string[];
  @Field(() => Number, { nullable: true })
  slaRemainingMinutes?: number;
}

@InputType()
export class TicketFiltersInput {
  @Field(() => GqlTicketStatus, { nullable: true })
  status?: GqlTicketStatus;
  @Field(() => GqlTicketPriority, { nullable: true })
  priority?: GqlTicketPriority;
  @Field(() => GqlCategory, { nullable: true })
  category?: GqlCategory;
  @Field(() => GqlEnvironment, { nullable: true })
  environment?: GqlEnvironment;
  @Field({ nullable: true })
  assigneeId?: string;
  @Field({ nullable: true })
  requesterId?: string;
  @Field({ nullable: true })
  search?: string;
  @Field({ nullable: true })
  tag?: string;
}

@Resolver(() => GqlTicket)
export class TicketsResolver {
  constructor(private readonly ticketsService: TicketsService) {}

  @Query(() => [GqlTicket], { name: 'tickets' })
  @RequirePermissions(PERMISSIONS.TICKET_READ)
  async tickets(@Args('filters', { nullable: true }) filters: TicketFiltersInput, @Context('req') req: any) {
    return this.ticketsService.findAll(filters ?? {}, req.user.sub);
  }

  @Query(() => GqlTicket, { name: 'ticket' })
  @RequirePermissions(PERMISSIONS.TICKET_READ)
  async ticket(@Args('id', { type: () => ID }) id: string, @Context('req') req: any) {
    return this.ticketsService.findOne(id, req.user.sub);
  }

  @Mutation(() => GqlTicket, { name: 'createTicket' })
  @RequirePermissions(PERMISSIONS.TICKET_CREATE)
  async createTicket(@Args('input') input: CreateTicketInput, @Context('req') req: any) {
    return this.ticketsService.create(input, req.user.sub);
  }

  @Mutation(() => GqlTicket, { name: 'updateTicket' })
  @RequirePermissions(PERMISSIONS.TICKET_UPDATE)
  async updateTicket(
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateTicketInput,
    @Context('req') req: any,
  ) {
    const data = Object.fromEntries(
      Object.entries(input).filter(([, v]) => v !== undefined),
    );
    return this.ticketsService.update(id, data, req.user.sub);
  }

  @Mutation(() => Boolean, { name: 'deleteTicket' })
  @RequirePermissions(PERMISSIONS.TICKET_DELETE)
  async deleteTicket(@Args('id', { type: () => ID }) id: string) {
    return this.ticketsService.remove(id);
  }

  @Mutation(() => Boolean, { name: 'bulkUpdateTickets' })
  @RequirePermissions(PERMISSIONS.TICKET_BULK_UPDATE)
  async bulkUpdateTickets(
    @Args('ids', { type: () => [ID] }) ids: string[],
    @Args('input') input: UpdateTicketInput,
    @Context('req') req: any,
  ) {
    const data = Object.fromEntries(
      Object.entries(input).filter(([, v]) => v !== undefined),
    );
    return this.ticketsService.bulkUpdate(ids, data, req.user.sub);
  }

  // ---- Comments ----

  @Mutation(() => GqlComment, { name: 'addComment' })
  @RequirePermissions(PERMISSIONS.COMMENT_CREATE)
  async addComment(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Args('body', { type: () => String }) body: string,
    @Args('visibility', { type: () => GqlCommentVisibility, defaultValue: GqlCommentVisibility.PUBLIC })
    visibility: GqlCommentVisibility,
    @Context('req') req: any,
  ) {
    return this.ticketsService.addComment(ticketId, body, visibility, req.user.sub);
  }

  @Mutation(() => GqlComment, { name: 'editComment' })
  @RequirePermissions(PERMISSIONS.COMMENT_EDIT_OWN)
  async editComment(
    @Args('commentId', { type: () => ID }) commentId: string,
    @Args('body', { type: () => String }) body: string,
    @Context('req') req: any,
  ) {
    return this.ticketsService.editComment(commentId, body, req.user.sub);
  }

  @Mutation(() => Boolean, { name: 'deleteComment' })
  @RequirePermissions(PERMISSIONS.COMMENT_DELETE_ANY)
  async deleteComment(@Args('commentId', { type: () => ID }) commentId: string, @Context('req') req: any) {
    return this.ticketsService.deleteComment(commentId, req.user.sub);
  }

  // ---- Subtasks ----

  @Mutation(() => GqlSubtask, { name: 'addSubtask' })
  @RequirePermissions(PERMISSIONS.SUBTASK_MANAGE)
  async addSubtask(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Args('title', { type: () => String }) title: string,
    @Context('req') req: any,
  ) {
    return this.ticketsService.addSubtask(ticketId, title, req.user.sub);
  }

  @Mutation(() => GqlSubtask, { name: 'toggleSubtask' })
  @RequirePermissions(PERMISSIONS.SUBTASK_MANAGE)
  async toggleSubtask(
    @Args('subtaskId', { type: () => ID }) subtaskId: string,
    @Args('completed', { type: () => Boolean }) completed: boolean,
    @Context('req') req: any,
  ) {
    return this.ticketsService.toggleSubtask(subtaskId, completed, req.user.sub);
  }

  @Mutation(() => Boolean, { name: 'removeSubtask' })
  @RequirePermissions(PERMISSIONS.SUBTASK_MANAGE)
  async removeSubtask(@Args('subtaskId', { type: () => ID }) subtaskId: string) {
    return this.ticketsService.removeSubtask(subtaskId);
  }
}