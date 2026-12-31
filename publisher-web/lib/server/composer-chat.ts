import { ApiError } from './context';
import { generateWithSubscription, textInput } from './composer-ai';
import type { AgentCliId } from './agent-cli';

export async function chatAboutDraft(action: Record<string, unknown>, agent: AgentCliId | 'auto') {
  if (!Array.isArray(action.messages) || action.messages.length === 0 || action.messages.length > 40) {
    throw new ApiError(400, 'invalid_input', 'Send between 1 and 40 chat messages.');
  }
  const messages = action.messages.map((m) => {
    if (!m || typeof m !== 'object') throw new ApiError(400, 'invalid_input', 'Invalid chat message.');
    const item = m as Record<string, unknown>;
    if (item.role !== 'user' && item.role !== 'assistant') throw new ApiError(400, 'invalid_input', 'Invalid chat message role.');
    return { role: item.role, content: textInput(item.content, 'Message', 20000, true) };
  });
  const last = messages[messages.length - 1];
  if (last.role !== 'user') throw new ApiError(400, 'invalid_input', 'The last message must be from the user.');
  const title = textInput(action.title, 'Title', 1000);
  const original = textInput(action.original, 'Original post', 20000);
  const current = textInput(action.current, 'Channel post', 20000);
  const channelId = textInput(action.channelId, 'Channel', 60);
  const brand = textInput(action.brand, 'Brand', 120);
  const applyTo = action.applyTo;
  let target: unknown = 'original';
  if (applyTo !== undefined && applyTo !== 'original') {
    if (!applyTo || typeof applyTo !== 'object') throw new ApiError(400, 'invalid_input', 'Choose where to write.');
    target = { channelId: textInput((applyTo as Record<string, unknown>).channelId, 'Target channel', 60, true) };
  }
  const channels = action.channels === undefined ? [] : action.channels;
  if (!Array.isArray(channels) || channels.length > 50) throw new ApiError(400, 'invalid_input', 'Invalid channels.');
  const selectedChannels = channels.map((c) => textInput(c, 'Channel', 60, true));
  const sourceText = channelId ? current : original;
  const serialized = JSON.stringify({
    draft: { title, brand, original, activeTab: channelId || 'original', activeText: sourceText, selectedChannels, applyTo: target },
    messages,
  });
  if (serialized.length > 95000) throw new ApiError(400, 'input_too_long', 'This conversation is too long. Clear the chat and try again.');
  const result = await generateWithSubscription(
    'You are a writing assistant for the current draft. Answer the user and help write or revise the post. When the user asks to write or change a post, return only the proposed post text so it can be applied. Preserve facts and links and do not invent facts. You cannot publish, schedule, or change anything yourself.',
    serialized,
    () => {
      const text = (sourceText || original).trim();
      if (!text) return title || last.content;
      if (/shorten|condense|shorter/i.test(last.content)) return text.split(/\s+/).slice(0, Math.max(1, Math.ceil(text.split(/\s+/).length / 2))).join(' ');
      return text + ' [' + last.content + ']';
    },
    agent,
  );
  return {
    text: result.text ?? (sourceText || original).trim(),
    source: result.source,
  };
}
