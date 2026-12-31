'use client';
import {
  siApplemusic,
  siApplepodcasts,
  siBlogger,
  siBluesky,
  siDeezer,
  siDevdotto,
  siDiscord,
  siDailydotdev,
  siDribbble,
  siEpicgames,
  siFacebook,
  siFarcaster,
  siGhost,
  siGithub,
  siGmail,
  siGoogle,
  siGumroad,
  siHashnode,
  siInstagram,
  siKick,
  siLemmy,
  siMastodon,
  siMeetup,
  siMedium,
  siMewe,
  siNotion,
  siPandora,
  siPinterest,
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
  hex: string;
  viewBox?: string;
  darkMono?: boolean;
  // Official brand image (favicon or app icon from the brand site) when no vector is bundled.
  src?: string;
  // Dark artwork that needs a light tile to stay visible on dark surfaces.
  tile?: boolean;
};

// Official brand SVGs for platforms not bundled in simple-icons (or trademark-omitted).
const CUSTOM_BRANDS: Record<string, BrandSpec> = {
  LinkedIn: {
    hex: '0A66C2',
    path: 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z',
  },
  Slack: {
    hex: '4A154B',
    path: 'M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zm1.271 0a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313zM8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zm0 1.271a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312zm10.122 2.521a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zm-1.268 0a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312zm-2.523 10.122a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zm0-1.268a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z',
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
    path: 'M12 2c.62 4.95 4.05 8.38 9 9-4.95.62-8.38 4.05-9 9-.62-4.95-4.05-8.38-9-9 4.95-.62 8.38-4.05 9-9z',
  },
  Skool: {
    src: '/brands/skool.png',
    hex: 'F8C630',
    path: 'M12 3L1 9l11 6 9-4.91V17h2V9L12 3zm-7 9.18V16c0 2.21 3.13 4 7 4s7-1.79 7-4v-3.82L12 16l-7-3.82z',
  },
  Whop: {
    // Official Whop app icon from https://whop.com/apple-icon.png (checked 2026-12-30).
    src: '/brands/whop.png',
    tile: true,
    hex: 'FA4616',
  },
  Nostr: {
    hex: '8E30EB',
    path: 'M12 2C7.03 2 3 6.03 3 11v9.5a1.5 1.5 0 0 0 2.46 1.15L8 19.5l2.54 2.15a1.5 1.5 0 0 0 1.92 0L15 19.5l2.54 2.15A1.5 1.5 0 0 0 20 20.5V11c0-4.97-4.03-9-8-9zm-2.5 8.5a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm5 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z',
  },
  Listmonk: {
    hex: '0055D4',
    path: 'M12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9zm0 4a5 5 0 1 1-5 5 5 5 0 0 1 5-5zm0 2.5A2.5 2.5 0 1 0 14.5 12 2.5 2.5 0 0 0 12 9.5z',
  },
  Moltbook: {
    src: '/brands/moltbook.png',
    hex: 'F97316',
    path: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H19a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H6.5A2.5 2.5 0 0 1 4 17.5v-12zm2.5-.5a.5.5 0 0 0-.5.5v10.17c.16-.11.33-.17.5-.17H18V5H6.5zM8 8h8v1.8H8V8zm0 3.2h6v1.8H8v-1.8z',
  },
  Typefully: {
    src: '/brands/typefully.png',
    hex: '0E8BF1',
    path: 'M20.7 3.3c-3.9.2-8.4 2.1-11.5 5.2-2.6 2.6-4.1 5.9-4.5 9.1L3 19.3l1.7 1.7 1.7-1.7c3.2-.4 6.5-1.9 9.1-4.5 3.1-3.1 5-7.6 5.2-11.5zm-6.8 9.9c-1.8 1.8-4.1 3-6.5 3.4l5.4-5.4 1.4 1.4-1.3 1.3c.3-.2.7-.4 1-.7zm2.2-2.3l-2.3-2.3c1.6-1.4 3.5-2.4 5.4-2.8-.4 1.9-1.4 3.8-2.8 5.4l-.3-.3z',
  },
  Postly: {
    src: '/brands/postly.png',
    hex: '2563EB',
    path: 'M4 4h9.5a5.5 5.5 0 0 1 0 11H8v5H4V4zm4 4v3h5.5a1.5 1.5 0 0 0 0-3H8z',
  },
  Composio: {
    src: '/brands/composio.svg',
    hex: '4F46E5',
    path: 'M12 2L3 7v10l9 5 9-5V7l-9-5zm0 2.3L18.6 8 12 11.7 5.4 8 12 4.3zM5 9.9l6 3.3v6.5l-6-3.3V9.9zm14 0v6.5l-6 3.3v-6.5l6-3.3z',
  },
  Postiz: {
    hex: '7C3AED',
    path: 'M3 11.5L20.5 3l-5.2 18-3.6-6.2L3 11.5zm8.9 1.6l2.2 3.8 2.9-10-8.8 4.3 3.7 1.9z',
  },
  Beehiiv: {
    // Official beehiiv favicon from https://beehiiv.com (checked 2026-12-30).
    src: '/brands/beehiiv.png',
    tile: true,
    hex: '7C5CFF',
  },
  Kit: {
    // Official Kit favicon from https://app.kit.com/favicon.ico (checked 2026-12-30).
    src: '/brands/kit.png',
    tile: true,
    hex: '1E1E1E',
  },
  Restream: {
    src: '/brands/restream.png',
    hex: '2563EB',
    path: 'M4 5h10a5 5 0 0 1 2.2 9.48L20 20h-4.4l-3.3-5H8v5H4V5zm4 3.5V12h5.8a1.75 1.75 0 0 0 0-3.5H8z',
  },
  ONCE: {
    src: '/brands/once.png',
    tile: true,
    hex: '111113',
    darkMono: true,
    path: 'M12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9zm0 4a5 5 0 1 1-5 5 5 5 0 0 1 5-5z',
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
  Newgrounds: {
    hex: 'FFC82C',
    path: 'M3 5h18v4H8v2h10v4H8v4H3V5z',
  },
  Transistor: {
    hex: '3C5BFF',
    path: 'M8 4h8v2H8V4zm-2 4h12v12H6V8zm4 3v6h2v-6h-2zm4 0v6h2v-6h-2z',
  },
  Buzzsprout: {
    hex: 'F36C21',
    path: 'M12 3a6 6 0 0 1 6 6c0 4-6 12-6 12S6 13 6 9a6 6 0 0 1 6-6zm0 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  },
  Livepush: {
    hex: 'FF4D4D',
    path: 'M4 10h4v8H4v-8zm6-4h4v12h-4V6zm6 6h4v6h-4v-6zM8 4l8 4-8 4V4z',
  },
  Hootsuite: {
    hex: '143059',
    path: 'M4 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm16 0a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM8 16h8v2H8v-2z',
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
  GoogleBusinessProfile: fromSi(siGoogle),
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
  Listmonk: CUSTOM_BRANDS.Listmonk,
  Moltbook: CUSTOM_BRANDS.Moltbook,
  ProductHunt: fromSi(siProducthunt),
  dailydev: fromSi(siDailydotdev),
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
  Newgrounds: CUSTOM_BRANDS.Newgrounds,
  EpicGames: fromSi(siEpicgames, true),
};

const PROVIDER_BRANDS: Record<string, BrandSpec> = {
  upload_post: { src: '/brands/upload-post.png', hex: '4F46E5', tile: true },
  zernio: { src: '/brands/zernio.png', hex: 'FF3B1F', tile: true },
  native_zernio: { src: '/brands/zernio.png', hex: 'FF3B1F', tile: true },
  buffer: { src: '/brands/buffer.png', hex: '231F20', tile: true },
  metricool: { src: '/brands/metricool.svg', hex: '6C2BD9', tile: true },
  gameshipper: { hex: '7C3AED', path: 'M4 8h16v8a3 3 0 0 1-3 3h-1l-2-2h-4l-2 2H7a3 3 0 0 1-3-3V8zm3 3v2H5v-2h2zm9 0.5a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5z' },
  gamepush: { hex: '0EA5E9', path: 'M12 2l9 5v10l-9 5-9-5V7l9-5zm0 4.2L6.5 9v6L12 17.8 17.5 15V9L12 6.2z' },
  deskifier: { hex: '6B7280', path: 'M3 5h18v11H3V5zm2 2v7h14V7H5zm3 11h8v2H8v-2z' },
  open_publisher_events: { hex: 'F97316', path: 'M7 2h2v2h6V2h2v2h3v18H4V4h3V2zm-1 8v10h12V10H6z' },
  typefully: CUSTOM_BRANDS.Typefully,
  postly: CUSTOM_BRANDS.Postly,
  composio: CUSTOM_BRANDS.Composio,
  postiz: CUSTOM_BRANDS.Postiz,
  notion: fromSi(siNotion, true),
  resend_email: fromSi(siResend, true),
  gumroad: fromSi(siGumroad),
  github: fromSi(siGithub, true),
  luma: CUSTOM_BRANDS.LumaEventPage,
  restream: CUSTOM_BRANDS.Restream,
  skool: CUSTOM_BRANDS.Skool,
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
  native: CUSTOM_BRANDS.Native,
  transistor: CUSTOM_BRANDS.Transistor,
  buzzsprout: CUSTOM_BRANDS.Buzzsprout,
  livepush: CUSTOM_BRANDS.Livepush,
  hootsuite: CUSTOM_BRANDS.Hootsuite,
  bring_your_own_mcp: CHANNEL_BRANDS.ProductHunt,
  manual_handoff: CUSTOM_BRANDS.Manual,
  resend: fromSi(siResend, true),
  composio_reddit: CHANNEL_BRANDS.Reddit,
  composio_linkedin: CHANNEL_BRANDS.LinkedIn,
  composio_telegram: CHANNEL_BRANDS.Telegram,
  composio_discord: CHANNEL_BRANDS.Discord,
  composio_youtube: CHANNEL_BRANDS.YouTube,
  composio_eventbrite: CHANNEL_BRANDS.Eventbrite,
};

function renderSpec(
  spec: BrandSpec,
  size: number,
  monochrome: boolean,
  className: string | undefined,
  dataId: string,
) {
  return (
    <span
      className={
        'op-brand-logo' +
        (monochrome ? ' is-mono' : '') +
        (spec.darkMono ? ' is-dark-mono' : '') +
        (className ? ' ' + className : '')
      }
      data-brand-logo={dataId}
      style={
        monochrome
          ? { width: size, height: size }
          : {
              width: size,
              height: size,
              color: '#' + spec.hex,
            }
      }
      aria-hidden="true"
    >
      {spec.src ? (
        <span
          className={
            'op-brand-logo-img' + (spec.tile ? ' has-tile' : '')
          }
          style={{
            backgroundImage: 'url(' + JSON.stringify(spec.src) + ')',
          }}
        />
      ) : (
        <svg
          width={size}
          height={size}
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
  const spec = CHANNEL_BRANDS[id] ?? PROVIDER_BRANDS[id.toLowerCase()];
  if (!spec) {
    return (
      <span
        className={'op-brand-logo is-mono' + (className ? ' ' + className : '')}
        data-brand-logo={id}
        data-brand-fallback="true"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
          <circle cx="12" cy="12" r="8" />
        </svg>
      </span>
    );
  }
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
    CHANNEL_BRANDS[id] ??
    (normalized.startsWith('composio')
      ? CUSTOM_BRANDS.Composio
      : undefined);
  if (!spec) {
    return (
      <span
        className={'op-brand-logo is-mono' + (className ? ' ' + className : '')}
        data-brand-logo={id}
        data-brand-fallback="true"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
          <circle cx="12" cy="12" r="8" />
        </svg>
      </span>
    );
  }
  return renderSpec(spec, size, monochrome, className, id);
}

export function hasRealChannelLogo(id: string): boolean {
  return Object.hasOwn(CHANNEL_BRANDS, id);
}
