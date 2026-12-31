// Run 29: format matrix data, TheVeller Facebook via Postly. Dry-run only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../lib/formats.ts', import.meta.url), 'utf8');
for (const ch of ['X', 'YouTube', 'Instagram', 'TikTok', 'LinkedIn', 'Bluesky', 'Threads', 'Mastodon', 'Facebook', 'Reddit', 'Devto', 'dailydev', 'Pinterest']) assert(src.includes("channel: '" + ch + "'"), ch + ' in matrix');
assert(src.includes("'no hallado'"), 'unknown limits marked no hallado');
const urls = [...src.matchAll(/'(https:\/\/[^']+)'/g)].flatMap((m) => m[1].split(' and '));
assert(urls.length >= 6, 'official source urls present');
const officialPrefixes = ["https://docs.x.com/", "https://support.google.com/", "https://developers.facebook.com/", "https://docs.joinmastodon.org/", "https://developers.forem.com/", "https://developers.pinterest.com/", "https://developers.google.com/", "https://developers.tiktok.com/", "https://www.linkedin.com/", "https://github.com/bluesky-social/", "https://web.archive.org/web/2026/https://help.x.com/", "https://core.telegram.org/", "https://docs.discord.com/", "https://github.com/farcasterxyz/", "https://docs.slack.dev/", "https://developers.facebook.com/documentation/", "https://learn.microsoft.com/", "https://support.reddithelp.com/", "https://github.com/reddit-archive/reddit/", "https://github.com/forem/forem/", "https://help.x.com/", "https://www.facebook.com/business/help/", "https://docs.daily.dev/public-api/", "https://api.daily.dev/public/v1/", "https://docs.daily.dev/growing-your-squad/", "https://www.reddit.com/dev/api", "https://help.instagram.com/", "https://www.facebook.com/help/", "https://artists.amazonmusic.com/", "https://artists.apple.com/", "https://business.quora.com/", "https://creatorsupport.deezer.com/", "https://delivery.pandora.com/", "https://dev.twitch.tv/", "https://dev.vk.com/", "https://developer.dribbble.com/", "https://developer.wordpress.org/", "https://developers.beehiiv.com/", "https://developers.kit.com/", "https://docs.ghost.org/", "https://docs.github.com/", "https://docs.kick.com/", "https://docs.lemonsqueezy.com/", "https://docs.luma.com/", "https://docs.whop.com/", "https://ghost.org/", "https://github.com/Hashnode/", "https://github.com/LemmyNet/", "https://github.com/Medium/", "https://github.com/nostr-protocol/", "https://gumroad.com/", "https://help.luma.com/", "https://help.medium.com/", "https://help.quora.com/", "https://help.skool.com/", "https://help.tumblr.com/", "https://itch.io/", "https://listmonk.app/", "https://myskool.xyz/", "https://news.ycombinator.com/", "https://partner.steamgames.com/", "https://slack.com/", "https://support.mewe.com/", "https://support.spotify.com/", "https://support.substack.com/", "https://support.tidal.com/", "https://wordpress.com/", "https://www.eventbrite.com/", "https://www.indiehackers.com/", "https://www.producthunt.com/", "https://www.tumblr.com/", "https://postiz.com", "https://www.moltbook.com/", "https://www.meetup.com/", "https://partiful.com/", "https://transistor.fm/", "https://docs.gamepush.com/", "https://www.deskifier.com/", "https://developers.snap.com/", "https://docs.zernio.com/"];
const consensusPrefixes = ["https://help.hootsuite.com/", "https://help.later.com/", "https://support.sproutsocial.com/", "https://support.buffer.com/", "https://developers.buffer.com/", "https://help.metricool.com/", "https://postboost.co/", "https://support.typefully.com/", "https://docs.postiz.com/", "https://github.com/ncipollo/", "https://github.com/skypilot-org/", "https://raw.githubusercontent.com/akira-toriyama/", "https://sproutsocial.com/"];
assert(urls.every((u) => officialPrefixes.some((prefix) => u.startsWith(prefix)) || consensusPrefixes.some((prefix) => u.startsWith(prefix))), 'sources are official or consensus');

