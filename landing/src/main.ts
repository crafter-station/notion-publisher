import '@fontsource-variable/inter/wght.css';
import './styles.css';

type Family = {
  id: string;
  hint: string;
  source: { kicker: string; title: string; body: string; meta: string };
  fans: { channel: string; body: string; kind: 'post' | 'reel' | 'launch' | 'event' }[];
};

const families: Family[] = [
  {
    id: 'x',
    hint: 'Primary X, five native copies',
    source: {
      kicker: 'Primary · X',
      title: 'Shipping the local studio',
      body: 'One draft. Native copies for every channel you actually use. Synced tabs stay in lockstep until you unsync them.',
      meta: '214 · draft',
    },
    fans: [
      { channel: 'LinkedIn', kind: 'post', body: 'A longer professional take. Native line length, no thread split.' },
      { channel: 'Threads', kind: 'post', body: 'Shorter, conversational, same idea.' },
      { channel: 'Bluesky', kind: 'post', body: 'The skeet, with a link back to the long form.' },
      { channel: 'Mastodon', kind: 'post', body: 'Federated copy. Content warning if you set one.' },
      { channel: 'Substack', kind: 'post', body: 'The note that points at the essay.' },
    ],
  },
  {
    id: 'daily',
    hint: 'daily.dev to Dev.to, Lemmy, Reddit, Hashnode',
    source: {
      kicker: 'Primary · daily.dev',
      title: 'A squad post that earns the cascade',
      body: 'Written for developers first. Open Publisher rewrites it for the rest of the OSS belt.',
      meta: 'squad · DistilledBrew',
    },
    fans: [
      { channel: 'Dev.to', kind: 'post', body: 'Full article structure, tags, canonical URL.' },
      { channel: 'Lemmy', kind: 'post', body: 'Community post, title plus body, no tracking pixels.' },
      { channel: 'Reddit', kind: 'post', body: 'Chosen subreddits, title within the cap, self-text.' },
      { channel: 'Hashnode', kind: 'post', body: 'Publication-ready markdown, same canonical.' },
      { channel: 'Hacker News', kind: 'post', body: 'Title plus URL. Comment drafted, not auto-posted.' },
    ],
  },
  {
    id: 'reel',
    hint: 'IG reel to Shorts, Reels, TikTok, Spotlight, Pinterest',
    source: {
      kicker: 'Primary · Instagram',
      title: 'Vertical, then everywhere vertical lives',
      body: 'One reel. Native captions and safe-area previews per destination, including Snapchat Spotlight via Zernio.',
      meta: '9:16 · 18s',
    },
    fans: [
      { channel: 'YouTube', kind: 'reel', body: 'Shorts title, description, end screen left empty.' },
      { channel: 'Facebook', kind: 'reel', body: 'Reels copy, no hashtag stuffing.' },
      { channel: 'TikTok', kind: 'reel', body: 'On-screen caption rewritten for the cut.' },
      { channel: 'Snapchat', kind: 'reel', body: 'Spotlight via Zernio. Same file, native overlay.' },
      { channel: 'Pinterest', kind: 'reel', body: 'Idea Pin, title as a search phrase.' },
    ],
  },
  {
    id: 'launch',
    hint: 'Launch to Product Hunt, Gumroad, Whop, Skool, GitHub',
    source: {
      kicker: 'Primary · Launch',
      title: 'Ship the page, then the storefronts',
      body: 'One launch brief becomes the listing, the repo release, and the community post.',
      meta: 'product · dry-run',
    },
    fans: [
      { channel: 'Product Hunt', kind: 'launch', body: 'Tagline, first comment, maker comment queued.' },
      { channel: 'Gumroad', kind: 'launch', body: 'Storefront description from the same brief.' },
      { channel: 'Whop', kind: 'launch', body: 'Offer page copy, native fields only.' },
      { channel: 'Skool', kind: 'launch', body: 'Classroom post via MySkool.' },
      { channel: 'GitHub Releases', kind: 'launch', body: 'Release notes from the changelog section.' },
    ],
  },
  {
    id: 'event',
    hint: 'Event to Luma, Eventbrite, Meetup, Partiful',
    source: {
      kicker: 'Primary · Event',
      title: 'One night, four calendars',
      body: 'Title, time, and place written once. Each provider gets the fields it actually accepts.',
      meta: 'Lima · 19:00',
    },
    fans: [
      { channel: 'Luma', kind: 'event', body: 'Native event page, hosts, and calendar invite.' },
      { channel: 'Eventbrite', kind: 'event', body: 'Ticket copy and venue fields.' },
      { channel: 'Meetup', kind: 'event', body: 'Group event, description within the cap.' },
      { channel: 'Partiful', kind: 'event', body: 'Invite page, same time, fewer fields.' },
    ],
  },
];

const sourceEl = document.getElementById('cascade-source');
const fansEl = document.getElementById('cascade-fans');
const hintEl = document.getElementById('cascade-hint');
const stageEl = document.querySelector('.stage');

