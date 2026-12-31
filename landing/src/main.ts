import '@fontsource-variable/inter/wght.css';
import './styles.css';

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
