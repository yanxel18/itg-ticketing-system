import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  NotificationsService,
  renderTemplate,
  encryptSecret,
  decryptSecret,
} from '../../src/notifications/notifications.service';
import { createPrismaMock } from '../helpers';

const sendMail = vi.fn(async () => ({ messageId: 'test-1' }));
vi.mock('nodemailer', () => ({
  createTransport: vi.fn(() => ({ sendMail })),
}));

describe('renderTemplate', () => {
  it('replaces known {{placeholders}}', () => {
    expect(renderTemplate('Hi {{name}} — {{count}} items', { name: 'Ana', count: 3 })).toBe(
      'Hi Ana — 3 items',
    );
  });

  it('handles whitespace inside braces', () => {
    expect(renderTemplate('{{ name }}', { name: 'X' })).toBe('X');
  });

  it('leaves unknown placeholders as-is', () => {
    expect(renderTemplate('{{missing}} and {{name}}', { name: 'X' })).toBe(
      '{{missing}} and X',
    );
  });
});

describe('secret encryption', () => {
  it('round-trips a secret', () => {
    const enc = encryptSecret('smtp-pass-123');
    expect(enc).not.toContain('smtp-pass-123');
    expect(decryptSecret(enc)).toBe('smtp-pass-123');
  });

  it('rejects malformed stored values', () => {
    expect(() => decryptSecret('garbage')).toThrow('Invalid encrypted secret');
  });
});

