import { adaptCopyForChannel } from './copy-adapter';
import { contentTypeById, type ContentTypeId } from './content-types';
import { coverageRows } from './coverage';

// AI-first fan-out behind a provider interface.
// Dry-run uses a deterministic local adapter: same input, same proposals, no network.

export type FanOutInput = {
  title: string;
  body: string;
  contentType: ContentTypeId;
};

export type FanOutProposal = {
  channelId: string;
  channelName: string;
  variant: string;
  reason: string;
  coverage: string;
  changes: string[];
};

export interface AiProvider {
  id: string;
  label: string;
  proposeFanOut(input: FanOutInput): Promise<FanOutProposal[]>;
}

const reasons: Record<string, string> = {
  LinkedIn: 'Longer professional version with a short intro line.',
  Bluesky: 'Short cut that fits 300 characters.',
  Threads: 'Conversational cut, split when long.',
  X: 'Original post, trimmed to the X limit.',
  ProductHunt: 'Launch copy with name and tagline.',
  HackerNews: 'Plain title and link, no marketing tone.',
};

function fitBluesky(text: string): string {
  const chars = Array.from(text);
  if (chars.length <= 300) return text;
  const cut = chars.slice(0, 297).join('');
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 200 ? cut.slice(0, lastSpace) : cut).trimEnd() + '...';
}

export const localDeterministicProvider: AiProvider = {
  id: 'local_deterministic',
  label: 'Local deterministic adapter',
  async proposeFanOut(input) {
    const family = contentTypeById(input.contentType);
    const rows = new Map(coverageRows().map((r) => [r.id, r]));
    const source = input.body.trim();
    const seen = new Set<string>();
    const proposals: FanOutProposal[] = [];
    for (const channelId of family.channels) {
      if (seen.has(channelId)) continue;
      seen.add(channelId);
      const row = rows.get(channelId);
      if (!row) continue;
      const adapted = adaptCopyForChannel({ title: input.title, body: source, channelId });
      let variant = adapted.adaptedText;
      if (channelId === 'Bluesky') variant = fitBluesky(variant);
      if (channelId === 'LinkedIn' && input.title.trim() && !variant.startsWith(input.title.trim()))
        variant = input.title.trim() + '\n\n' + variant;
      proposals.push({
        channelId,
        channelName: row.name,
        variant,
        reason: reasons[channelId] ?? 'Adapted to the channel format.',
        coverage: row.state,
        changes: adapted.changes,
      });
    }
    return proposals;
  },
};

export function getAiProvider(): AiProvider {
  // BYO AI providers plug in here later. Dry-run always uses the local adapter.
  return localDeterministicProvider;
}
