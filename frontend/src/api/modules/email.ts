import { gql } from '@apollo/client';
import { apolloClient } from '../client';
import type {
  EmailMessage,
  EmailTemplate,
  SmtpSettings,
} from '../../types/ticketing';

// ---- Email notifications (v2 #9) ----


const SMTP_FIELDS = `
  host
  port
  secure
  user
  hasPassword
  fromEmail
  fromName
`;

const EMAIL_TEMPLATE_FIELDS = `
  id
  eventKey
  name
  subject
  body
  enabled
`;

export async function apiFetchSmtpSettings(): Promise<SmtpSettings> {
  const result = await apolloClient.query<{ smtpSettings: SmtpSettings }>({
    query: gql`
      query SmtpSettings {
        smtpSettings { ${SMTP_FIELDS} }
      }
    `,
  });
  return result.data!.smtpSettings;
}

export async function apiUpdateSmtpSettings(input: {
  host?: string;
  port?: number;
  secure?: boolean;
  user?: string;
  /** Empty string clears the stored password; omit to keep the current one. */
  password?: string;
  fromEmail?: string;
  fromName?: string;
}): Promise<SmtpSettings> {
  const result = await apolloClient.mutate<{ updateSmtpSettings: SmtpSettings }>({
    mutation: gql`
      mutation UpdateSmtpSettings($host: String, $port: Int, $secure: Boolean, $user: String, $password: String, $fromEmail: String, $fromName: String) {
        updateSmtpSettings(host: $host, port: $port, secure: $secure, user: $user, password: $password, fromEmail: $fromEmail, fromName: $fromName) { ${SMTP_FIELDS} }
      }
    `,
    variables: {
      host: input.host,
      port: input.port,
      secure: input.secure,
      user: input.user,
      password: input.password,
      fromEmail: input.fromEmail,
      fromName: input.fromName,
    },
  });
  return result.data!.updateSmtpSettings;
}

export async function apiFetchEmailTemplates(): Promise<EmailTemplate[]> {
  const result = await apolloClient.query<{ emailTemplates: EmailTemplate[] }>({
    query: gql`
      query EmailTemplates {
        emailTemplates { ${EMAIL_TEMPLATE_FIELDS} }
      }
    `,
  });
  return result.data!.emailTemplates;
}

export async function apiUpdateEmailTemplate(
  id: string,
  patch: { subject?: string; body?: string; enabled?: boolean },
): Promise<EmailTemplate> {
  const result = await apolloClient.mutate<{ updateEmailTemplate: EmailTemplate }>({
    mutation: gql`
      mutation UpdateEmailTemplate($id: ID!, $subject: String, $body: String, $enabled: Boolean) {
        updateEmailTemplate(id: $id, subject: $subject, body: $body, enabled: $enabled) { ${EMAIL_TEMPLATE_FIELDS} }
      }
    `,
    variables: { id, ...patch },
  });
  return result.data!.updateEmailTemplate;
}

export async function apiFetchEmailOutbox(limit = 50): Promise<EmailMessage[]> {
  const result = await apolloClient.query<{ emailOutbox: EmailMessage[] }>({
    query: gql`
      query EmailOutbox($limit: Int) {
        emailOutbox(limit: $limit) {
          id
          eventKey
          ticketId
          to
          subject
          body
          status
          error
          createdAt
        }
      }
    `,
    variables: { limit },
  });
  return result.data!.emailOutbox;
}
