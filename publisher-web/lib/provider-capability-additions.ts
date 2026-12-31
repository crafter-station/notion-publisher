// Newly documented provider-channel pairs. selectedRoutesOnly so default routing stays put.

function postiz(channel: string, formats: string[]) {
  return {
    provider: 'Postiz',
    channel,
    formats,
    verified: true,
    source: 'Postiz posting rules: lists this platform as a supported publishing platform.',
    sourceUrl: 'https://docs.postiz.com/general/platforms/overview',
    checked: '2026-12-31',
    selectedRoutesOnly: true,
  };
}

function uploadPost(channel: string) {
  return {
    provider: 'Upload-Post',
    channel,
    formats: ['post', 'standard'],
    verified: true,
    source: 'Upload-Post Upload Text API: lists this platform for text posts.',
    sourceUrl: 'https://docs.upload-post.com/api/upload-text',
    checked: '2026-12-31',
    selectedRoutesOnly: true,
  };
}

function restream(channel: string) {
  return {
    provider: 'Restream',
    channel,
    formats: ['live'],
    verified: true,
    source: 'Restream Help Center: lists this platform as a live streaming destination.',
    sourceUrl: 'https://support.restream.io/en/articles/872029-supported-platforms',
    checked: '2026-12-31',
    selectedRoutesOnly: true,
  };
}

export const auditedCapabilities = [
  // Postiz remaining platforms from https://docs.postiz.com/general/platforms/overview (2026-12-31).
  postiz('Reddit', ['post']),
  postiz('Instagram', ['post']),
  postiz('Facebook', ['post']),
  postiz('Threads', ['post']),
  postiz('YouTube', ['video']),
  postiz('GoogleBusinessProfile', ['post']),
  postiz('TikTok', ['video']),
  postiz('Pinterest', ['post']),
  postiz('Dribbble', ['post']),
  postiz('Discord', ['post']),
  postiz('Slack', ['post']),
  postiz('Kick', ['live']),
  postiz('Twitch', ['live']),
  postiz('Mastodon', ['post']),
  postiz('Bluesky', ['post']),
  postiz('Farcaster', ['post']),
  postiz('Telegram', ['post']),
  postiz('Nostr', ['post']),
  postiz('VK', ['post']),
  postiz('Medium', ['story']),
  postiz('Devto', ['article']),
  postiz('Hashnode', ['article']),
  postiz('WordPress', ['post']),
  postiz('Listmonk', ['post']),
  postiz('Moltbook', ['post']),
  postiz('Whop', ['product']),
  postiz('Skool', ['post']),
  postiz('MeWe', ['post']),
  postiz('Tumblr', ['post']),
  // Upload-Post extra platforms from https://docs.upload-post.com/api/upload-text (2026-12-31).
  uploadPost('GoogleBusinessProfile'),
  uploadPost('Slack'),
  uploadPost('Nostr'),
  uploadPost('Lemmy'),
  uploadPost('Devto'),
  uploadPost('Hashnode'),
  uploadPost('WordPress'),
  uploadPost('Whop'),
  uploadPost('Listmonk'),
  {
    provider: 'Upload-Post',
    channel: 'Reddit',
    formats: ['post', 'standard'],
    verified: false,
    status: 'unverified' as const,
    source: 'Upload-Post Upload Text API accepts reddit but posting currently returns HTTP 503 reddit_unavailable.',
    sourceUrl: 'https://docs.upload-post.com/api/upload-text',
    checked: '2026-12-31',
    searched: ['https://docs.upload-post.com/api/upload-text'],
    selectedRoutesOnly: true,
  },
  {
    provider: 'Postly',
    channel: 'Slack',
    formats: ['post'],
    verified: true,
    source: 'Postly integrations: Slack is a live messaging destination. Invite the bot to selected channels and review scheduled messages.',
    sourceUrl: 'https://postly.ai/integrations',
    checked: '2026-12-31',
    selectedRoutesOnly: true,
  },
  {
    provider: 'Zernio',
    channel: 'WordPress',
    formats: ['post'],
    verified: true,
    source: 'Zernio platforms index lists WordPress in Blogs and Commerce.',
    sourceUrl: 'https://docs.zernio.com/platforms',
    checked: '2026-12-31',
    selectedRoutesOnly: true,
  },
  restream('Slack'),
  restream('Telegram'),
  restream('Steam'),
  restream('Substack'),
];
