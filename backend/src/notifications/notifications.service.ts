import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Renders {{placeholder}} templates. Unknown placeholders are left as-is
 * so template typos are visible instead of silently blanking text.
 */
export function renderTemplate(
  template: string,
  vars: Record<string, string | number | undefined>,
): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) => {
    const value = vars[key];
    return value === undefined ? match : String(value);
  });
}

/**
 * SMTP passwords must be sent to the mail server in (roughly) plaintext,
 * so unlike user passwords they are encrypted (AES-256-GCM) rather than
 * one-way hashed. Key comes from SMTP_ENC_KEY (32-byte hex) or falls back
 * to a fixed dev key — set SMTP_ENC_KEY in any real deployment.
 */
const DEV_KEY = crypto
  .createHash('sha256')
  .update('itsm-smtp-dev-key-change-me')
  .digest();

function encryptionKey(): Buffer {
  const env = process.env.SMTP_ENC_KEY;
  if (env && /^[0-9a-fA-F]{64}$/.test(env)) return Buffer.from(env, 'hex');
  return DEV_KEY;
}

export function encryptSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

export function decryptSecret(stored: string): string {
  const [ivHex, tagHex, dataHex] = stored.split(':');
  if (!ivHex || !tagHex || !dataHex) throw new Error('Invalid encrypted secret');
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    encryptionKey(),
    Buffer.from(ivHex, 'hex'),
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]).toString('utf8');
}

export const DEFAULT_TEMPLATES = [
  {
    eventKey: 'TICKET_CREATED',
    name: 'Ticket created confirmation',
    subject: '[{{ticketNumber}}] Incident received: {{subject}}',
    body: [
      'Hello {{recipientName}},',
      '',
      'Your incident has been received and logged.',
      '',
      'Ticket: {{ticketNumber}}',
      'Subject: {{subject}}',
      'Priority: {{priority}}',
      'Status: {{status}}',
      'Category: {{category}}',
      '',
      'You will be notified as this ticket progresses.',
      '',
      'AcmeCorp IT Service Desk',
    ].join('\n'),
  },
  {
    eventKey: 'TICKET_ASSIGNED',
    name: 'Ticket assigned to you',
    subject: '[{{ticketNumber}}] Assigned to you: {{subject}}',
    body: [
      'Hello {{recipientName}},',
      '',
      'A ticket has been assigned to you.',
      '',
      'Ticket: {{ticketNumber}}',
      'Subject: {{subject}}',
      'Priority: {{priority}}',
      'Status: {{status}}',
      'Reported by: {{requesterName}}',
      '',
      'Please review it in the ITSM ticketing system.',
      '',
      'AcmeCorp IT Service Desk',
    ].join('\n'),
  },
  {
    eventKey: 'TICKET_STATUS_CHANGED',
    name: 'Ticket status update',
    subject: '[{{ticketNumber}}] Status updated: {{subject}}',
    body: [
      'Hello {{recipientName}},',
      '',
      'Your incident status has changed.',
      '',
      'Ticket: {{ticketNumber}}',
      'Subject: {{subject}}',
      'Status: {{oldStatus}} → {{status}}',
      '',
      'View the latest details in the ITSM ticketing system.',
      '',
      'AcmeCorp IT Service Desk',
    ].join('\n'),
  },
];

/** Statuses that trigger a requester notification when set (up to RESOLVED). */
export const NOTIFY_STATUSES = [
  'IN_PROGRESS',
  'PENDING_CUSTOMER',
  'ESCALATED',
  'RESOLVED',
];

