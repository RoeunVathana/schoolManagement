import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { PaymentService } from '../payments/payment.service';
import { BusinessService } from './business.service';

@ApiTags('business')
@Controller('business')
export class BusinessPublicController {
  constructor(private readonly business: BusinessService) {}
  @Get('plans') plans() { return this.business.listPlans(); }
}

@ApiTags('business')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('business')
export class BusinessController {
  constructor(private readonly business: BusinessService, private readonly payments: PaymentService) {}

  @Roles(Role.STUDENT, Role.CUSTOMER)
  @Get('cart') cart(@CurrentUser() user: any) { return this.business.getCart(user.id); }

  @Roles(Role.STUDENT, Role.CUSTOMER)
  @Post('cart/items') addCartItem(@CurrentUser() user: any, @Body() body: any) { return this.business.addCartItem(user.id, body); }

  @Roles(Role.STUDENT, Role.CUSTOMER)
  @Delete('cart/items/:id') removeCartItem(@CurrentUser() user: any, @Param('id') id: string) { return this.business.removeCartItem(user.id, id); }

  @Roles(Role.STUDENT, Role.CUSTOMER)
  @Post('cart/checkout') checkout(@CurrentUser() user: any, @Body() body: any) { return this.payments.createBusinessOrder(user.id, body?.couponCode, body?.referralCode); }

  @Roles(Role.STUDENT, Role.CUSTOMER)
  @Get('orders') orders(@CurrentUser() user: any) { return this.business.myOrders(user.id); }

  @Roles(Role.STUDENT, Role.CUSTOMER)
  @Get('orders/:token') order(@CurrentUser() user: any, @Param('token') token: string) { return this.payments.getBusinessOrder(token, user.id); }

  @Roles(Role.STUDENT, Role.CUSTOMER)
  @Post('orders/:token/check') checkOrder(@CurrentUser() user: any, @Param('token') token: string) { return this.payments.checkBusinessOrder(token, user.id); }

  @Roles(Role.STUDENT, Role.CUSTOMER)
  @Post('waitlist/:courseId') joinWaitlist(@CurrentUser() user: any, @Param('courseId') courseId: string) { return this.business.waitlist(user.id, courseId); }

  @Roles(Role.STUDENT, Role.CUSTOMER)
  @Get('waitlist') myWaitlist(@CurrentUser() user: any) { return this.business.myWaitlist(user.id); }

  @Roles(Role.STUDENT, Role.CUSTOMER)
  @Get('subscriptions') subscriptions(@CurrentUser() user: any) { return this.business.mySubscriptions(user.id); }

  @Roles(Role.STUDENT, Role.CUSTOMER)
  @Get('referrals') referrals(@CurrentUser() user: any) { return this.business.referralSummary(user.id); }

  @Roles(Role.STUDENT, Role.CUSTOMER)
  @Post('refunds') refund(@CurrentUser() user: any, @Body() body: any) { return this.business.requestRefund(user.id, body); }

  @Roles(Role.TEACHER)
  @Get('teacher/earnings') teacherEarnings(@CurrentUser() user: any) { return this.business.teacherEarnings(user.id); }

  @Roles(Role.ADMIN)
  @Get('admin/overview') overview() { return this.business.adminOverview(); }

  @Roles(Role.ADMIN)
  @Post('admin/plans') createPlan(@Body() body: any) { return this.business.savePlan(body); }

  @Roles(Role.ADMIN)
  @Patch('admin/plans/:id') updatePlan(@Param('id') id: string, @Body() body: any) { return this.business.savePlan(body, id); }

  @Roles(Role.ADMIN)
  @Delete('admin/plans/:id') deactivatePlan(@Param('id') id: string) { return this.business.deactivate('plan', id); }

  @Roles(Role.ADMIN)
  @Post('admin/coupons') createCoupon(@Body() body: any) { return this.business.saveCoupon(body); }

  @Roles(Role.ADMIN)
  @Patch('admin/coupons/:id') updateCoupon(@Param('id') id: string, @Body() body: any) { return this.business.saveCoupon(body, id); }

  @Roles(Role.ADMIN)
  @Delete('admin/coupons/:id') deactivateCoupon(@Param('id') id: string) { return this.business.deactivate('coupon', id); }

  @Roles(Role.ADMIN)
  @Post('admin/expenses') createExpense(@Body() body: any) { return this.business.saveExpense(body); }

  @Roles(Role.ADMIN)
  @Patch('admin/expenses/:id') updateExpense(@Param('id') id: string, @Body() body: any) { return this.business.saveExpense(body, id); }

  @Roles(Role.ADMIN)
  @Delete('admin/expenses/:id') deleteExpense(@Param('id') id: string) { return this.business.deleteExpense(id); }

  @Roles(Role.ADMIN)
  @Patch('admin/commissions/:id') commission(@Param('id') id: string, @Body() body: any) { return this.business.updateRecordStatus('commission', id, body?.status); }

  @Roles(Role.ADMIN)
  @Patch('admin/referrals/:id') referral(@Param('id') id: string, @Body() body: any) { return this.business.updateRecordStatus('referral', id, body?.status); }

  @Roles(Role.ADMIN)
  @Patch('admin/refunds/:id') refundStatus(@Param('id') id: string, @Body() body: any) { return this.business.updateRecordStatus('refund', id, body?.status, body?.adminNote); }

  @Roles(Role.ADMIN)
  @Patch('admin/waitlist/:id') waitlistStatus(@Param('id') id: string, @Body() body: any) { return this.business.updateRecordStatus('waitlist', id, body?.status); }
}
