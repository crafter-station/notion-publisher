'use client';
import { Plug } from 'lucide-react';
import {
  siApplemusic,
  siApplepodcasts,
  siBlogger,
  siBluesky,
  siDeezer,
  siDevdotto,
  siDiscord,
  siDribbble,
  siEpicgames,
  siFacebook,
  siFarcaster,
  siGhost,
  siGithub,
  siGmail,
  siGumroad,
  siHashnode,
  siHootsuite,
  siInstagram,
  siKick,
  siLemmy,
  siListmonk,
  siMastodon,
  siMeetup,
  siMedium,
  siMewe,
  siNewgrounds,
  siNotion,
  siPandora,
  siPinterest,
  siPostiz,
  siProducthunt,
  siQuora,
  siReddit,
  siSnapchat,
  siResend,
  siSpotify,
  siSteam,
  siSubstack,
  siTelegram,
  siThreads,
  siTidal,
  siTiktok,
  siTumblr,
  siTwitch,
  siVk,
  siWhatsapp,
  siWordpress,
  siX,
  siYcombinator,
  siLemonsqueezy,
  siItchdotio,
  siIndiehackers,
  siYoutube,
  siYoutubemusic,
} from 'simple-icons';

type BrandSpec = {
  path?: string;
  // Multi-color official SVG paths (used for icons like Slack and Google Business Profile).
  paths?: readonly { d: string; fill: string }[];
  hex: string;
  viewBox?: string;
  darkMono?: boolean;
  // Official brand image (favicon or app icon from the brand site) when no vector is bundled.
  src?: string;
  icon?: 'plug';
  letter?: string;
};

// Official brand SVGs for platforms not bundled in simple-icons (or trademark-omitted).
const CUSTOM_BRANDS: Record<string, BrandSpec> = {
  LinkedIn: {
    hex: '0A66C2',
    path: 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C0 .774 23.2 0 22.222 0h.003z',
  },
  // Official 4-color Slack octothorpe for crisp contrast on dark and light themes.
  Slack: {
    hex: 'E01E5A',
    paths: [
      {
        fill: '#E01E5A',
        d: 'M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zm1.271 0a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z',
      },
      {
        fill: '#36C5F0',
        d: 'M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zm0 1.271a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z',
      },
      {
        fill: '#2EB67D',
        d: 'M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zm-1.268 0a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z',
      },
      {
        fill: '#ECB22E',
        d: 'M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zm0-1.268a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z',
      },
    ],
  },
  // Official 4-color Google G mark for high contrast on dark and light themes.
  GoogleBusinessProfile: {
    hex: '4285F4',
    paths: [
      {
        fill: '#EA4335',
        d: 'M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z',
      },
      {
        fill: '#4285F4',
        d: 'M23.7 12.27c0-.76-.07-1.49-.19-2.19H12.48v4.15h6.31c-.27 1.46-1.1 2.7-2.34 3.53v2.93h3.79c2.22-2.04 3.46-5.05 3.46-8.42z',
      },
      {
        fill: '#34A853',
        d: 'M12.48 24c3.16 0 5.81-1.05 7.75-2.84l-3.79-2.93c-1.05.7-2.39 1.12-3.96 1.12-3.05 0-5.63-2.06-6.55-4.82H2.02v3.02C3.95 21.38 7.91 24 12.48 24z',
      },
      {
        fill: '#FBBC05',
        d: 'M5.93 14.53a7.17 7.17 0 0 1 0-4.59V6.92H2.02a12.01 12.01 0 0 0 0 10.63l3.91-3.02z',
      },
    ],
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
    src: '/brands/luma.png',
    hex: 'FF5C8D',
  },
  Skool: {
    src: '/brands/skool.png',
    hex: 'F8C630',
  },
  MySkool: {
    // Official MySkool mark from https://myskool.xyz/icon.svg (checked 2026-12-31). Distinct from Skool.
    src: '/brands/myskool.svg',
    hex: '263397',
  },
  Whop: {
    // Official Whop app icon from https://whop.com/apple-icon.png (checked 2026-12-30).
    src: '/brands/whop.png',
    hex: 'FA4616',
  },
  Nostr: {
    // Official Nostr mark from https://nostr.com (checked 2026-12-31).
    src: '/brands/nostr.png',
    hex: '8E30EB',
  },
  Moltbook: {
    src: '/brands/moltbook.png',
    hex: 'F97316',
  },
  Typefully: {
    src: '/brands/typefully.png',
    hex: '0E8BF1',
  },
  Postly: {
    src: '/brands/postly.png',
    hex: '2563EB',
  },
  Composio: {
    src: '/brands/composio.svg',
    hex: '4F46E5',
  },
  Beehiiv: {
    // Official beehiiv favicon from https://beehiiv.com (checked 2026-12-30).
    src: '/brands/beehiiv.png',
    hex: '7C5CFF',
  },
  Kit: {
    // Official Kit favicon from https://app.kit.com/favicon.ico (checked 2026-12-30).
    src: '/brands/kit.png',
    hex: '1E1E1E',
  },
  Restream: {
    // Official Restream vector mark from https://developers.restream.io/restream-logo-light.svg (checked 2026-12-31).
    src: '/brands/restream.svg',
    hex: '286CFA',
  },
  ONCE: {
    src: '/brands/once.png',
    hex: '111113',
    darkMono: true,
  },
  Partiful: {
    // Official Partiful apple-touch icon from https://partiful.com (checked 2026-12-31).
    src: '/brands/partiful.png',
    hex: '7C5CFF',
  },
  Poki: {
    // Official Poki app icon from https://poki.com (checked 2026-12-31).
    src: '/brands/poki.png',
    hex: 'F5C518',
  },
  CrazyGames: {
    // Official CrazyGames favicon from https://imgs.crazygames.com (checked 2026-12-31).
    src: '/brands/crazygames.png',
    hex: '7B5CFA',
  },
  Transistor: {
    // Official Transistor favicon from https://transistor.fm (checked 2026-12-31).
    src: '/brands/transistor.png',
    hex: '3C5BFF',
  },
  Buzzsprout: {
    // Official Buzzsprout favicon from https://www.buzzsprout.com (checked 2026-12-31).
    src: '/brands/buzzsprout.png',
    hex: 'F36C21',
  },
  Livepush: {
    // Official Livepush favicon from https://livepush.io (checked 2026-12-31).
    src: '/brands/livepush.png',
    hex: 'FF4D4D',
  },
  dailydev: {
    // Official daily.dev apple-touch-icon from https://daily.dev (checked 2026-12-31). siDailydotdev is magenta, not white.
    src: '/brands/dailydev.png',
    hex: 'CE3DF3',
  },
  GameShipper: {
    // Official GameShipper mark from https://gameshipper.com (checked 2026-12-31).
    src: '/brands/gameshipper.svg',
    hex: '7C3AED',
  },
  GamePush: {
    // Official GamePush mark from https://gamepush.com (checked 2026-12-31).
    src: '/brands/gamepush.png',
    hex: '0EA5E9',
  },
  Deskifier: {
    // Official Deskifier mark from https://deskifier.com (checked 2026-12-31).
    src: '/brands/deskifier.svg',
    hex: '6B7280',
  },
  Native: {
    hex: 'A1A1AA',
    letter: 'N',
  },
  Manual: {
    hex: 'A1A1AA',
    letter: 'M',
  },
  OpenPublisher: {
    hex: '2E9EFF',
    letter: 'OP',
  },
  BringYourOwnMcp: {
    hex: 'A1A1AA',
    icon: 'plug',
  },
};

