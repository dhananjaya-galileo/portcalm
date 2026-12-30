export interface EmailAttachment {
  filename: string;
  content?: Buffer | string;
  contentType?: string;
  path?: string;
  href?: string;
  cid?: string;
}

export interface SendMailOptions {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  cc?: string | string[];
  bcc?: string | string[];
  attachments?: EmailAttachment[];
}
