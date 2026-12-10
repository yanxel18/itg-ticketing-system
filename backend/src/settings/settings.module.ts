import { Module } from '@nestjs/common';
import { InAppNotificationsModule } from '../in-app-notifications/in-app-notifications.module';
import { SettingsResolver } from './settings.resolver';
import { SettingsService } from './settings.service';

@Module({
  // InAppNotificationsModule: settings changes notify the other admins (V6-3).
  imports: [InAppNotificationsModule],
  providers: [SettingsResolver, SettingsService],
})
export class SettingsModule {}