function fromSi(
  icon: { path: string; hex: string },
  darkMono?: boolean,
): BrandSpec {
  return {
    path: icon.path,
    hex: icon.hex,
    darkMono: darkMono ?? isDarkHex(icon.hex),
  };
}

function isDarkHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return luma < 0.2;
}

const CHANNEL_BRANDS: Record<string, BrandSpec> = {
  X: fromSi(siX, true),
  LinkedIn: CUSTOM_BRANDS.LinkedIn,
  Threads: fromSi(siThreads, true),
  Bluesky: fromSi(siBluesky),
  Instagram: fromSi(siInstagram),
  Facebook: fromSi(siFacebook),
  Mastodon: fromSi(siMastodon),
  TikTok: fromSi(siTiktok, true),
  YouTube: fromSi(siYoutube),
  Devto: fromSi(siDevdotto, true),
  Substack: fromSi(siSubstack),
  Pinterest: fromSi(siPinterest),
  GoogleBusinessProfile: CUSTOM_BRANDS.GoogleBusinessProfile,
  Telegram: fromSi(siTelegram),
  WhatsApp: fromSi(siWhatsapp),
  Snapchat: fromSi(siSnapchat),
  WordPress: fromSi(siWordpress),
  Ghost: fromSi(siGhost, true),
  Hashnode: fromSi(siHashnode),
  Blogger: fromSi(siBlogger),
  Email: fromSi(siGmail),
  Reddit: fromSi(siReddit),
  Medium: fromSi(siMedium, true),
  Discord: fromSi(siDiscord),
  Slack: CUSTOM_BRANDS.Slack,
  Twitch: fromSi(siTwitch),
  LumaEventPage: CUSTOM_BRANDS.LumaEventPage,
  Eventbrite: CUSTOM_BRANDS.Eventbrite,
  GumroadStorefront: fromSi(siGumroad),
  GitHubReleases: fromSi(siGithub, true),
  Skool: CUSTOM_BRANDS.Skool,
  Spotify: fromSi(siSpotify),
  AppleMusic: fromSi(siApplemusic),
  YouTubeMusic: fromSi(siYoutubemusic),
  AmazonMusic: CUSTOM_BRANDS.AmazonMusic,
  Tidal: fromSi(siTidal, true),
  Deezer: fromSi(siDeezer),
  Pandora: fromSi(siPandora),
  Tumblr: fromSi(siTumblr, true),
  VK: fromSi(siVk),
  MeWe: fromSi(siMewe),
  Lemmy: fromSi(siLemmy, true),
  Whop: CUSTOM_BRANDS.Whop,
  Farcaster: fromSi(siFarcaster),
  Nostr: CUSTOM_BRANDS.Nostr,
  Kick: fromSi(siKick),
  Dribbble: fromSi(siDribbble),
  Listmonk: fromSi(siListmonk),
  Moltbook: CUSTOM_BRANDS.Moltbook,
  ProductHunt: fromSi(siProducthunt),
  dailydev: CUSTOM_BRANDS.dailydev,
  Quora: fromSi(siQuora),
  HackerNews: fromSi(siYcombinator),
  LemonSqueezy: fromSi(siLemonsqueezy),
  itchio: fromSi(siItchdotio),
  Steam: fromSi(siSteam, true),
  IndieHackers: fromSi(siIndiehackers),
  beehiiv: CUSTOM_BRANDS.Beehiiv,
  Kit: CUSTOM_BRANDS.Kit,
  Restream: CUSTOM_BRANDS.Restream,
  Meetup: fromSi(siMeetup),
  Partiful: CUSTOM_BRANDS.Partiful,
  ApplePodcasts: fromSi(siApplepodcasts),
  CrazyGames: CUSTOM_BRANDS.CrazyGames,
  Poki: CUSTOM_BRANDS.Poki,
  Newgrounds: fromSi(siNewgrounds),
  EpicGames: fromSi(siEpicgames, true),
};

