import * as simpleIcons from 'simple-icons';
import type { CatalogIcon } from './catalog-types';

type Si = { path: string; hex: string };

const SI = simpleIcons as unknown as Record<string, Si>;

// Official paths reused from publisher-web/components/brand-logo.tsx (not app logic).
const CUSTOM: Record<string, { path: string; hex: string }> = {
  LinkedIn: {
    hex: '0A66C2',
    path: 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z',
  },
  Slack: {
    hex: '4A154B',
    path: 'M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zm1.271 0a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313zM8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zm0 1.271a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312zm10.122 2.521a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zm-1.268 0a2.528 2.528 0 0 1-2.523 2.521 2.527 2.528 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312zm-2.523 10.122a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zm0-1.268a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z',
  },
  Eventbrite: {
    hex: 'F05537',
    path: 'M14.79 13.56l4.64-1.08c.1-.78.1-1.6-.03-2.43-.68-4.18-4.63-7.01-8.81-6.33-4.18.68-7.01 4.63-6.33 8.81.68 4.18 4.63 7.01 8.81 6.33 2.48-.41 4.5-1.95 5.56-4.01l-3.09-1.58c-.64 1.15-1.78 2-3.17 2.23-2.09.34-4.06-.92-4.67-2.88l7.09-1.65v2.59zm-5.4-5.73c1.99-.32 3.86.88 4.44 2.75l-6.64 1.54c-.16-1.97 1.12-3.95 2.2-4.29z',
  },
  AmazonMusic: {
    hex: '00A8E1',
    path: 'M18.92 15.8c-2.25 1.66-5.52 2.54-8.33 2.54-3.94 0-7.49-1.46-10.18-3.88-.21-.19-.02-.45.23-.3 2.9 1.69 6.49 2.71 10.2 2.71 2.5 0 5.25-.52 7.78-1.59.38-.16.7.25.3.52zm.94-1.07c-.29-.37-1.91-.17-2.64-.09-.22.03-.25-.17-.05-.31 1.29-.91 3.41-.65 3.66-.34.25.31-.07 2.45-1.29 3.47-.19.16-.37.07-.29-.13.27-.68.89-2.23.61-2.6zM15.8 5.2v6.18c0 .57.03 1.07.12 1.5.08.43.22.8.41 1.12.06.1.04.22-.06.28l-1.43.95c-.12.08-.28.05-.37-.06-.34-.44-.6-.93-.8-1.49-.72.85-1.63 1.38-2.92 1.38-1.66 0-2.95-1.03-2.95-2.83 0-1.65.99-2.63 2.66-3.17.99-.32 2.34-.45 3.34-.54v-.3c0-.99-.1-1.72-.94-2.06-.67-.27-1.73-.19-2.31.36-.34.33-.55.78-.65 1.32-.03.16-.17.27-.33.24l-1.62-.18c-.16-.02-.27-.16-.24-.32C8.08 4.46 10.1 3.3 12.22 3.3c1.09 0 2.28.29 2.97 1.07.61.69.61 1.62.61 2.83zm-2.01 4.48c-.96.05-2.01.14-2.66.45-.7.33-1.04.88-1.04 1.67 0 .93.62 1.49 1.52 1.49.79 0 1.43-.42 1.84-1.07.33-.52.34-1.22.34-2.03v-.51z',
  },
  LumaEventPage: {
    hex: 'FF5C8D',
    path: 'M12 2c.62 4.95 4.05 8.38 9 9-4.95.62-8.38 4.05-9 9-.62-4.95-4.05-8.38-9-9 4.95-.62 8.38-4.05 9-9z',
  },
  Skool: {
    hex: 'F8C630',
    path: 'M12 3L1 9l11 6 9-4.91V17h2V9L12 3zm-7 9.18V16c0 2.21 3.13 4 7 4s7-1.79 7-4v-3.82L12 16l-7-3.82z',
  },
  Nostr: {
    hex: '8E30EB',
    path: 'M12 2C7.03 2 3 6.03 3 11v9.5a1.5 1.5 0 0 0 2.46 1.15L8 19.5l2.54 2.15a1.5 1.5 0 0 0 1.92 0L15 19.5l2.54 2.15A1.5 1.5 0 0 0 20 20.5V11c0-4.97-4.03-9-8-9zm-2.5 8.5a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm5 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z',
  },
  Listmonk: {
    hex: '0055D4',
    path: 'M12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9zm0 4a5 5 0 1 1-5 5 5 5 0 0 1 5-5zm0 2.5A2.5 2.5 0 1 0 14.5 12 2.5 2.5 0 0 0 12 9.5z',
  },
  Typefully: {
    hex: '0E8BF1',
    path: 'M20.7 3.3c-3.9.2-8.4 2.1-11.5 5.2-2.6 2.6-4.1 5.9-4.5 9.1L3 19.3l1.7 1.7 1.7-1.7c3.2-.4 6.5-1.9 9.1-4.5 3.1-3.1 5-7.6 5.2-11.5zm-6.8 9.9c-1.8 1.8-4.1 3-6.5 3.4l5.4-5.4 1.4 1.4-1.3 1.3c.3-.2.7-.4 1-.7zm2.2-2.3l-2.3-2.3c1.6-1.4 3.5-2.4 5.4-2.8-.4 1.9-1.4 3.8-2.8 5.4l-.3-.3z',
  },
  Postly: {
    hex: '2563EB',
    path: 'M4 4h9.5a5.5 5.5 0 0 1 0 11H8v5H4V4zm4 4v3h5.5a1.5 1.5 0 0 0 0-3H8z',
  },
  Composio: {
    hex: '4F46E5',
    path: 'M12 2L3 7v10l9 5 9-5V7l-9-5zm0 2.3L18.6 8 12 11.7 5.4 8 12 4.3zM5 9.9l6 3.3v6.5l-6-3.3V9.9zm14 0v6.5l-6 3.3v-6.5l6-3.3z',
  },
  Postiz: {
    hex: '7C3AED',
    path: 'M3 11.5L20.5 3l-5.2 18-3.6-6.2L3 11.5zm8.9 1.6l2.2 3.8 2.9-10-8.8 4.3 3.7 1.9z',
  },
  Restream: {
    hex: '2563EB',
    path: 'M4 5h10a5 5 0 0 1 2.2 9.48L20 20h-4.4l-3.3-5H8v5H4V5zm4 3.5V12h5.8a1.75 1.75 0 0 0 0-3.5H8z',
  },
  ONCE: {
    hex: '111113',
    path: 'M12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9zm0 4a5 5 0 1 1-5 5 5 5 0 0 1 5-5z',
  },
  Moltbook: {
    hex: 'F97316',
    path: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H19a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H6.5A2.5 2.5 0 0 1 4 17.5v-12zm2.5-.5a.5.5 0 0 0-.5.5v10.17c.16-.11.33-.17.5-.17H18V5H6.5zM8 8h8v1.8H8V8zm0 3.2h6v1.8H8v-1.8z',
  },
  gameshipper: {
    hex: '7C3AED',
    path: 'M4 8h16v8a3 3 0 0 1-3 3h-1l-2-2h-4l-2 2H7a3 3 0 0 1-3-3V8zm3 3v2H5v-2h2zm9 0.5a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5z',
  },
  gamepush: {
    hex: '0EA5E9',
    path: 'M12 2l9 5v10l-9 5-9-5V7l9-5zm0 4.2L6.5 9v6L12 17.8 17.5 15V9L12 6.2z',
  },
  deskifier: {
    hex: '6B7280',
    path: 'M3 5h18v11H3V5zm2 2v7h14V7H5zm3 11h8v2H8v-2z',
  },
  open_publisher_events: {
    hex: 'F97316',
    path: 'M7 2h2v2h6V2h2v2h3v18H4V4h3V2zm-1 8v10h12V10H6z',
  },
  Whop: {
    hex: 'FA4616',
    path: 'M4 4h6l2 5 2-5h6v16h-5V11l-3 6-3-6v9H4V4z',
  },
  Buffer: {
    hex: '231F20',
    path: 'M12 3l9 4.5-9 4.5L3 7.5 12 3zm0 9l9 4.5-9 4.5-9-4.5L12 12z',
  },
  Zernio: {
    hex: 'FF3B1F',
    path: 'M4 5h16l-8 7 8 7H4l8-7-8-7z',
  },
  UploadPost: {
    hex: '4F46E5',
    path: 'M11 14V5.8L8.4 8.4 7 7l5-5 5 5-1.4 1.4L13 5.8V14h-2zm-7 5v-4h2v2h12v-2h2v4H4z',
  },
  Metricool: {
    hex: '1A73E8',
    path: 'M4 18V10h3v8H4zm6.5 0V6h3v12h-3zM17 18V13h3v5h-3z',
  },
  Meetup: {
    hex: 'ED1C40',
    path: 'M12 3a6 6 0 0 1 5.7 4.1A5 5 0 0 1 20 16.5 6.5 6.5 0 0 1 8 19.3 5.5 5.5 0 0 1 5 9.2 6 6 0 0 1 12 3z',
  },
  Partiful: {
    hex: '7C5CFF',
    path: 'M12 3l2.4 6.8H22l-5.6 4.2 2.2 6.8L12 16.6 5.4 20.8l2.2-6.8L2 9.8h7.6z',
  },
  Poki: {
    hex: 'F5C518',
    path: 'M6 4h8a6 6 0 0 1 0 12H10v4H6V4zm4 3.2v5.6h4a2.8 2.8 0 0 0 0-5.6H10z',
  },
  CrazyGames: {
    hex: '7B5CFA',
    path: 'M4 6h6l2 4 2-4h6v12h-5V12l-3 6-3-6v6H4V6z',
  },
  Kit: {
    hex: '1E1E1E',
    path: 'M5 4h4l3.2 5.2L15.6 4H20l-6.1 8.4L20 20h-4.5l-3.4-5.5L8.8 20H5l6.2-8.4L5 4z',
  },
  Livepush: {
    hex: 'FF4D4D',
    path: 'M4 10h4v8H4v-8zm6-4h4v12h-4V6zm6 6h4v6h-4v-6zM8 4l8 4-8 4V4z',
  },
  Transistor: {
    hex: '3C5BFF',
    path: 'M8 4h8v2H8V4zm-2 4h12v12H6V8zm4 3v6h2v-6h-2zm4 0v6h2v-6h-2z',
  },
  Buzzsprout: {
    hex: 'F36C21',
    path: 'M12 3a6 6 0 0 1 6 6c0 4-6 12-6 12S6 13 6 9a6 6 0 0 1 6-6zm0 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  },
  MySkool: {
    hex: 'F8C630',
    path: 'M12 3L1 9l11 6 9-4.91V17h2V9L12 3zm-7 9.18V16c0 2.21 3.13 4 7 4s7-1.79 7-4v-3.82L12 16l-7-3.82z',
  },
  Native: {
    hex: 'A1A1AA',
    path: 'M5 5h14v14H5V5zm2 2v10h10V7H7z',
  },
  Manual: {
    hex: 'A1A1AA',
    path: 'M7 4h10v2H7V4zm0 4h10v2H7V8zm0 4h7v2H7v-2z',
  },
};

const CHANNEL_SI: Record<string, string> = {
  X: 'siX',
  Threads: 'siThreads',
  Bluesky: 'siBluesky',
  Instagram: 'siInstagram',
  Facebook: 'siFacebook',
  Mastodon: 'siMastodon',
  TikTok: 'siTiktok',
  YouTube: 'siYoutube',
  Devto: 'siDevdotto',
  Substack: 'siSubstack',
  Pinterest: 'siPinterest',
  GoogleBusinessProfile: 'siGoogle',
  Telegram: 'siTelegram',
  WhatsApp: 'siWhatsapp',
  WordPress: 'siWordpress',
  Ghost: 'siGhost',
  Hashnode: 'siHashnode',
  Blogger: 'siBlogger',
  Email: 'siGmail',
  Reddit: 'siReddit',
  Medium: 'siMedium',
  Discord: 'siDiscord',
  Twitch: 'siTwitch',
  GumroadStorefront: 'siGumroad',
  GitHubReleases: 'siGithub',
  Spotify: 'siSpotify',
  AppleMusic: 'siApplemusic',
  YouTubeMusic: 'siYoutubemusic',
  Tidal: 'siTidal',
  Deezer: 'siDeezer',
  Pandora: 'siPandora',
  Tumblr: 'siTumblr',
  VK: 'siVk',
  MeWe: 'siMewe',
  Lemmy: 'siLemmy',
  Farcaster: 'siFarcaster',
  Kick: 'siKick',
  Dribbble: 'siDribbble',
  ProductHunt: 'siProducthunt',
  dailydev: 'siDailydotdev',
  Quora: 'siQuora',
  HackerNews: 'siYcombinator',
  LemonSqueezy: 'siLemonsqueezy',
  itchio: 'siItchdotio',
  Steam: 'siSteam',
  IndieHackers: 'siIndiehackers',
  Snapchat: 'siSnapchat',
  ApplePodcasts: 'siApplepodcasts',
  CrazyGames: 'siCrazygames',
  Newgrounds: 'siNewgrounds',
  EpicGames: 'siEpicgames',
  GitHub: 'siGithub',
  Notion: 'siNotion',
};

const CHANNEL_CUSTOM: Record<string, string> = {
  LinkedIn: 'LinkedIn',
  Slack: 'Slack',
  Eventbrite: 'Eventbrite',
  AmazonMusic: 'AmazonMusic',
  LumaEventPage: 'LumaEventPage',
  Luma: 'LumaEventPage',
  Skool: 'Skool',
  Nostr: 'Nostr',
  Listmonk: 'Listmonk',
  Moltbook: 'Moltbook',
  Whop: 'Whop',
  Restream: 'Restream',
  Meetup: 'Meetup',
  Partiful: 'Partiful',
  Poki: 'Poki',
  CrazyGames: 'CrazyGames',
  Kit: 'Kit',
  beehiiv: 'Partiful',
};

const PROVIDER_SI: Record<string, string> = {
  gumroad: 'siGumroad',
  github: 'siGithub',
  notion: 'siNotion',
  resend: 'siResend',
  buffer: 'siBuffer',
  native_dailydev: 'siDailydotdev',
  daily_dev: 'siDailydotdev',
};

const PROVIDER_CUSTOM: Record<string, string> = {
  typefully: 'Typefully',
  postly: 'Postly',
  composio: 'Composio',
  postiz: 'Postiz',
  restream: 'Restream',
  once: 'ONCE',
  luma: 'LumaEventPage',
  myskool: 'MySkool',
  skool: 'Skool',
  zernio: 'Zernio',
  upload_post: 'UploadPost',
  metricool: 'Metricool',
  gameshipper: 'gameshipper',
  gamepush: 'gamepush',
  deskifier: 'deskifier',
  open_publisher_events: 'open_publisher_events',
  native: 'Native',
  native_adapters: 'Native',
  manual: 'Manual',
  manual_handoff: 'Manual',
  livepush: 'Livepush',
  transistor: 'Transistor',
  buzzsprout: 'Buzzsprout',
  eventbrite: 'Eventbrite',
  meetup: 'Meetup',
  whop: 'Whop',
  buffer: 'Buffer',
};

function fromSi(name: string): CatalogIcon | null {
  const icon = SI[name];
  if (!icon?.path) return null;
  return { kind: 'svg', path: icon.path, hex: icon.hex };
}

function fromCustom(key: string): CatalogIcon | null {
  const icon = CUSTOM[key];
  if (!icon) return null;
  return { kind: 'svg', path: icon.path, hex: icon.hex };
}

function glyph(label: string): CatalogIcon {
  const letter = Array.from(label.replace(/[^a-zA-Z0-9]/g, ''))[0] ?? '?';
  return { kind: 'glyph', letter: letter.toUpperCase() };
}

export function channelIcon(id: string, name: string): CatalogIcon {
  const custom = CHANNEL_CUSTOM[id];
  if (custom) {
    const icon = fromCustom(custom);
    if (icon) return icon;
  }
  const siName = CHANNEL_SI[id];
  if (siName) {
    const icon = fromSi(siName);
    if (icon) return icon;
  }
  return glyph(name || id);
}

export function providerIcon(id: string, label: string): CatalogIcon {
  const custom = PROVIDER_CUSTOM[id];
  if (custom) {
    const icon = fromCustom(custom);
    if (icon) return icon;
  }
  const siName = PROVIDER_SI[id];
  if (siName) {
    const icon = fromSi(siName);
    if (icon) return icon;
  }
  const asChannel = channelIcon(id, label);
  if (asChannel.kind === 'svg') return asChannel;
  return glyph(label || id);
}
