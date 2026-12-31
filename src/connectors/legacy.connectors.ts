/**
 * Thin adapters for Gumroad / Postly / Luma / GitHub so they share
 * validate() / publish({dryRun}) / capabilities() with the newer clients.
 * Dry-run builds a payload and does not call the vendor API.
 */

import { LumaService } from '../services/luma.service';
import { PostlyService } from '../services/postly.service';
import { env } from '../config/env';
import { buildPostlyPublishPayload } from '../use-cases/publish-postly.use-case';
import {
  extractGithubPublishContent,
  extractLumaContent,
  extractPostlyContent,
  parseNotionPage,
} from '../services/notion.service';
import { carouselNetworkIds, planPostlyCarousel, slidesToPostlyMedia } from '../services/postly-carousel';
import { resolveDefaultPostlyTargetPlatforms } from '../services/postly-targets.service';
import { Connector, ConnectorCapabilities, ConnectorValidation } from './types';
import { ConnectorResult } from './dry-run';

export type LegacyPageInput = { properties: Record<string, any>; integrationId?: string; channel?: string };

function dry<T>(payload: T): ConnectorResult<T> {
  return { dry_run: true, called_publish: false, payload };
}

export class PostlyConnector implements Connector<LegacyPageInput> {
  id = 'postly' as const;
  validate(input: LegacyPageInput): ConnectorValidation {
    const content = extractPostlyContent(input.properties || {});
    return { ok: content.is_complete, missing: content.missing };
  }
  async publish(input: LegacyPageInput, options: { dryRun: boolean }) {
    const content = extractPostlyContent(input.properties || {});
    if (!content.is_complete) throw new Error(`Incomplete Postly: ${content.missing.join('; ')}`);
    if (options.dryRun !== false) {
      const identifiers = carouselNetworkIds(resolveDefaultPostlyTargetPlatforms().map(p => p.identifier));
      const plan = planPostlyCarousel(content.media, content.document, identifiers, content.unknown);
      return dry({
        kind: 'postly',
        content,
        carousel: plan,
        media: slidesToPostlyMedia(plan.slides),
      });
    }
    const target = resolveDefaultPostlyTargetPlatforms().find(candidate =>
      candidate.id === input.integrationId && candidate.identifier === input.channel?.trim().toLowerCase());
    if (!target) throw new Error('Select a mapped Postly account for this channel');
    const { plan, ...payload } = buildPostlyPublishPayload(content, [target]);
    if (plan.unknown.length || plan.networks[target.identifier]?.status !== 'accepted') {
      throw new Error('Unsupported Postly media for ' + target.identifier);
    }
    const response = await new PostlyService().createPost({ workspace: env.POSTLY_WORKSPACE_ID, ...payload });
    return { dry_run: false as const, called_publish: true as const, payload, response };
  }
  capabilities(): ConnectorCapabilities {
    return {
      id: 'postly',
      distributor: 'postly',
      webhook: 'POST /webhooks/publish-postly',
      notes: 'Publishes to the selected Postly account.',
    };
  }
}

export class GumroadConnector implements Connector<LegacyPageInput> {
  id = 'gumroad' as const;
  validate(input: LegacyPageInput): ConnectorValidation {
    const parsed = parseNotionPage({ properties: input.properties || {} });
    const missing: string[] = [];
    if (parsed.is_incomplete) missing.push('Template / product fields');
    return { ok: missing.length === 0, missing };
  }
  async publish(input: LegacyPageInput, options: { dryRun: boolean }) {
    const parsed = parseNotionPage({ properties: input.properties || {} });
    if (options.dryRun) return dry({ kind: 'gumroad', parsed });
    throw new Error('Gumroad live publish goes through POST /webhooks/publish-gumroad (alias)');
  }
  capabilities(): ConnectorCapabilities {
    return {
      id: 'gumroad',
      distributor: 'gumroad',
      webhook: 'POST /webhooks/publish-gumroad',
      notes: 'Use the provider webhook to publish.',
    };
  }
}

export class LumaConnector implements Connector<LegacyPageInput> {
  id = 'luma' as const;
  validate(input: LegacyPageInput): ConnectorValidation {
    const content = extractLumaContent(input.properties || {});
    return { ok: content.is_complete, missing: content.missing };
  }
  async publish(input: LegacyPageInput, options: { dryRun: boolean }) {
    const content = extractLumaContent(input.properties || {});
    if (!content.is_complete) throw new Error(`Incomplete Luma: ${content.missing.join('; ')}`);
    const payload = { kind: 'luma', content };
    if (options.dryRun !== false) return dry(payload);
    const service = new LumaService();
    const response = await service.createEvent({
      name: content.name,
      start_at: content.start_at,
      end_at: content.end_at || undefined,
      timezone: content.timezone,
      description_md: content.description_md || undefined,
      location: content.location || undefined,
      cover_url: content.cover_url ? await service.uploadCoverFromSource(content.cover_url) : undefined,
    });
    return { dry_run: false as const, called_publish: true as const, payload, response };
  }
  capabilities(): ConnectorCapabilities {
    return {
      id: 'luma',
      distributor: 'luma',
      webhook: 'POST /webhooks/publish-luma',
      notes: 'Creates the event and uploads the selected cover.',
    };
  }
}

export class GithubConnector implements Connector<LegacyPageInput> {
  id = 'github' as const;
  validate(input: LegacyPageInput): ConnectorValidation {
    const content = extractGithubPublishContent(input.properties || {});
    return { ok: content.is_complete, missing: content.missing };
  }
  async publish(input: LegacyPageInput, options: { dryRun: boolean }) {
    const content = extractGithubPublishContent(input.properties || {});
    if (!content.is_complete) throw new Error(`Incomplete GitHub: ${content.missing.join('; ')}`);
    if (options.dryRun) return dry({ kind: 'github', content });
    throw new Error('GitHub live publish goes through POST /webhooks/publish-github (alias)');
  }
  capabilities(): ConnectorCapabilities {
    return {
      id: 'github',
      distributor: 'github',
      webhook: 'POST /webhooks/publish-github',
      notes: 'Use the GitHub webhook to create a release.',
    };
  }
}