describe('NotificationsService', () => {
  const prisma = createPrismaMock();
  let service: NotificationsService;

  const configured = {
    id: 1,
    host: 'smtp.acmecorp.com',
    port: 587,
    secure: false,
    user: 'alerts',
    passwordEnc: '',
    fromEmail: 'itsm@acmecorp.com',
    fromName: 'ITSM',
    updatedAt: new Date(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    service = new NotificationsService(prisma as any);
    prisma.smtpSettings.findUnique.mockResolvedValue(configured);
    prisma.emailTemplate.findUnique.mockResolvedValue({
      id: 'tpl-1',
      eventKey: 'TICKET_CREATED',
      name: 'Created',
      subject: '[{{ticketNumber}}] {{subject}}',
      body: 'Hello {{recipientName}}',
      enabled: true,
    });
    prisma.emailMessage.create.mockResolvedValue({});
  });

  describe('getSettings', () => {
    it('returns defaults when no settings row exists', async () => {
      prisma.smtpSettings.findUnique.mockResolvedValue(null);
      const s = await service.getSettings();
      expect(s).toEqual({
        host: '',
        port: 587,
        secure: false,
        user: '',
        hasPassword: false,
        fromEmail: '',
        fromName: 'ITSM Ticketing',
      });
    });

    it('never exposes the password, only hasPassword', async () => {
      prisma.smtpSettings.findUnique.mockResolvedValue({
        ...configured,
        passwordEnc: 'iv:tag:data',
      });
      const s = await service.getSettings();
      expect(s.hasPassword).toBe(true);
      expect((s as any).password).toBeUndefined();
      expect((s as any).passwordEnc).toBeUndefined();
    });
  });

  describe('updateSettings', () => {
    it('creates the singleton row on first save', async () => {
      prisma.smtpSettings.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValue(configured);
      prisma.smtpSettings.create.mockResolvedValue({});
      await service.updateSettings({ host: 'smtp.x.com', fromEmail: 'a@b.c' });
      expect(prisma.smtpSettings.create).toHaveBeenCalledTimes(1);
    });

    it('updates the existing row and trims strings', async () => {
      prisma.smtpSettings.update.mockResolvedValue({});
      await service.updateSettings({ host: '  smtp.x.com  ', user: ' u ' });
      const data = prisma.smtpSettings.update.mock.calls[0][0].data;
      expect(data.host).toBe('smtp.x.com');
      expect(data.user).toBe('u');
    });

    it('rejects invalid ports', async () => {
      await expect(service.updateSettings({ port: 0 })).rejects.toThrow(
        'Port must be between 1 and 65535',
      );
      await expect(service.updateSettings({ port: 70000 })).rejects.toThrow();
    });

    it('refuses to store an SMTP password in production without SMTP_ENC_KEY', async () => {
      const prevEnv = process.env.NODE_ENV;
      const prevKey = process.env.SMTP_ENC_KEY;
      try {
        process.env.NODE_ENV = 'production';
        delete process.env.SMTP_ENC_KEY;
        await expect(
          service.updateSettings({ password: 'secret' }),
        ).rejects.toThrow(/SMTP_ENC_KEY/);
      } finally {
        if (prevEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = prevEnv;
        if (prevKey !== undefined) process.env.SMTP_ENC_KEY = prevKey;
      }
    });

    it('encrypts a provided password and clears it with empty string', async () => {
      prisma.smtpSettings.update.mockResolvedValue({});
      await service.updateSettings({ password: 'secret' });
      const data = prisma.smtpSettings.update.mock.calls[0][0].data;
      expect(data.passwordEnc).not.toBe('secret');
      expect(decryptSecret(data.passwordEnc)).toBe('secret');

      await service.updateSettings({ password: '' });
      const cleared = prisma.smtpSettings.update.mock.calls[1][0].data;
      expect(cleared.passwordEnc).toBe('');
    });

    it('omitting password keeps the current one', async () => {
      prisma.smtpSettings.update.mockResolvedValue({});
      await service.updateSettings({ host: 'smtp.x.com' });
      const data = prisma.smtpSettings.update.mock.calls[0][0].data;
      expect(data.passwordEnc).toBeUndefined();
    });
  });

  describe('isConfigured', () => {
    it('false when no row', async () => {
      prisma.smtpSettings.findUnique.mockResolvedValue(null);
      expect(await service.isConfigured()).toBe(false);
    });

    it('false when host or fromEmail empty', async () => {
      prisma.smtpSettings.findUnique.mockResolvedValue({
        ...configured,
        host: '',
      });
      expect(await service.isConfigured()).toBe(false);
      prisma.smtpSettings.findUnique.mockResolvedValue({
        ...configured,
        fromEmail: ' ',
      });
      expect(await service.isConfigured()).toBe(false);
    });

    it('true when host and fromEmail set', async () => {
      expect(await service.isConfigured()).toBe(true);
    });
  });

  describe('templates', () => {
    it('lists templates ordered by eventKey', async () => {
      prisma.emailTemplate.findMany.mockResolvedValue([]);
      await service.findTemplates();
      expect(prisma.emailTemplate.findMany.mock.calls[0][0].orderBy).toEqual({
        eventKey: 'asc',
      });
    });

    it('updateTemplate throws NotFound for unknown id', async () => {
      prisma.emailTemplate.findUnique.mockResolvedValue(null);
      await expect(
        service.updateTemplate('nope', { subject: 'x' }),
      ).rejects.toThrow('Template nope not found');
    });

    it('updateTemplate applies only provided fields', async () => {
      prisma.emailTemplate.findUnique.mockResolvedValue({ id: 'tpl-1' });
      prisma.emailTemplate.update.mockResolvedValue({});
      await service.updateTemplate('tpl-1', { enabled: false });
      const data = prisma.emailTemplate.update.mock.calls[0][0].data;
      expect(data).toEqual({ enabled: false });
    });
  });

  describe('findOutbox', () => {
    it('clamps the limit between 1 and 200', async () => {
      prisma.emailMessage.findMany.mockResolvedValue([]);
      await service.findOutbox(0);
      expect(prisma.emailMessage.findMany.mock.calls[0][0].take).toBe(1);
      await service.findOutbox(9999);
      expect(prisma.emailMessage.findMany.mock.calls[1][0].take).toBe(200);
    });
  });

  describe('notify', () => {
    it('skips entirely when SMTP is not configured', async () => {
      prisma.smtpSettings.findUnique.mockResolvedValue(null);
      await service.notify('TICKET_CREATED', 'a@b.c', {});
      expect(prisma.emailTemplate.findUnique).not.toHaveBeenCalled();
      expect(prisma.emailMessage.create).not.toHaveBeenCalled();
    });

    it('skips when recipient email is empty', async () => {
      await service.notify('TICKET_CREATED', '', {});
      expect(prisma.emailTemplate.findUnique).not.toHaveBeenCalled();
    });

    it('skips when template is missing or disabled', async () => {
      prisma.emailTemplate.findUnique.mockResolvedValue(null);
      await service.notify('TICKET_CREATED', 'a@b.c', {});
      prisma.emailTemplate.findUnique.mockResolvedValue({
        id: 't',
        eventKey: 'TICKET_CREATED',
        enabled: false,
      });
      await service.notify('TICKET_CREATED', 'a@b.c', {});
      expect(prisma.emailMessage.create).not.toHaveBeenCalled();
    });

    it('sends and records SENT on success', async () => {
      await service.notify(
        'TICKET_CREATED',
        'req@acmecorp.com',
        { ticketNumber: 'INC-4109', subject: 'VPN down', recipientName: 'Lena' },
        'ticket-1',
      );
      expect(prisma.emailMessage.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            eventKey: 'TICKET_CREATED',
            to: 'req@acmecorp.com',
            subject: '[INC-4109] VPN down',
            body: 'Hello Lena',
            status: 'SENT',
            ticketId: 'ticket-1',
          }),
        }),
      );
    });

    it('records FAILED when delivery throws', async () => {
      const nodemailer = await import('nodemailer');
      (nodemailer.createTransport as any).mockReturnValueOnce({
        sendMail: vi.fn(async () => {
          throw new Error('connection refused');
        }),
      });
      await service.notify('TICKET_CREATED', 'req@acmecorp.com', { ticketNumber: 'X' });
      expect(prisma.emailMessage.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: 'FAILED',
            error: 'connection refused',
          }),
        }),
      );
    });

    it('never throws even when the audit write itself fails', async () => {
      const nodemailer = await import('nodemailer');
      (nodemailer.createTransport as any).mockReturnValueOnce({
        sendMail: vi.fn(async () => {
          throw new Error('boom');
        }),
      });
      prisma.emailMessage.create.mockRejectedValue(new Error('db down'));
      await expect(
        service.notify('TICKET_CREATED', 'req@acmecorp.com', {}),
      ).resolves.toBeUndefined();
    });
  });
});