function renderFamily(family: Family) {
  if (!sourceEl || !fansEl || !hintEl || !stageEl) return;
  stageEl.setAttribute('data-family', family.id);
  hintEl.textContent = family.hint;
  sourceEl.innerHTML = `
    <p class="kicker">${family.source.kicker}</p>
    <p class="source-title">${family.source.title}</p>
    <p>${family.source.body}</p>
    <p class="source-meta">${family.source.meta}</p>
  `;
  fansEl.replaceChildren();
  for (const fan of family.fans) {
    const li = document.createElement('li');
    li.className = `fan ${fan.kind}`;
    const glyph = fan.channel.replace(/[^A-Za-z0-9]/g, '').slice(0, 1) || '?';
    li.innerHTML =
      fan.kind === 'reel'
        ? `<span class="frame" aria-hidden="true"></span><div><p class="fan-title">${fan.channel}</p><p>${fan.body}</p></div>`
        : `<span class="glyph" aria-hidden="true">${glyph}</span><div><p class="fan-title">${fan.channel}</p><p>${fan.body}</p></div>`;
    fansEl.append(li);
  }
}

const tabButtons = [...document.querySelectorAll<HTMLButtonElement>('.family-tabs button')];
let familyIndex = 0;
let timer = 0;

function selectFamily(id: string) {
  const next = families.find((item) => item.id === id) ?? families[0];
  familyIndex = families.indexOf(next);
  renderFamily(next);
  for (const button of tabButtons) {
    button.setAttribute('aria-selected', String(button.dataset.family === next.id));
  }
}

function startCycle() {
  window.clearInterval(timer);
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  timer = window.setInterval(() => {
    familyIndex = (familyIndex + 1) % families.length;
    selectFamily(families[familyIndex].id);
  }, 7000);
}

for (const button of tabButtons) {
  button.addEventListener('click', () => {
    selectFamily(button.dataset.family ?? 'x');
    startCycle();
  });
}

selectFamily('x');
startCycle();
document.querySelector('.stage')?.addEventListener('mouseenter', () => window.clearInterval(timer));
document.querySelector('.stage')?.addEventListener('mouseleave', startCycle);

const nav = document.querySelector('.nav');
const onScroll = () => nav?.classList.toggle('is-stuck', window.scrollY > 8);
onScroll();
window.addEventListener('scroll', onScroll, { passive: true });

const providerButtons = [...document.querySelectorAll<HTMLButtonElement>('#provider-list .chip')];
const channelButtons = [...document.querySelectorAll<HTMLButtonElement>('#channel-groups .channel')];
const status = document.getElementById('map-status');
const visibleCount = document.getElementById('channel-visible');
const totalChannels = channelButtons.length;

function setMap(providerLabel: string | null, channelId: string | null) {
  let hits = 0;
  for (const channel of channelButtons) {
    const providers = (channel.dataset.providers ?? '').split(',').filter(Boolean);
    const matchProvider = providerLabel ? providers.includes(providerLabel) : true;
    const matchChannel = channelId ? channel.dataset.channel === channelId : true;
    const hit = matchProvider && matchChannel;
    channel.classList.toggle('is-hit', Boolean((providerLabel || channelId) && hit));
    channel.classList.toggle('is-dim', Boolean((providerLabel || channelId) && !hit));
    channel.setAttribute('aria-pressed', String(Boolean(channelId && channel.dataset.channel === channelId)));
    if (hit) hits += 1;
  }
  for (const provider of providerButtons) {
    provider.setAttribute('aria-pressed', String(provider.dataset.label === providerLabel));
  }
  if (visibleCount) visibleCount.textContent = String(providerLabel || channelId ? hits : totalChannels);
  if (status) {
    if (providerLabel) status.textContent = `${providerLabel} reaches ${hits} channel${hits === 1 ? '' : 's'}.`;
    else if (channelId) {
      const name = channelButtons.find((item) => item.dataset.channel === channelId)?.querySelector('.channel-name')
        ?.textContent;
      const via = channelButtons.find((item) => item.dataset.channel === channelId)?.dataset.providers;
      status.textContent = `${name ?? channelId} via ${via || 'manual handoff'}.`;
    } else status.textContent = `Showing all ${totalChannels} channels.`;
  }
}

for (const button of providerButtons) {
  button.addEventListener('click', () => {
    const already = button.getAttribute('aria-pressed') === 'true';
    setMap(already ? null : button.dataset.label ?? null, null);
  });
}

for (const button of channelButtons) {
  button.addEventListener('click', () => {
    const already = button.getAttribute('aria-pressed') === 'true';
    setMap(null, already ? null : button.dataset.channel ?? null);
  });
}

const form = document.getElementById('waitlist-form') as HTMLFormElement | null;
const email = document.getElementById('waitlist-email') as HTMLInputElement | null;
const note = document.getElementById('waitlist-note');

try {
  const saved = localStorage.getItem('open-publisher-waitlist');
  if (saved && note) {
    note.textContent = `Already saved on this device: ${saved}`;
    note.classList.add('ok');
  }
} catch {
  /* private mode */
}

form?.addEventListener('submit', (event) => {
  event.preventDefault();
  const value = email?.value.trim() ?? '';
  if (!value || !email?.validity.valid) {
    email?.focus();
    return;
  }
  try {
    localStorage.setItem('open-publisher-waitlist', value);
  } catch {
    /* ignore quota */
  }
  if (note) {
    note.textContent = 'Saved on this device. We do not send this anywhere.';
    note.classList.add('ok');
  }
  form.reset();
});
