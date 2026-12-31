export type ZernioWebhookStatus =
  | 'sent'
  | 'failed'
  | 'scheduled'
  | 'unknown'
  | 'canceled';

export function mapZernioWebhookEvent(
  type: string,
): ZernioWebhookStatus | null {
  switch (type) {
    case 'post.published':
      return 'sent';
    case 'post.failed':
      return 'failed';
    case 'post.scheduled':
      return 'scheduled';
    case 'post.partial':
      return 'unknown';
    case 'post.cancelled':
      return 'canceled';
    default:
      return null;
  }
}
