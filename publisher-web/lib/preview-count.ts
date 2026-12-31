import { matrixFor } from './formats';
import { parseDestinations } from './destination-formats';
import { bodyRuleFor, countText } from './draft-limit-validation';
import type { PlatformTextUnit } from './platform-text';

export function previewCount(
  channel: string,
  text: string,
  settings: Record<string, string> = {},
  mediaTypes: string[] = [],
): { count: number; max: number | null; unit: PlatformTextUnit } {
  const selected = parseDestinations(settings.destinations).find((d) => d.channel === channel);
  const defaults: Record<string, string> = { X: 'standard', Bluesky: 'post', Mastodon: 'post' };
  const format = selected?.format ?? (Object.hasOwn(defaults, channel) ? defaults[channel] : matrixFor(channel)[0]?.id);
  const rule = format
    ? bodyRuleFor({ channel, format }, mediaTypes.length > 0, mediaTypes)
    : undefined;
  const unit = rule?.unit ?? 'characters';
  return { count: countText(text, { unit }), max: rule?.max ?? null, unit };
}
