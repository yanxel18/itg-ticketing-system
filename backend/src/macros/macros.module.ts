import { Module } from '@nestjs/common';
import { MacrosService } from './macros.service';
import { MacrosResolver } from './macros.resolver';

@Module({
  providers: [MacrosService, MacrosResolver],
  exports: [MacrosService],
})
export class MacrosModule {}