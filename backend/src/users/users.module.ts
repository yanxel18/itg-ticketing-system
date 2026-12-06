import { Module } from '@nestjs/common';
import { UsersService, UsersResolver } from './users.service';

@Module({
  providers: [UsersService, UsersResolver],
  exports: [UsersService],
})
export class UsersModule {}