assert(src.includes('chars: 25000'), 'X long post limit');
assert(src.includes('Broadcast title max 100 characters; description max 5,000 characters.'), 'YouTube live limits');
const catalogSource = readFileSync(new URL('../lib/channels.ts', import.meta.url), 'utf8');
const catalogNames = [...catalogSource.matchAll(/^\s+name: '([^']+)',\n\s+category:/gm)].map((m) => m[1]);
const catalogIds = catalogNames.map((name) => name === 'X / Twitter' ? 'X' : name.replace(/[^a-zA-Z0-9_-]/g, ''));
const matrixIds = [...src.matchAll(/channel: '([^']+)'/g)].map((m) => m[1]);
assert.ok(catalogIds.length > 0, 'channel catalog is readable');
assert.equal(new Set(matrixIds).size, matrixIds.length, 'matrix channels are unique');
assert.deepEqual([...matrixIds].sort(), [...catalogIds].sort(), 'matrix covers every catalog channel');
const docs = readFileSync(new URL('../../docs/open-publisher/FORMATS.md', import.meta.url), 'utf8');
const docLines = docs.split('\n');
for (const [ch, chars, source] of [
  ['Telegram', 4096, 'https://core.telegram.org/bots/api#sendmessage'],
  ['Discord', 2000, 'https://docs.discord.com/developers/resources/message'],
  ['WhatsApp', 4096, 'https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/text-messages'],
  ['Slack', 40000, 'https://docs.slack.dev/reference/methods/chat.postMessage/'],
]) {
  const block = src.split("channel: '" + ch + "'")[1].split('\n  },')[0];
  assert.ok(block.includes('chars: ' + chars) && block.includes(source) && block.includes('checked: CHECKED'), ch + ' official limit');
  assert.ok(docLines.some((line) => line.startsWith('| ' + ch + ' |') && line.includes(source)), ch + ' documented');
}
for (const name of catalogNames) {
  const display = name === 'X / Twitter' ? 'X' : name === 'Dev.to' ? 'dev.to' : name;
  assert.ok(docLines.some((line) => line.startsWith('| ' + display + ' |')), display + ' in FORMATS.md');
}
for (const [ch, expected] of [
  ['Reddit', 'chars: 40000'],
  ['Devto', "chars: '800 KB (body bytes)'"],
  ['Instagram', 'chars: 2200'],
]) {
  const block = src.split("channel: '" + ch + "'")[1].split('\n  },')[0];
  assert.ok(block.includes(expected), ch + ' verified length ' + expected);
}
assert.ok(src.split("channel: 'dailydev'")[1].split('\n  },')[0].includes('chars: 20000'), 'daily.dev squad post limit');
assert.ok(docs.includes('## Individual limit sources from run 33'), 'individual limit sources documented');
assert.ok(docs.includes('## Remaining unsourced limits from run 33, rechecked in run 34'), 'remaining searches documented');

assert.ok(src.includes("noteSource: 'https://www.reddit.com/dev/api#POST_api_submit'"), 'Reddit title uses the current Reddit API');
assert.ok(!src.includes('reddit-archive'), 'archived Reddit source replaced');
assert.ok(src.includes("archived: { chars: 'Archived official source."), 'X long post marked archived official');
for (const [ch, expected] of [
  ['Facebook', "media: 'Photo file up to 10 MB (Page Photos API)'"],
  ['LinkedIn', 'chars: 125000'],
  ['YouTube', 'Title max 100 characters'],
  ['Devto', 'Full article title: maximum 128 characters'],
]) {
  const block = src.split("channel: '" + ch + "'")[1].split('\n  },')[0];
  assert.ok(block.includes(expected), ch + ' run 34 limit');
}

const linkedinDocument = src.split("channel: 'LinkedIn'")[1].split(String.fromCharCode(10)).find((line) => line.includes("id: 'document'"));
assert.ok(linkedinDocument && linkedinDocument.includes('chars: 3000') && linkedinDocument.includes('chars: LINKEDIN_POST'), 'LinkedIn document post text');
assert.ok(docs.includes('3,000 (post text)'), 'LinkedIn document post text documented');
const tiktokPhoto = src.split("channel: 'TikTok'")[1].split(String.fromCharCode(10)).find((line) => line.includes("id: 'photo'"));
assert.ok(tiktokPhoto && tiktokPhoto.includes('up to 20 MB per photo') && tiktokPhoto.includes('https://developers.tiktok.com/docs/en/content-posting-api-media-requirements'), 'TikTok photo requirements');
assert.ok(docs.includes('up to 20 MB per photo'), 'TikTok photo requirements documented');

