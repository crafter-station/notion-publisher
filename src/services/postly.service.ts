import { env } from '../config/env';
import { postlyPlatformKey } from './postly-targets.service';

const API_BASE = 'https://openapi.postly.ai/v1';

export interface PostlyMedia {
  url: string;
  type: 'image/png' | 'image/jpeg' | 'video/mp4' | string;
}

export interface PostlyTargetPlatform {
  identifier: string;
  id: string;
}

export interface PostlyPlatformPost {
  identifier: string;
  text_override?: string;
  media_override?: PostlyMedia[];
  settings?: Record<string, any>;
}

export class PostlyService {
  private headers: Record<string, string>;

  constructor() {
    this.headers = {
      'X-API-Key': env.POSTLY_API_KEY,
      'Content-Type': 'application/json',
    };
  }

  async listSocials(workspaceId: string = env.POSTLY_WORKSPACE_ID) {
    const response = await fetch(`${API_BASE}/workspaces/${encodeURIComponent(workspaceId)}/socials`, {
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
      method: 'GET',
      headers: this.headers,
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Postly listSocials failed: ${err}`);
    }

    const result = await response.json();
    return result.data || [];
  }

  async listAudienceGroups(workspaceId: string = env.POSTLY_WORKSPACE_ID) {
    const response = await fetch(`${API_BASE}/workspaces/${workspaceId}/audience-groups`, {
      method: 'GET',
      headers: this.headers,
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Postly listAudienceGroups failed: ${err}`);
    }

    const result = await response.json();
    return result.data || [];
  }

  async createPost(params: {
    workspace: string;
    target_platforms: PostlyTargetPlatform[];
    text: string;
    media: PostlyMedia[];
    platform_posts?: PostlyPlatformPost[];
  }) {
    const targets = params.target_platforms;
    const channels = new Set(targets.map(target => postlyPlatformKey(target.identifier)));
    if (!targets.length || channels.size !== targets.length || targets.some(({ id, identifier }) =>
      !id.trim() || id.includes(',') || [id, identifier].some(value => value.trim().toLowerCase() === 'all')
    )) throw new Error('Select one exact Postly account per channel');

    const socials: Record<string, unknown>[] = await this.listSocials(params.workspace);
    for (const target of targets) {
      const matches = socials.filter(account =>
        account.connected !== false && account.hidden !== true && !account.audience_group_id && !account.target_type &&
        postlyPlatformKey(String(account.target ?? account.platform)) === postlyPlatformKey(target.identifier) &&
        String(account.id || account.channel_id || '') === target.id);
      if (matches.length !== 1) throw new Error('Select one connected account for ' + target.identifier);
    }

    const body = {
      publishing_mode: 'publish_now',
      workspace: params.workspace,
      text: params.text,
      media: params.media,
      target_platforms: targets.map(platform => platform.id).join(','),
      platform_posts: params.platform_posts?.length ? params.platform_posts : undefined,
    };

    const response = await fetch(`${API_BASE}/posts`, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
      headers: this.headers,
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Postly create failed: ${err}`);
    }

    const result = await response.json();
    return Array.isArray(result.data) ? result.data[0] : result.data;
  }

  async getPost(workspaceId: string, postId: string) {
    const response = await fetch(`${API_BASE}/posts/${postId}`, {
      method: 'GET',
      headers: this.headers,
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Postly get failed: ${err}`);
    }

    const result = await response.json();
    return result.data ? result.data : result;
  }

  async listPosts(workspaceId: string) {
    const response = await fetch(`${API_BASE}/posts?workspaceId=${workspaceId}`, {
      method: 'GET',
      headers: this.headers,
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Postly list failed: ${err}`);
    }

    const result = await response.json();
    return result.data || [];
  }
}
