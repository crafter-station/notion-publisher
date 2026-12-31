// Official contract: https://developers.restream.io/events/event-create (checked 2026-12-31).
// Builds a local preview only. It does not create an event or start a stream.
export const RESTREAM_EVENT_SOURCE = 'https://developers.restream.io/events/event-create';
export type RestreamSource = 'encoder' | 'studio' | 'file';

export function restreamPreview(input: {
  title: string;
  description: string;
  settings: Record<string, string>;
  source?: RestreamSource;
  fileId?: string;
}) {
  const s = input.settings;
  const title = s.stream_title?.trim() || input.title.trim();
  const description = s.shared_description?.trim() || input.description;
  const start = s.stream_start?.trim() || s.event_start?.trim() || '';
  const issues: ('title_required' | 'valid_stream_start_required')[] = [];
  if (!title) issues.push('title_required');
  let scheduledFor: string | undefined;
  if (start) {
    const match = start.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/i);
    let valid = Boolean(match);
    if (match) {
      const [, y, mo, d, h, mi, sec] = match;
      const calendar = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d)));
      valid = calendar.getUTCFullYear() === Number(y) &&
        calendar.getUTCMonth() === Number(mo) - 1 &&
        calendar.getUTCDate() === Number(d) &&
        Number(h) < 24 && Number(mi) < 60 && Number(sec ?? 0) < 60 &&
        Number.isFinite(Date.parse(start));
    }
    if (valid) scheduledFor = new Date(start).toISOString();
    else issues.push('valid_stream_start_required');
  }
  return {
    endpoint: '/v2/user/events/new',
    url: 'https://api.restream.io/v2/user/events/new',
    method: 'POST' as const,
    body: {
      streamType: (input.source ?? 'encoder') as RestreamSource,
      ...(input.source === 'file' ? { fileId: input.fileId || '<Restream Video Storage file UUID>' } : {}),
      title,
      ...(description ? { description } : {}),
      ...(scheduledFor ? { scheduledFor } : {}),
    },
    issues,
  };
}
