import { Controller, Get, Post } from '@nestjs/common';
import { LabService } from './lab.service';

@Controller('lab')
export class LabController {
  constructor(private readonly labService: LabService) {}

  @Post('produce')
  produce() {
    return this.labService.produce();
  }

  @Get('report')
  report() {
    return this.labService.report();
  }

  @Post('reset')
  reset() {
    return this.labService.reset();
  }
}
