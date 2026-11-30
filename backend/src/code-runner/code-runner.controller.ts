import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { RunCodeDto } from './dto/run-code.dto';
import { CodeRunnerService } from './code-runner.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';

@Controller('code')
export class CodeRunnerController {
  constructor(private readonly runner: CodeRunnerService) {}

  @Get('status')
  status() {
    // Deliberately exposes only whether a runner is available and its host.
    // Credentials and the complete runner URL remain server-side.
    return this.runner.configuration();
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.TEACHER, Role.STUDENT, Role.CUSTOMER)
  @Post('run')
  run(@Body() body: RunCodeDto) {
    return this.runner.execute(body.language, body.code, body.stdin || '');
  }
}