// Run 36: secondary channel limits retain official evidence in data and documentation.
for (const [ch, source, second, display] of [["Substack", "https://support.substack.com/hc/en-us/articles/360038866571-Why-does-it-say-Post-too-long-in-the-post-editor", null, "Substack"], ["Telegram", "https://core.telegram.org/bots/api", "https://core.telegram.org/bots/api", "Telegram"], ["WhatsApp", "https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/media", "https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/media", "WhatsApp"], ["WordPress", "https://wordpress.com/support/accepted-filetypes/", "https://wordpress.com/support/accepted-filetypes/", "WordPress"], ["Ghost", "https://ghost.org/help/media-file-size-limits/", "https://ghost.org/help/media-file-size-limits/", "Ghost"], ["Hashnode", "https://github.com/Hashnode/gql-skill/blob/main/skills/gql-api/references/mutations.md", "https://github.com/Hashnode/gql-skill/blob/main/skills/gql-api/references/mutations.md", "Hashnode"], ["Email", "https://support.google.com/mail/answer/6584?hl=en", "https://support.google.com/mail/answer/6584?hl=en", "Email"], ["Discord", "https://docs.discord.com/developers/reference and https://docs.discord.com/developers/resources/message", "https://docs.discord.com/developers/reference and https://docs.discord.com/developers/resources/message", "Discord"], ["Slack", "https://slack.com/help/articles/201330736-Add-files-to-Slack", "https://slack.com/help/articles/201330736-Add-files-to-Slack", "Slack"], ["Twitch", "https://dev.twitch.tv/docs/api/reference/channels", null, "Twitch"], ["Eventbrite", "https://www.eventbrite.com/platform/docs/create-events", null, "Eventbrite"], ["GumroadStorefront", "https://gumroad.com/help/article/289-file-size-limits-on-gumroad", "https://gumroad.com/help/article/289-file-size-limits-on-gumroad", "Gumroad Storefront"], ["GitHubReleases", "https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases", "https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases", "GitHub Releases"], ["Spotify", "https://support.spotify.com/us/artists/article/cover-art-requirements/", "https://support.spotify.com/us/artists/article/cover-art-requirements/", "Spotify"], ["AppleMusic", "https://artists.apple.com/support/1120-cover-art", "https://artists.apple.com/support/1120-cover-art", "Apple Music"], ["YouTubeMusic", "https://support.google.com/youtube/answer/3506725?hl=en", "https://support.google.com/youtube/answer/3506725?hl=en", "YouTube Music"], ["Deezer", "https://creatorsupport.deezer.com/hc/en-us/articles/5928712530077-How-To-Add-Music-To-Deezer-Through-A-Label", "https://creatorsupport.deezer.com/hc/en-us/articles/5928712530077-How-To-Add-Music-To-Deezer-Through-A-Label", "Deezer"], ["Tumblr", "https://help.tumblr.com/knowledge-base/writing-posts/", "https://help.tumblr.com/knowledge-base/writing-posts/", "Tumblr"], ["VK", "https://dev.vk.com/en/method/wall.post", "https://dev.vk.com/en/method/wall.post", "VK"], ["Lemmy", "https://github.com/LemmyNet/lemmy/blob/main/crates/utils/src/utils/validation.rs", null, "Lemmy"], ["Whop", "https://docs.whop.com/api-reference/products/create-product", null, "Whop"], ["Farcaster", "https://github.com/farcasterxyz/protocol/blob/main/docs/SPECIFICATION.md", "https://github.com/farcasterxyz/protocol/blob/main/docs/SPECIFICATION.md", "Farcaster"], ["ProductHunt", "https://www.producthunt.com/launch/preparing-for-launch", "https://www.producthunt.com/launch/preparing-for-launch", "Product Hunt"], ["itchio", "https://itch.io/docs/creators/html5", "https://itch.io/docs/creators/html5", "itch.io"], ["Steam", "https://partner.steamgames.com/doc/store/page/description", "https://partner.steamgames.com/doc/store/page/description", "Steam"]]) {
  const block = src.split("channel: '" + ch + "'")[1].split(String.fromCharCode(10) + '  },')[0];
  for (const url of [...source.split(' and '), ...(second ? second.split(' and ') : [])]) {
    assert.ok(block.includes(url), ch + ' records ' + url);
    assert.ok(docLines.some((line) => line.startsWith('| ' + display + ' |') && line.includes(url)), ch + ' documents ' + url);
  }
}
{
  const secondary = src.slice(src.indexOf("channel: 'Substack'"), src.indexOf('export function matrixFor'));
  for (const line of secondary.split(String.fromCharCode(10)).filter((l) => l.includes('{ id:'))) {
    assert.ok(/checked: .\d{4}-\d{2}-\d{2}./.test(line) || line.includes('checked: CHECKED') || line.includes('checked: CONSENSUS_CHECKED'), 'secondary format check date');
    assert.ok(line.includes('searched:') || !line.includes('NO_DATA'), 'secondary unknown limits record searched pages');
  }
}
const base = process.env.TEST_BASE_URL || process.env.OPEN_PUBLISHER_TEST_URL || 'http://127.0.0.1:3000';
const login = await fetch(base + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
const headers = { cookie: login.headers.get('set-cookie').split(';')[0], origin: base, 'content-type': 'application/json' };
const brands = (await (await fetch(base + '/api/v1/brands', { headers })).json()).brands;
const veller = brands.find((b) => b.name === 'TheVeller');
assert(veller, 'TheVeller seeded');
const fb = veller.routes.find((r) => r.channel === 'Facebook');
assert(fb && fb.provider === 'postly' && fb.envVarName === 'POSTLY_API_KEY', 'TheVeller Facebook routes to Postly TheVeller');
for (const [ch, n] of [['Threads', 'chars: 500'], ['Mastodon', 'chars: 500'], ['Pinterest', 'chars: 800']]) {
  const block = src.slice(src.indexOf("channel: '" + ch + "'"));
  assert(block.slice(0, 400).includes(n), ch + ' limit ' + n);
}
assert(/channel: 'Facebook'[\s\S]{0,400}chars: 63206/.test(src), 'Facebook chars consensus 63206');
assert(src.includes("limitKinds: { chars: 'consensus' }"), 'consensus limit kinds recorded');
assert(/channel: 'dailydev'[\s\S]{0,300}chars: 20000/.test(src), 'daily.dev chars from the official API specification');
console.log('Format matrix and TheVeller Facebook via Postly passed. Dry-run only.');