@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    // Loud warning: without SMTP_ENC_KEY the stored SMTP password is
    // encrypted with a key derivable from the public source.
    if (!process.env.SMTP_ENC_KEY) {
      this.logger.warn(
        'SMTP_ENC_KEY is not set — SMTP passwords would be encrypted with the built-in development key. Set SMTP_ENC_KEY (64-char hex) in production.',
      );
    }
  }

  // ---- SMTP settings ----

  async getSettings() {
    const s = await this.prisma.smtpSettings.findUnique({ where: { id: 1 } });
    // Never expose the password — only whether one is configured.
    return {
      host: s?.host ?? '',
      port: s?.port ?? 587,
      secure: s?.secure ?? false,
      user: s?.user ?? '',
      hasPassword: (s?.passwordEnc ?? '').length > 0,
      fromEmail: s?.fromEmail ?? '',
      fromName: s?.fromName ?? 'ITSM Ticketing',
    };
  }

  async updateSettings(input: {
    host?: string;
    port?: number;
    secure?: boolean;
    user?: string;
    password?: string;
    fromEmail?: string;
    fromName?: string;
  }) {
    const data: Record<string, unknown> = {};
    if (input.host !== undefined) data.host = input.host.trim();
    if (input.port !== undefined) {
      if (!Number.isInteger(input.port) || input.port < 1 || input.port > 65535) {
        throw new BadRequestException('Port must be between 1 and 65535');
      }
      data.port = input.port;
    }
    if (input.secure !== undefined) data.secure = input.secure;
    if (input.user !== undefined) data.user = input.user.trim();
    if (input.password !== undefined) {
      if (
        input.password &&
        process.env.NODE_ENV === 'production' &&
        !process.env.SMTP_ENC_KEY
      ) {
        throw new BadRequestException(
          'SMTP_ENC_KEY must be set before storing an SMTP password in production',
        );
      }
      // Empty string clears the password; omitting keeps the current one.
      data.passwordEnc = input.password ? encryptSecret(input.password) : '';
    }
    if (input.fromEmail !== undefined) data.fromEmail = input.fromEmail.trim();
    if (input.fromName !== undefined) data.fromName = input.fromName.trim();

    const existing = await this.prisma.smtpSettings.findUnique({ where: { id: 1 } });
    if (existing) {
      await this.prisma.smtpSettings.update({ where: { id: 1 }, data });
    } else {
      await this.prisma.smtpSettings.create({ data });
    }
    return this.getSettings();
  }

  /** True when SMTP is configured well enough to send mail. */
  async isConfigured(): Promise<boolean> {
    const s = await this.prisma.smtpSettings.findUnique({ where: { id: 1 } });
    return Boolean(s && s.host.trim() && s.fromEmail.trim());
  }

  private async buildTransporter(): Promise<Transporter | null> {
    const s = await this.prisma.smtpSettings.findUnique({ where: { id: 1 } });
    if (!s || !s.host.trim() || !s.fromEmail.trim()) return null;
    return nodemailer.createTransport({
      host: s.host,
      port: s.port,
      secure: s.secure,
      auth: s.passwordEnc ? { user: s.user, pass: decryptSecret(s.passwordEnc) } : undefined,
    });
  }

  // ---- Templates ----

  async findTemplates() {
    return this.prisma.emailTemplate.findMany({ orderBy: { eventKey: 'asc' } });
  }

  async updateTemplate(
    id: string,
    input: { subject?: string; body?: string; enabled?: boolean },
  ) {
    const template = await this.prisma.emailTemplate.findUnique({ where: { id } });
    if (!template) throw new NotFoundException(`Template ${id} not found`);
    return this.prisma.emailTemplate.update({
      where: { id },
      data: {
        ...(input.subject !== undefined ? { subject: input.subject } : {}),
        ...(input.body !== undefined ? { body: input.body } : {}),
        ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
      },
    });
  }

  // ---- Outbox ----

  async findOutbox(limit = 50) {
    return this.prisma.emailMessage.findMany({
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 200),
    });
  }

  // ---- Event dispatch ----

  /**
   * Fire a notification for a workflow event. Skips entirely when SMTP is
   * not configured (v2 #9 user decision) or the template is missing/disabled.
   * Never throws: notification failures must not break ticket operations.
   */
  async notify(
    eventKey: string,
    to: string,
    vars: Record<string, string | number | undefined>,
    ticketId?: string,
  ): Promise<void> {
    try {
      if (!to) return;
      if (!(await this.isConfigured())) return;

      const template = await this.prisma.emailTemplate.findUnique({
        where: { eventKey },
      });
      if (!template || !template.enabled) return;

      const subject = renderTemplate(template.subject, vars);
      const body = renderTemplate(template.body, vars);

      try {
        const transporter = await this.buildTransporter();
        const settings = await this.prisma.smtpSettings.findUnique({
          where: { id: 1 },
        });
        if (!transporter || !settings) throw new Error('SMTP not configured');
        await transporter.sendMail({
          from: `"${settings.fromName}" <${settings.fromEmail}>`,
          to,
          subject,
          text: body,
        });
        await this.prisma.emailMessage.create({
          data: { eventKey, ticketId, to, subject, body, status: 'SENT' },
        });
      } catch (err) {
        this.logger.warn(
          `Email send failed for ${eventKey}: ${(err as Error).message}`,
        );
        await this.prisma.emailMessage.create({
          data: {
            eventKey,
            ticketId,
            to,
            subject,
            body,
            status: 'FAILED',
            error: (err as Error).message,
          },
        });
      }
    } catch (err) {
      // Even the failure audit failed; never break the calling operation.
      this.logger.error(`Notification dispatch error: ${(err as Error).message}`);
    }
  }
}