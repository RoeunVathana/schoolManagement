import { Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { PaymentService } from './payment.service';

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentService) {}

  @ApiOperation({ summary: 'Get a public registration payment by token' })
  @Get('registration/:token')
  getRegistrationPayment(@Param('token') token: string) { return this.payments.getRegistrationPayment(token); }

  @ApiOperation({ summary: 'Verify a registration payment with Bakong' })
  @Post('registration/:token/check')
  checkRegistrationPayment(@Param('token') token: string) { return this.payments.checkRegistrationPayment(token); }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.STUDENT, Role.CUSTOMER)
  @ApiOperation({ summary: 'Get the current learner course payment' })
  @Get('course/:token')
  getCoursePayment(@Param('token') token: string, @CurrentUser() user: any) { return this.payments.getCoursePayment(token, user.id); }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.STUDENT, Role.CUSTOMER)
  @ApiOperation({ summary: 'Verify a learner course payment with Bakong' })
  @Post('course/:token/check')
  checkCoursePayment(@Param('token') token: string, @CurrentUser() user: any) { return this.payments.checkCoursePayment(token, user.id); }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.STUDENT, Role.CUSTOMER)
  @Post('video-lesson/:id')
  createVideoLessonPayment(@Param('id') id: string, @CurrentUser() user: any, @Query('refresh') refresh?: string) { return this.payments.createVideoLessonPayment(id, user.id, refresh === '1' || refresh === 'true'); }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.STUDENT, Role.CUSTOMER)
  @Get('video-lesson/:token')
  getVideoLessonPayment(@Param('token') token: string, @CurrentUser() user: any) { return this.payments.getVideoLessonPayment(token, user.id); }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.STUDENT, Role.CUSTOMER)
  @Post('video-lesson/:token/check')
  checkVideoLessonPayment(@Param('token') token: string, @CurrentUser() user: any) { return this.payments.checkVideoLessonPayment(token, user.id); }
}
