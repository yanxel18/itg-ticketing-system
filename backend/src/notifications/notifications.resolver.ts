import { Resolver, Query, Mutation, Args, ID, Int } from '@nestjs/graphql';
import {
  GqlSmtpSettings,
  GqlEmailTemplate,
  GqlEmailMessage,
} from './notifications.types';
import { NotificationsService } from './notifications.service';
import { RequirePermissions } from '../permissions/decorators/require-permissions.decorator';
import { PERMISSIONS } from '../permissions/permission-keys';

@Resolver()
export class NotificationsResolver {
  constructor(private readonly notifications: NotificationsService) {}

  @Query(() => GqlSmtpSettings, { name: 'smtpSettings' })
  @RequirePermissions(PERMISSIONS.EMAIL_SETTINGS_MANAGE)
  async smtpSettings() {
    return this.notifications.getSettings();
  }

  @Mutation(() => GqlSmtpSettings, { name: 'updateSmtpSettings' })
  @RequirePermissions(PERMISSIONS.EMAIL_SETTINGS_MANAGE)
  async updateSmtpSettings(
    @Args('host', { type: () => String, nullable: true }) host?: string,
    @Args('port', { type: () => Int, nullable: true }) port?: number,
    @Args('secure', { type: () => Boolean, nullable: true }) secure?: boolean,
    @Args('user', { type: () => String, nullable: true }) user?: string,
    @Args('password', { type: () => String, nullable: true }) password?: string,
    @Args('fromEmail', { type: () => String, nullable: true }) fromEmail?: string,
    @Args('fromName', { type: () => String, nullable: true }) fromName?: string,
  ) {
    return this.notifications.updateSettings({
      host,
      port,
      secure,
      user,
      password,
      fromEmail,
      fromName,
    });
  }

  @Query(() => [GqlEmailTemplate], { name: 'emailTemplates' })
  @RequirePermissions(PERMISSIONS.EMAIL_SETTINGS_MANAGE)
  async emailTemplates() {
    return this.notifications.findTemplates();
  }

  @Mutation(() => GqlEmailTemplate, { name: 'updateEmailTemplate' })
  @RequirePermissions(PERMISSIONS.EMAIL_SETTINGS_MANAGE)
  async updateEmailTemplate(
    @Args('id', { type: () => ID }) id: string,
    @Args('subject', { type: () => String, nullable: true }) subject?: string,
    @Args('body', { type: () => String, nullable: true }) body?: string,
    @Args('enabled', { type: () => Boolean, nullable: true }) enabled?: boolean,
  ) {
    return this.notifications.updateTemplate(id, { subject, body, enabled });
  }

  @Query(() => [GqlEmailMessage], { name: 'emailOutbox' })
  @RequirePermissions(PERMISSIONS.EMAIL_OUTBOX_READ)
  async emailOutbox(@Args('limit', { type: () => Int, nullable: true, defaultValue: 50 }) limit: number) {
    return this.notifications.findOutbox(limit);
  }
}