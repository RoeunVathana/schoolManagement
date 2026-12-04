import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { Role, UserStatus } from '@prisma/client';

type TelegramConfig = { botToken: string; chatId: string; enabled: boolean };
type TeacherMeetingAlert = { botToken: string; chatId: string; action: 'CHECK_IN' | 'CHECK_OUT' | 'UPDATE' | 'DELETE'; teacherName: string; courseName?: string; meetingUrl?: string | null; attendanceDate: Date | string; checkInAt?: Date | string | null; checkOutAt?: Date | string | null };
type TelegramUser = { id: number; is_bot?: boolean; first_name?: string; last_name?: string; username?: string };
type TelegramChat = { id: number | string; type?: string; title?: string };
type TelegramWebhookUpdate = {
  message?: { chat?: TelegramChat; new_chat_members?: TelegramUser[] };
  chat_member?: { chat?: TelegramChat; old_chat_member?: { status?: string }; new_chat_member?: { status?: string; user?: TelegramUser } };
};

@Injectable()
export class TelegramService {
  private readonly logger = new Logger(TelegramService.name);

  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService) {}

  async resolveConfig(): Promise<TelegramConfig> {
    const stored = await this.prisma.telegramSetting.findUnique({ where: { id: 'telegram' } });
    return {
      botToken: stored?.botToken || this.config.get<string>('TELEGRAM_BOT_TOKEN', '') || '',
      chatId: stored?.chatId || this.config.get<string>('TELEGRAM_CHAT_ID', '') || '',
      enabled: stored?.enabled ?? this.config.get<string>('TELEGRAM_ENABLED', 'true') === 'true',
    };
  }

  async publicSettings() {
    const current = await this.resolveConfig();
    return {
      configured: Boolean(current.botToken && current.chatId),
      enabled: current.enabled,
      botToken: this.maskToken(current.botToken),
      chatId: current.chatId,
      welcomeBotConfigured: Boolean(this.config.get<string>('TELEGRAM_WEBHOOK_URL') && this.config.get<string>('TELEGRAM_WEBHOOK_SECRET')),
    };
  }

  async configureWelcomeWebhook(urlOverride?: string, courseId?: string) {
    const current = await this.resolveConfig();
    if (courseId) {
      const stored = await this.prisma.telegramSetting.findUnique({ where: { id: `course:${courseId}` } });
      if (!stored?.botToken) throw new BadRequestException('Save a bot token for this course first.');
      current.botToken = stored.botToken;
    }
    const webhookUrl = String(urlOverride || this.config.get<string>('TELEGRAM_WEBHOOK_URL', '') || '').trim();
    const secret = String(this.config.get<string>('TELEGRAM_WEBHOOK_SECRET', '') || '').trim();
    if (!current.botToken) throw new BadRequestException('Please save the Telegram bot token first.');
    if (!webhookUrl) throw new BadRequestException('Set TELEGRAM_WEBHOOK_URL to the public backend webhook URL first.');
    if (!secret) throw new BadRequestException('Set TELEGRAM_WEBHOOK_SECRET before enabling the welcome bot.');
    let parsed: URL;
    try { parsed = new URL(webhookUrl); } catch { throw new BadRequestException('TELEGRAM_WEBHOOK_URL must be a valid URL.'); }
    if (parsed.protocol !== 'https:') throw new BadRequestException('TELEGRAM_WEBHOOK_URL must use HTTPS.');
    if (!/^[A-Za-z0-9_-]{1,256}$/.test(secret)) throw new BadRequestException('TELEGRAM_WEBHOOK_SECRET may only contain letters, numbers, underscores, and hyphens.');

    const response = await fetch(`https://api.telegram.org/bot${current.botToken}/setWebhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: parsed.toString(), secret_token: secret, allowed_updates: ['message', 'chat_member'] }),
    });
    const result: any = await response.json().catch(() => null);
    if (!response.ok || !result?.ok) throw new BadRequestException(result?.description || 'Telegram could not configure the welcome bot webhook.');
    return { configured: true, url: parsed.toString(), welcomeBotConfigured: true };
  }

  async saveSettings(input: { botToken?: string; chatId?: string; enabled?: boolean }) {
    const current = await this.resolveConfig();
    const botToken = String(input.botToken || '').trim() || current.botToken;
    const chatId = String(input.chatId || '').trim() || current.chatId;
    if (!botToken || !chatId) throw new BadRequestException('Please provide both the Telegram bot token and chat ID.');
    await this.prisma.telegramSetting.upsert({ where: { id: 'telegram' }, update: { botToken, chatId, enabled: input.enabled !== false }, create: { id: 'telegram', botToken, chatId, enabled: input.enabled !== false } });
    return this.publicSettings();
  }

  async teacherSettings(teacherId: string) {
    const setting = await this.prisma.teacherTelegramSetting.findUnique({ where: { teacherId } });
    return { configured: Boolean(setting?.botToken && setting?.chatId), enabled: setting?.enabled ?? true, botToken: setting ? this.maskToken(setting.botToken) : '', chatId: setting?.chatId || '' };
  }

  async saveTeacherSettings(teacherId: string, input: { botToken?: string; chatId?: string; enabled?: boolean }) {
    const current = await this.prisma.teacherTelegramSetting.findUnique({ where: { teacherId } });
    const botToken = String(input.botToken || '').trim() || current?.botToken || '';
    const chatId = String(input.chatId || '').trim() || current?.chatId || '';
    if (!botToken || !chatId) throw new BadRequestException('Please provide the Telegram bot token and group chat ID.');
    await this.prisma.teacherTelegramSetting.upsert({ where: { teacherId }, update: { botToken, chatId, enabled: input.enabled !== false }, create: { teacherId, botToken, chatId, enabled: input.enabled !== false } });
    return this.teacherSettings(teacherId);
  }

  async testTeacherSettings(teacherId: string) {
    const setting = await this.prisma.teacherTelegramSetting.findUnique({ where: { teacherId } });
    if (!setting?.enabled || !setting.botToken || !setting.chatId) throw new BadRequestException('Please save the teacher Telegram settings first.');
    const sent = await this.sendMessageWithConfig(setting.botToken, setting.chatId, '<b>CampusFlow teacher Telegram connected</b>\n<i>Google Meet check-in alerts are ready.</i>');
    if (!sent) throw new BadRequestException('Telegram test failed. Check the bot token, group chat ID and bot permissions.');
    return { sent: true };
  }

  async sendGroupInvite(actorId: string, actorRole: Role, input: { courseId?: string; inviteLink?: string; audience?: 'ALL' | 'TEACHERS' | 'STUDENTS'; message?: string }) {
    const courseId = String(input.courseId || '').trim();
    if (!courseId) throw new BadRequestException('Please select a course for this Telegram group invite.');
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        courseName: true,
        teacherId: true,
        telegramGroupLink: true,
        teacher: { select: { userId: true } },
        enrollments: { where: { status: 'ACTIVE' }, select: { student: { select: { userId: true } } } },
      },
    });
    if (!course) throw new BadRequestException('The selected course was not found.');
    if (actorRole === Role.TEACHER) {
      const teacher = await this.prisma.teacher.findUnique({ where: { userId: actorId }, select: { id: true } });
      if (!teacher || teacher.id !== course.teacherId) throw new BadRequestException('Teachers can only send invites for their own courses.');
    }

    const rawLink = String(input.inviteLink || course.telegramGroupLink || '').trim();
    let inviteLink: URL;
    try { inviteLink = new URL(rawLink); } catch { throw new BadRequestException('Please enter a valid Telegram invite link.'); }
    if (inviteLink.protocol !== 'https:' || !['t.me', 'www.t.me', 'telegram.me', 'www.telegram.me'].includes(inviteLink.hostname)) throw new BadRequestException('Invite link must be an https://t.me/... or https://telegram.me/... link.');
    const normalizedLink = inviteLink.toString();
    if (normalizedLink !== course.telegramGroupLink) await this.prisma.course.update({ where: { id: course.id }, data: { telegramGroupLink: normalizedLink } });

    const audience = input.audience || 'ALL';
    const teacherIds = audience === 'STUDENTS' ? [] : [course.teacher.userId];
    const studentIds = audience === 'TEACHERS' ? [] : course.enrollments.map((enrollment) => enrollment.student.userId);
    const recipientIds = [...new Set([...teacherIds, ...studentIds].filter((id) => id !== actorId))];
    const recipients = await this.prisma.user.findMany({ where: { id: { in: recipientIds }, status: UserStatus.ACTIVE }, select: { id: true } });
    const message = `${String(input.message || `Please join the Telegram group for ${course.courseName}.`).trim().slice(0, 500)}\n\nCourse: ${course.courseName}\nJoin Telegram group: ${normalizedLink}`;
    let announcementId: string | undefined;
    if (audience === 'ALL') {
      const announcement = await this.prisma.announcement.create({
        data: {
          courseId: course.id,
          createdBy: actorId,
          title: `Telegram group invitation - ${course.courseName}`,
          content: message,
        },
        select: { id: true },
      });
      announcementId = announcement.id;
    }
    if (!recipients.length) return { sent: 0, audience, course: { id: course.id, courseName: course.courseName }, inviteLink: normalizedLink, announcementId };
    const result = await this.prisma.notification.createMany({ data: recipients.map((recipient) => ({ userId: recipient.id, senderId: actorId, title: 'Telegram group invitation', message })) });
    return { sent: result.count, audience, course: { id: course.id, courseName: course.courseName }, inviteLink: normalizedLink, announcementId };
  }

  async handleWebhook(update: TelegramWebhookUpdate) {
    const events: Array<{ chat: TelegramChat; user: TelegramUser }> = [];
    const message = update?.message;
    if (message?.chat && Array.isArray(message.new_chat_members)) {
      for (const user of message.new_chat_members) events.push({ chat: message.chat, user });
    }

    const memberUpdate = update?.chat_member;
    const oldStatus = memberUpdate?.old_chat_member?.status;
    const newStatus = memberUpdate?.new_chat_member?.status;
    const joined = ['left', 'kicked'].includes(String(oldStatus)) && ['member', 'administrator', 'restricted'].includes(String(newStatus));
    if (joined && memberUpdate?.chat && memberUpdate.new_chat_member?.user) {
      events.push({ chat: memberUpdate.chat, user: memberUpdate.new_chat_member.user });
    }

    const uniqueEvents = [...new Map(events.filter((event) => !event.user.is_bot).map((event) => [`${event.chat.id}:${event.user.id}`, event])).values()];
    const welcomed = await Promise.all(uniqueEvents.map(({ chat, user }) => this.welcomeNewMember(chat, user)));
    return { received: true, welcomed: welcomed.filter(Boolean).length };
  }

  private async welcomeNewMember(chat: TelegramChat, user: TelegramUser) {
    const current = await this.resolveConfig();
    if (!current.enabled) return false;
    const chatId = String(chat.id);
    const course = await this.prisma.course.findFirst({ where: { telegramChatId: chatId }, select: { id: true, courseName: true } });
    const courseBot = course ? await this.prisma.telegramSetting.findUnique({ where: { id: `course:${course.id}` } }) : null;
    const botToken = courseBot?.botToken || current.botToken;
    if (!botToken) return false;
    if (!course && current.chatId && String(current.chatId).trim() !== chatId) return false;
    const displayName = [user.first_name, user.last_name].filter(Boolean).join(' ').trim() || user.username || 'student';
    const safeName = this.escapeHtml(displayName);
    const name = `<a href="tg://user?id=${user.id}">${safeName}</a>`;
    const courseLine = course ? `You joined <b>${this.escapeHtml(course.courseName)}</b>.` : 'You joined a CampusFlow course group.';
    const message = [
      '<b>🎉 Welcome to CampusFlow!</b>',
      `Hello ${name} 👋`,
      courseLine,
      'We are happy to have you here. Please check the pinned messages for lessons, announcements, and class updates.',
      '<i>សូមស្វាគមន៍មកកាន់ក្រុមសិក្សា CampusFlow!</i>',
    ].join('\n');
    return this.sendMessageWithConfig(botToken, chatId, message);
  }

  async sendTeacherMeetingAlert(input: TeacherMeetingAlert) {
    const formatDateTime = (value?: Date | string | null) => value ? new Date(value).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Phnom_Penh' }) : 'Not recorded';
    const started = input.action === 'CHECK_IN';
    const updated = input.action === 'UPDATE';
    const deleted = input.action === 'DELETE';
    const message = [
      `<b>CampusFlow ${started ? 'class started' : deleted ? 'Google Meet deleted' : updated ? 'Google Meet updated' : 'class ended'}</b>`,
      `<b>Teacher:</b> ${this.escapeHtml(input.teacherName)}`,
      input.courseName ? `<b>Course:</b> ${this.escapeHtml(input.courseName)}` : null,
      `<b>Date:</b> ${this.escapeHtml(String(input.attendanceDate).slice(0, 10))}`,
      `<b>Check-in:</b> ${this.escapeHtml(formatDateTime(input.checkInAt))}`,
      `<b>Check-out:</b> ${this.escapeHtml(formatDateTime(input.checkOutAt))}`,
      !deleted && input.meetingUrl ? `<b>Google Meet:</b> ${this.escapeHtml(input.meetingUrl)}` : null,
      started ? '<i>Students can join using the Meet link above.</i>' : updated ? '<i>The updated link is ready for the class.</i>' : deleted ? '<i>The Google Meet link was removed from CampusFlow.</i>' : '<i>This class meeting is now inactive in CampusFlow.</i>',
    ].filter(Boolean).join('\n');
    return this.sendMessageWithConfig(input.botToken, input.chatId, message);
  }

  async sendTestMessage() {
    try {
      const current = await this.resolveConfig();
      if (!current.enabled) throw new BadRequestException('Telegram reports are disabled. Enable them before sending a test message.');
      if (!current.botToken || !current.chatId) throw new BadRequestException('Telegram is not configured. Provide both the bot token and chat ID.');

      const response = await fetch(`https://api.telegram.org/bot${current.botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: current.chatId, text: '✅ CampusFlow notifications connected\nYour Telegram reports are ready.', disable_web_page_preview: true }),
        signal: AbortSignal.timeout(10_000),
      });
      const result: any = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        throw new BadRequestException(result?.description || `Telegram returned HTTP ${response.status}. Check the bot token, chat ID and bot permissions.`);
      }
      return { sent: true };
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      this.logger.error(`Telegram test message failed: ${error instanceof Error ? error.message : 'unknown error'}`);
      throw new BadRequestException('Telegram test failed. Check the bot token, chat ID and bot permissions, then try again.');
    }
  }

  async sendSecurityAlert(input: { ip: string; reason: string; method: string; path: string; requestId?: string; userAgent?: string; blockedUntil: Date }) {
    const blockedUntil = input.blockedUntil.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Phnom_Penh' });
    const message = [
      '<b>🚨 CAMPUSFLOW SECURITY ALERT</b>',
      '<i>Suspicious traffic was blocked automatically.</i>',
      '',
      `<b>IP:</b> <code>${this.escapeHtml(input.ip)}</code>`,
      `<b>Reason:</b> ${this.escapeHtml(input.reason)}`,
      `<b>Request:</b> <code>${this.escapeHtml(input.method)} ${this.escapeHtml(input.path)}</code>`,
      `<b>Blocked until:</b> ${this.escapeHtml(blockedUntil)}`,
      input.requestId ? `<b>Request ID:</b> <code>${this.escapeHtml(input.requestId)}</code>` : null,
      input.userAgent ? `<b>User agent:</b> ${this.escapeHtml(input.userAgent)}` : null,
    ].filter(Boolean).join('\n');
    return this.sendMessage(message);
  }

  async sendAuthEventAlert(input: { event: 'registration' | 'login'; fullName: string; email: string; role: string; ip: string; userAgent: string; method: string; occurredAt: Date }) {
    const label = input.event === 'registration' ? 'NEW REGISTRATION' : 'SUCCESSFUL LOGIN';
    const occurredAt = input.occurredAt.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Phnom_Penh' });
    const message = [
      `<b>🔔 CAMPUSFLOW ${label}</b>`,
      '',
      `<b>Name:</b> ${this.escapeHtml(input.fullName)}`,
      `<b>Email:</b> ${this.escapeHtml(input.email)}`,
      `<b>Role:</b> ${this.escapeHtml(input.role)}`,
      `<b>Method:</b> ${this.escapeHtml(input.method)}`,
      `<b>IP:</b> <code>${this.escapeHtml(input.ip)}</code>`,
      `<b>Time:</b> ${this.escapeHtml(occurredAt)}`,
      `<b>Device:</b> ${this.escapeHtml(input.userAgent.slice(0, 240))}`,
    ].join('\n');
    return this.sendMessage(message);
  }

  async sendDocument(input: { buffer: Buffer; fileName: string; mimeType?: string; caption?: string }) {
    const current = await this.resolveConfig();
    if (!current.enabled || !current.botToken || !current.chatId) {
      return { sent: false, reason: 'Telegram is not configured or is disabled.' };
    }

    const form = new FormData();
    form.append('chat_id', current.chatId);
    if (input.caption) form.append('caption', input.caption.slice(0, 1024));
    form.append('document', new Blob([new Uint8Array(input.buffer)], { type: input.mimeType || 'application/octet-stream' }), input.fileName);

    const controller = new AbortController();
    const timeoutMs = Math.max(30_000, Number(this.config.get('TELEGRAM_UPLOAD_TIMEOUT_MS') || 600_000));
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(`https://api.telegram.org/bot${current.botToken}/sendDocument`, {
        method: 'POST',
        body: form,
        signal: controller.signal,
      });
      const result: any = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) throw new Error(result?.description || `Telegram returned HTTP ${response.status}`);
      return {
        sent: true,
        messageId: result.result?.message_id as number | undefined,
        fileId: result.result?.document?.file_id as string | undefined,
      };
    } catch (error) {
      this.logger.warn(`Telegram document upload failed: ${error instanceof Error ? error.message : 'unknown error'}`);
      return { sent: false, reason: error instanceof Error ? error.message : 'Telegram document upload failed.' };
    } finally {
      clearTimeout(timeout);
    }
  }

  async sendMediaRetentionReport(input: { reason: string; archived: number; skipped: number; failed: number; bytesFreed: number }) {
    const bytes = input.bytesFreed >= 1024 ** 3
      ? `${(input.bytesFreed / 1024 ** 3).toFixed(2)} GB`
      : `${(input.bytesFreed / 1024 ** 2).toFixed(2)} MB`;
    return this.sendMessage([
      '<b>CampusFlow media archive completed</b>',
      `<b>Reason:</b> ${this.escapeHtml(input.reason)}`,
      `<b>Archived:</b> ${input.archived}`,
      `<b>Skipped:</b> ${input.skipped}`,
      `<b>Failed:</b> ${input.failed}`,
      `<b>Storage freed:</b> ${this.escapeHtml(bytes)}`,
    ].join('\n'));
  }

  async sendPaymentReport(input: { type: string; invoiceNumber: string; amount: string | number; currency: string; paymentPlan?: string; billingPeriod?: string | null; paidAt?: Date | string | null; courseName?: string; customerName?: string; customerEmail?: string; transactionHash?: string | null }) {
    const paidAt = input.paidAt ? new Date(input.paidAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Phnom_Penh' }) : 'Not available';
    const message = [
      '<b>💳 CAMPUSFLOW PAYMENT REPORT</b>',
      '<i>━━━━━━━━━━━━━━━━━━━━</i>',
      '',
      '<b>✅ Status</b>  <code>PAID</code>',
      `<b>📌 Type</b>  ${this.escapeHtml(input.type)}`,
      `<b>🧾 Invoice</b>  <code>${this.escapeHtml(input.invoiceNumber)}</code>`,
      '',
      '<b>ORDER DETAILS</b>',
      input.courseName ? `📚 <b>Course</b>  ${this.escapeHtml(input.courseName)}` : null,
      `💰 <b>Amount</b>  ${this.escapeHtml(input.amount)} ${this.escapeHtml(input.currency)}`,
      input.paymentPlan ? `🔁 <b>Plan</b>  ${this.escapeHtml(input.paymentPlan)}${input.billingPeriod ? ` <i>(${this.escapeHtml(input.billingPeriod)})</i>` : ''}` : null,
      '',
      '<b>CUSTOMER</b>',
      input.customerName ? `👤 <b>Name</b>  ${this.escapeHtml(input.customerName)}` : null,
      input.customerEmail ? `✉️ <b>Email</b>  ${this.escapeHtml(input.customerEmail)}` : null,
      `🕒 <b>Paid at</b>  ${this.escapeHtml(paidAt)}`,
      input.transactionHash ? `🔐 <b>Transaction</b>\n<code>${this.escapeHtml(input.transactionHash)}</code>` : null,
    ].filter(Boolean).join('\n');
    return this.sendMessage(message);
  }

  async sendTeacherAttendanceReport(input: { action: 'CHECK_IN' | 'CHECK_OUT'; teacherName: string; teacherCode?: string; attendanceDate: Date | string; checkInAt?: Date | string | null; checkOutAt?: Date | string | null; performedBy?: string; performedByRole?: string }) {
    const formatDateTime = (value?: Date | string | null) => value ? new Date(value).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Phnom_Penh' }) : 'Not recorded';
    const formatDate = (value?: Date | string | null) => value ? new Date(value).toLocaleDateString('en-US', { dateStyle: 'medium', timeZone: 'Asia/Phnom_Penh' }) : 'Not available';
    const checkedIn = input.action === 'CHECK_IN';
    const actionLabel = checkedIn ? 'CHECKED IN' : 'CHECKED OUT';
    const statusIcon = checkedIn ? '🟢' : '🔵';
    const message = [
      '<b>🧑‍🏫 CAMPUSFLOW TEACHER ATTENDANCE</b>',
      '<i>━━━━━━━━━━━━━━━━━━━━</i>',
      '',
      `<b>${statusIcon} Status</b>  <code>${actionLabel}</code>`,
      `<b>👤 Teacher</b>  ${this.escapeHtml(input.teacherName)}${input.teacherCode ? `\n<code>${this.escapeHtml(input.teacherCode)}</code>` : ''}`,
      `<b>📅 Attendance date</b>  ${this.escapeHtml(formatDate(input.attendanceDate))}`,
      `⏱️ <b>Check in</b>  ${this.escapeHtml(formatDateTime(input.checkInAt))}`,
      `⏱️ <b>Check out</b>  ${this.escapeHtml(formatDateTime(input.checkOutAt))}`,
      input.performedBy ? `📝 <b>Recorded by</b>  ${this.escapeHtml(input.performedBy)}${input.performedByRole ? ` <i>(${this.escapeHtml(input.performedByRole)})</i>` : ''}` : null,
    ].filter(Boolean).join('\n');
    return this.sendMessage(message);
  }

  private async sendMessage(text: string) {
    const current = await this.resolveConfig();
    if (!current.enabled || !current.botToken || !current.chatId) {
      this.logger.warn('Telegram notification skipped because it is not configured or disabled.');
      return false;
    }
    return this.sendMessageWithConfig(current.botToken, current.chatId, text);
  }

  private async sendMessageWithConfig(botToken: string, chatId: string, text: string) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true }),
        signal: controller.signal,
      });
      const result: any = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) throw new Error(result?.description || `Telegram returned HTTP ${response.status}`);
      return true;
    } catch (error) {
      this.logger.warn(`Telegram notification failed: ${error instanceof Error ? error.message : 'unknown error'}`);
      return false;
    } finally {
      clearTimeout(timeout);
    }
  }

  private escapeHtml(value: string | number) {
    return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] || character);
  }

  private maskToken(token: string) {
    if (!token) return '';
    if (token.length <= 10) return '••••••••';
    return `${token.slice(0, 5)}•••••••${token.slice(-4)}`;
  }
}
