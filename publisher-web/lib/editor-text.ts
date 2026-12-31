import { validateChannelCaption } from './caption-validator';
import { textRulesFor } from './draft-limit-validation';
import type { DestinationSelection } from './destination-formats';
import { countPlatformText, splitPlatformText, type PlatformTextUnit } from './platform-text';
import { splitPostIntoThread, threadChannels } from './thread-content';

export function editorCount(channel: string, text: string, destinations: DestinationSelection[]) {
  const legacy = validateChannelCaption(channel, text);
  const selected = destinations.find((d) => d.channel === channel);
  const defaults: Record<string, string> = { X: 'standard', Bluesky: 'post', Mastodon: 'post' };
  const format = selected?.format ?? (Object.hasOwn(defaults, channel) ? defaults[channel] : undefined);
  const rule = format ? textRulesFor({ channel, format }).body : undefined;
  // Use format-specific counting for threaded channels. Media caption checks remain in Draft limit checks.
  if (threadChannels.includes(channel) && rule) {
    const unit: PlatformTextUnit = rule.unit ?? 'characters';
    return { charCount: countPlatformText(text, unit), maxChars: rule.max as number | null, unit: unit as PlatformTextUnit | null };
  }
  return { ...legacy, unit: null as PlatformTextUnit | null };
}

export function splitEditorPost(channel: string, text: string, destinations: DestinationSelection[]) {
  const { charCount, maxChars, unit } = editorCount(channel, text, destinations);
  if (!maxChars || charCount <= maxChars) return [text];
  return unit ? splitPlatformText(text, maxChars, unit) : splitPostIntoThread(text, maxChars);
}
