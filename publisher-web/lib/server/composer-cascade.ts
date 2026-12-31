import { ApiError } from './context';
import { generateWithSubscription, textInput } from './composer-ai';
import type { AgentCliId } from './agent-cli';
import { channelCatalog } from '../channels';
import { contentTypeById, contentTypes } from '../content-types';
import { editorCount } from '../editor-text';
import { threadChannels, threadPosts, threadText, splitPostIntoThread } from '../thread-content';

export function parseAgentJson(text: string): Record<string, unknown> {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  try {
    const value: unknown = JSON.parse(text.slice(start, end + 1));
    if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch {}
  throw new ApiError(502, 'invalid_agent_response', 'The agent returned an unreadable response. Try again.');
}

function known(id: string) {
  return channelCatalog.some((c) => c.id === id);
}

export async function suggestChannels(action: Record<string, unknown>, agent: AgentCliId | 'auto') {
  const body = textInput(action.body, 'Original post', 20000, true);
  let family = textInput(action.family, 'Content family', 30) || 'social';
  if (family === 'video') family = 'stream';
  if (!contentTypes.some((t) => t.id === family)) throw new ApiError(400, 'invalid_input', 'Choose a content family.');
  if (family === 'social' && /\b(launch(?:ing|ed)?|open[- ]source release|product hunt)\b/i.test(body)) family = 'launch';
  const type = contentTypeById(family);
  const candidates = type.channels.filter(known);
  const fallback = candidates.slice(0, family === 'social' ? 6 : 8).map((channelId) => ({
    channelId,
    reason: 'Fits ' + type.label.toLowerCase() + ' content.',
  }));
  const result = await generateWithSubscription(
    'You suggest publishing channels for a piece of content. Choose only from the supplied candidate channels. Return only JSON: {"suggestions":[{"channelId":"...","reason":"one short sentence"}]}. Return the best fitting channels, at most eight.',
    JSON.stringify({
      family,
      body,
      candidates: candidates.map((id) => ({ channelId: id, name: channelCatalog.find((c) => c.id === id)?.name })),
    }),
    () => JSON.stringify({ suggestions: fallback }),
    agent,
  );
  if (result.text === null) return { suggestions: fallback, source: result.source };
  const data = parseAgentJson(result.text);
  if (!Array.isArray(data.suggestions)) throw new ApiError(502, 'invalid_agent_response', 'The agent did not return channel suggestions. Try again.');
  const seen = new Set<string>();
  const suggestions: { channelId: string; reason: string }[] = [];
  for (const item of data.suggestions) {
    if (!item || typeof item !== 'object') continue;
    const { channelId, reason } = item as Record<string, unknown>;
    if (typeof channelId !== 'string' || !candidates.includes(channelId) || seen.has(channelId)) continue;
    seen.add(channelId);
    suggestions.push({ channelId, reason: typeof reason === 'string' ? reason.slice(0, 300) : '' });
  }
  return { suggestions: suggestions.slice(0, 8), source: result.source };
}

export async function adaptCascade(action: Record<string, unknown>, agent: AgentCliId | 'auto') {
  const body = textInput(action.body, 'Original post', 20000, true);
  const primaryChannelId = textInput(action.primaryChannelId, 'Primary channel', 60, true);
  if (!known(primaryChannelId)) throw new ApiError(400, 'invalid_input', 'Unknown primary channel.');
  if (!Array.isArray(action.targets) || action.targets.length === 0 || action.targets.length > 20) {
    throw new ApiError(400, 'invalid_input', 'Choose between 1 and 20 target channels.');
  }
  const targets = [...new Set(action.targets.map((t) => textInput(t, 'Target channel', 60, true)))];
  if (targets.some((t) => !known(t))) throw new ApiError(400, 'invalid_input', 'Unknown target channel.');
  const instruction = textInput(action.instruction, 'Instruction', 2000).trim() || 'Adapt this post to the tone and format of each channel.';
  const brand = textInput(action.brand, 'Brand', 120);
  const formats = action.formats && typeof action.formats === 'object' && !Array.isArray(action.formats)
    ? action.formats as Record<string, unknown> : {};
  const current = action.current && typeof action.current === 'object' && !Array.isArray(action.current)
    ? action.current as Record<string, unknown> : {};
  const details = targets.map((channelId) => {
    const format = textInput(formats[channelId], 'Format', 60);
    return {
      channelId,
      name: channelCatalog.find((c) => c.id === channelId)!.name,
      maxCharactersPerPost: editorCount(channelId, body, format ? [{ channel: channelId, format }] : []).maxChars,
      supportsThreads: threadChannels.includes(channelId),
      currentText: action.fromCurrent === true ? textInput(current[channelId], 'Channel post', 20000) || body : body,
    };
  });
  const mock = () => JSON.stringify({
    variants: details.map((d) => {
      let text = d.currentText.trim();
      const limit = d.maxCharactersPerPost;
      if (typeof action.instruction === 'string' && action.instruction.trim()) text += ' [' + instruction + ' adaptation for ' + d.channelId + ']';
      else text += ' [' + d.channelId + ' adaptation]';
      if (limit && d.supportsThreads) {
        text = threadText(threadPosts(text).flatMap((p) => Array.from(p).length > limit ? splitPostIntoThread(p, limit) : [p]));
      } else if (limit && Array.from(text).length > limit) {
        text = Array.from(text).slice(0, limit).join('');
      }
      return { channelId: d.channelId, text, reason: 'Adapted for ' + d.name + '.' };
    }),
  });
  const result = await generateWithSubscription(
    'You adapt one piece of content into native posts for several publishing channels. Preserve the original language, facts, and links unless the instruction asks otherwise. Do not invent facts. Respect each channel character limit. For channels that support threads, separate thread posts with four newline characters. For other channels write a single post. Return only JSON with exactly one entry per target: {"variants":[{"channelId":"...","text":"...","reason":"one short sentence"}]}.',
    JSON.stringify({ primaryChannelId, brand: brand || undefined, instruction, targets: details }),
    mock,
    agent,
  );
  const fallback = () => JSON.stringify({
    variants: details.map((d) => {
      const text = d.currentText.trim();
      const limit = d.maxCharactersPerPost;
      if (!limit || Array.from(text).length <= limit) return { channelId: d.channelId, text, reason: 'Original text retained without AI.' };
      const adapted = d.supportsThreads
        ? threadText(threadPosts(text).flatMap((p) => Array.from(p).length > limit ? splitPostIntoThread(p, limit) : [p]))
        : Array.from(text).slice(0, limit).join('');
      return { channelId: d.channelId, text: adapted, reason: 'Fitted to the channel limit without AI.' };
    }),
  });
  const data = parseAgentJson(result.text ?? fallback());
  if (!Array.isArray(data.variants)) throw new ApiError(502, 'invalid_agent_response', 'The agent did not return channel versions. Try again.');
  const rows = data.variants as Record<string, unknown>[];
  const variants = targets.map((channelId) => {
    const matches = rows.filter((r) => r && r.channelId === channelId);
    const row = matches[0];
    if (matches.length !== 1 || typeof row.text !== 'string' || !row.text.trim()) {
      throw new ApiError(502, 'invalid_agent_response', 'The agent did not return a usable version for ' + channelId + '. Try again.');
    }
    return { channelId, text: row.text.trim(), reason: typeof row.reason === 'string' ? row.reason.slice(0, 300) : '' };
  });
  return { variants, source: result.source };
}