const PROVIDER_BRANDS: Record<string, BrandSpec> = {
  upload_post: { src: '/brands/upload-post.png', hex: '4F46E5' },
  zernio: { src: '/brands/zernio.png', hex: 'FF3B1F' },
  native_zernio: { src: '/brands/zernio.png', hex: 'FF3B1F' },
  buffer: { src: '/brands/buffer.png', hex: '231F20', darkMono: true },
  metricool: { src: '/brands/metricool.svg', hex: '6C2BD9' },
  gameshipper: CUSTOM_BRANDS.GameShipper,
  gamepush: CUSTOM_BRANDS.GamePush,
  deskifier: CUSTOM_BRANDS.Deskifier,
  open_publisher_events: CUSTOM_BRANDS.OpenPublisher,
  typefully: CUSTOM_BRANDS.Typefully,
  postly: CUSTOM_BRANDS.Postly,
  composio: CUSTOM_BRANDS.Composio,
  postiz: fromSi(siPostiz),
  notion: fromSi(siNotion, true),
  resend_email: fromSi(siResend, true),
  gumroad: fromSi(siGumroad),
  github: fromSi(siGithub, true),
  luma: CUSTOM_BRANDS.LumaEventPage,
  restream: CUSTOM_BRANDS.Restream,
  skool: CUSTOM_BRANDS.MySkool,
  myskool: CUSTOM_BRANDS.MySkool,
  once: CUSTOM_BRANDS.ONCE,
  native_x: CHANNEL_BRANDS.X,
  native_linkedin: CHANNEL_BRANDS.LinkedIn,
  native_threads: CHANNEL_BRANDS.Threads,
  native_telegram: CHANNEL_BRANDS.Telegram,
  native_bluesky: CHANNEL_BRANDS.Bluesky,
  native_mastodon: CHANNEL_BRANDS.Mastodon,
  native_devto: CHANNEL_BRANDS.Devto,
  native_hashnode: CHANNEL_BRANDS.Hashnode,
  native_medium: CHANNEL_BRANDS.Medium,
  native_ghost: CHANNEL_BRANDS.Ghost,
  native_substack: CHANNEL_BRANDS.Substack,
  native_producthunt: CHANNEL_BRANDS.ProductHunt,
  native_hackernews: CHANNEL_BRANDS.HackerNews,
  native_dailydev: CUSTOM_BRANDS.dailydev,
  native: CUSTOM_BRANDS.Native,
  transistor: CUSTOM_BRANDS.Transistor,
  buzzsprout: CUSTOM_BRANDS.Buzzsprout,
  livepush: CUSTOM_BRANDS.Livepush,
  hootsuite: fromSi(siHootsuite),
  bring_your_own_mcp: CUSTOM_BRANDS.BringYourOwnMcp,
  manual_handoff: CUSTOM_BRANDS.Manual,
  resend: fromSi(siResend, true),
  composio_reddit: CHANNEL_BRANDS.Reddit,
  composio_linkedin: CHANNEL_BRANDS.LinkedIn,
  composio_telegram: CHANNEL_BRANDS.Telegram,
  composio_discord: CHANNEL_BRANDS.Discord,
  composio_youtube: CHANNEL_BRANDS.YouTube,
  composio_eventbrite: CHANNEL_BRANDS.Eventbrite,
};

function specForChannel(id: string): BrandSpec | undefined {
  if (Object.hasOwn(CHANNEL_BRANDS, id)) return CHANNEL_BRANDS[id];
  const lower = id.toLowerCase();
  for (const [key, spec] of Object.entries(CHANNEL_BRANDS)) {
    if (key.toLowerCase() === lower) return spec;
  }
  return PROVIDER_BRANDS[lower];
}

function renderSpec(
  spec: BrandSpec,
  size: number,
  monochrome: boolean,
  className: string | undefined,
  dataId: string,
) {
  const pad = Math.max(2, Math.round(size * 0.18));
  const framed =
    'op-brand-logo is-framed' +
    (monochrome ? ' is-mono' : '') +
    (spec.darkMono ? ' is-dark-mono' : '') +
    (spec.letter ? ' has-letter' : '') +
    (className ? ' ' + className : '');
  return (
    <span
      className={framed}
      data-brand-logo={dataId}
      style={{
        width: size,
        height: size,
        boxSizing: 'border-box',
        padding: pad,
        ...(monochrome ? {} : { color: '#' + spec.hex }),
      }}
      aria-hidden="true"
    >
      {spec.src ? (
        <span
          className="op-brand-logo-img"
          style={{
            backgroundImage: 'url(' + JSON.stringify(spec.src) + ')',
          }}
        />
      ) : spec.icon === 'plug' ? (
        <Plug size={Math.max(10, Math.round(size * 0.62))} strokeWidth={2} />
      ) : spec.letter ? (
        <span className="op-brand-logo-letter">{spec.letter}</span>
      ) : spec.paths ? (
        <svg
          width="100%"
          height="100%"
          viewBox={spec.viewBox ?? '0 0 24 24'}
          focusable="false"
        >
          {spec.paths.map((item, idx) => (
            <path key={idx} d={item.d} fill={monochrome ? 'currentColor' : item.fill} />
          ))}
        </svg>
      ) : (
        <svg
          width="100%"
          height="100%"
          viewBox={spec.viewBox ?? '0 0 24 24'}
          fill="currentColor"
          focusable="false"
        >
          <path d={spec.path} />
        </svg>
      )}
    </span>
  );
}

function FallbackLogo({
  id,
  size,
  className,
}: {
  id: string;
  size: number;
  className?: string;
}) {
  return (
    <span
      className={'op-brand-logo is-framed is-mono has-letter' + (className ? ' ' + className : '')}
      data-brand-logo={id}
      data-brand-fallback="true"
      style={{ width: size, height: size, boxSizing: 'border-box', padding: Math.max(2, Math.round(size * 0.18)) }}
      aria-hidden="true"
    >
      <span className="op-brand-logo-letter">{id.charAt(0).toUpperCase()}</span>
    </span>
  );
}

export function ChannelLogo({
  id,
  size = 18,
  monochrome = false,
  className,
}: {
  id: string;
  size?: number;
  monochrome?: boolean;
  className?: string;
}) {
  const spec = specForChannel(id);
  if (!spec) return <FallbackLogo id={id} size={size} className={className} />;
  return renderSpec(spec, size, monochrome, className, id);
}

export function ProviderLogo({
  id,
  size = 18,
  monochrome = false,
  className,
}: {
  id: string;
  size?: number;
  monochrome?: boolean;
  className?: string;
}) {
  const normalized = id.toLowerCase();
  const spec =
    PROVIDER_BRANDS[normalized] ??
    specForChannel(id) ??
    (normalized.startsWith('composio')
      ? CUSTOM_BRANDS.Composio
      : normalized.startsWith('native_')
        ? specForChannel(normalized.slice('native_'.length))
        : undefined);
  if (!spec) return <FallbackLogo id={id} size={size} className={className} />;
  return renderSpec(spec, size, monochrome, className, id);
}

export function hasRealChannelLogo(id: string): boolean {
  return Boolean(specForChannel(id));
}
