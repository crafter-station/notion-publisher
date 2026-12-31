import { channelCatalog } from '../channels';
import { postizIntegrations } from '../postiz-integrations';
import { ensureBrands, listBrands } from './brands';
import { hashToken } from './context';
import { BUFFER_CHANNELS } from './buffer-adapter';
import { METRICOOL_CHANNELS } from './metricool-adapter';
import { socialAdapter } from './social-adapter-registry';
import {
  DeliveryError,
  setting,
  record,
  identifier,
  jsonRequest,
  postly,
  typefully,
} from './delivery-transport';
import { discoverZernioAccount } from './zernio/accounts';
import { ZERNIO_CREDENTIAL_BASE, ZERNIO_PROVIDER } from './zernio/register';

export type DeliveryTarget = {
  channel: string;
  provider: string;
  brand: string;
  brandId: string;
  account: string;
  instanceId: string;
  envVarName: string;
  accountId: string;
  variant?: string;
  fingerprint?: string;
  error?: string;
  manual?: boolean;
};

const credentials: Record<string, string> = {
  postly: 'POSTLY_API_KEY',
  typefully: 'TYPEFULLY_API_KEY',
  postiz: 'POSTIZ_API_KEY',
  composio_reddit: 'COMPOSIO_API_KEY',
  luma: 'LUMA_API_KEY',
  eventbrite: 'EVENTBRITE_API_TOKEN',
  meetup: 'MEETUP_ACCESS_TOKEN',
  restream: 'RESTREAM_ACCESS_TOKEN',
  native_dailydev: 'DAILY_DEV_TOKEN',
  native_devto: 'DEVTO_API_KEY',
  native_x: 'X_USER_ACCESS_TOKEN',
  native_telegram: 'TELEGRAM_BOT_TOKEN',
  native_mastodon: 'MASTODON_ACCESS_TOKEN',
  skool: 'SKOOL_API_KEY',
  zernio: ZERNIO_CREDENTIAL_BASE,
  buffer: 'BUFFER_API_KEY',
  metricool: 'METRICOOL_API_TOKEN',
};
const defaults: Record<string, string> = {
  X: 'typefully',
  Snapchat: ZERNIO_PROVIDER,
  Threads: 'typefully',
  Bluesky: 'typefully',
  Mastodon: 'typefully',
  Substack: 'typefully',
  LumaEventPage: 'luma',
  Eventbrite: 'eventbrite',
  Meetup: 'meetup',
  Restream: 'restream',
  Reddit: 'composio_reddit',
  dailydev: 'native_dailydev',
  Devto: 'native_devto',
  Skool: 'skool',
};
const manual = new Set([
  'HackerNews',
  'Quora',
  'Partiful',
  'ProductHunt',
  'Email',
]);
const postlyChannels = new Set(
  channelCatalog
    .filter((c) => c.routes.some((r) => r === 'Postly') && !manual.has(c.id))
    .map((c) => c.id),
);

const broadPostlyTargets = new Set([
  ...Array.from(postlyChannels, (id) => id.toLowerCase()),
  'twitter',
  'googlemybusiness',
  'all',
]);

function chooseProvider(channel: string, preferred?: string) {
  if (manual.has(channel)) return 'manual';
  const fallback = Object.hasOwn(defaults, channel)
    ? defaults[channel]
    : postlyChannels.has(channel)
      ? 'postly'
      : postizIntegrations.some(
            (integration) => integration.channelId === channel,
          )
        ? 'postiz'
        : 'manual';
  if (
    !preferred ||
    preferred === 'composio_eventbrite' ||
    preferred === 'open_publisher_events'
  )
    return fallback;
  if (preferred === 'composio' || preferred === 'reddit')
    return 'composio_reddit';
  if (preferred === 'myskool') return 'skool';
  return preferred;
}

function providerBase(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new DeliveryError('Invalid provider base URL.');
  }
  if (
    url.username ||
    url.password ||
    url.hash ||
    url.search ||
    (url.protocol !== 'https:' &&
      !(
        url.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
      ))
  )
    throw new DeliveryError('Invalid provider base URL.');
  return url.href.replace(/\/$/, '');
}

export function configuration(target: DeliveryTarget) {
  const { provider, envVarName, channel } = target;
  if (!Object.hasOwn(credentials, provider))
    throw new DeliveryError('Unsupported provider. Use manual handoff.');
  const base = credentials[provider];
  const suffix = envVarName.slice(base.length);
  if (!envVarName.startsWith(base) || (suffix && !/^_[A-Z0-9_]+$/.test(suffix)))
    throw new DeliveryError('Map this account to a ' + base + ' credential.');
  const key = setting(envVarName);
  const get = (name: string, required = true) =>
    setting(name + suffix, required);
  let scope = '',
    pin = '',
    url = '';
  switch (provider) {
    case 'postly':
      scope = get('POSTLY_WORKSPACE_ID');
      pin = get('POSTLY_' + channel.toUpperCase() + '_ID', false);
      break;
    case 'typefully':
      pin = get('TYPEFULLY_SOCIAL_SET_ID', false);
      break;
    case 'postiz': {
      pin = get('POSTIZ_' + channel.toUpperCase() + '_ID', false);
      const provided =
        get('POSTIZ_BASE_URL', false) || get('POSTIZ_API_BASE_URL', false);
      url = provided
        ? providerBase(provided)
        : 'https://api.postiz.com/public/v1';
      if (!url.endsWith('/public/v1')) url += '/api/public/v1';
      break;
    }
    case 'composio_reddit':
      scope = get('COMPOSIO_USER_ID');
      pin = get('COMPOSIO_REDDIT_CONNECTED_ACCOUNT_ID');
      break;
    case 'native_dailydev':
      scope = get('DAILY_DEV_SQUAD_ID', false);
      break;
    case 'native_telegram':
      scope = get('TELEGRAM_CHAT_ID');
      break;
    case 'native_mastodon':
      url = providerBase(get('MASTODON_BASE_URL'));
      break;
    case 'skool':
      scope = get('SKOOL_GROUP_ID');
      break;
    case 'eventbrite':
      scope = target.accountId || get('EVENTBRITE_ORGANIZATION_ID');
      break;
    case 'meetup':
      scope = target.accountId;
      break;
    case 'metricool':
      scope = get('METRICOOL_USER_ID');
      pin = get('METRICOOL_' + channel.toUpperCase() + '_ID', false);
      break;
    case 'buffer':
      pin = get('BUFFER_' + channel.toUpperCase() + '_ID', false);
      break;
    case 'zernio':
      pin = get('ZERNIO_' + channel.toUpperCase() + '_ID', false);
      break;
  }
  return { key, scope, pin, url, suffix };
}

function exact(rows: Record<string, unknown>[], pin: string, variable: string) {
  const candidates = pin
    ? rows.filter((row) => identifier(row.channel_id ?? row.id) === pin)
    : rows;
  if (!candidates.length)
    throw new DeliveryError('No matching connected account for this channel.');
  if (candidates.length > 1)
    throw new DeliveryError(
      'Multiple accounts. Select an exact account with ' + variable + '.',
    );
  const id = identifier(candidates[0].channel_id ?? candidates[0].id);
  if (!id || id.toLowerCase() === 'all')
    throw new DeliveryError('Invalid provider account ID.');
  return id;
}

async function discover(target: DeliveryTarget, selected?: string) {
  const { channel, provider } = target;
  const config = configuration(target);
  const { key, scope, url, suffix } = config;
  const selection =
    provider === 'typefully' ? selected?.split(':')[0] : selected;
  if (config.pin && selection && selection !== config.pin)
    throw new DeliveryError('Account conflicts with the configured route.');
  const pin = config.pin || selection || '';
  target.fingerprint = await hashToken(JSON.stringify(config));
  if (provider === 'typefully') {
    if (
      !['X', 'LinkedIn', 'Threads', 'Mastodon', 'Bluesky', 'Substack'].includes(
        channel,
      )
    )
      throw new DeliveryError('Unsupported Typefully channel.');
    if (
      selected?.includes(':') &&
      selected !== selection + ':' + channel.toLowerCase()
    )
      throw new DeliveryError('Wrong Typefully network.');
    const variable = 'TYPEFULLY_SOCIAL_SET_ID' + suffix;
    if (config.pin) target.accountId = config.pin;
    else {
      const data = record(
        await jsonRequest(typefully, { Authorization: 'Bearer ' + key }),
      );
      if (
        !Array.isArray(data.results) ||
        data.next ||
        Number(data.count) > data.results.length
      )
        throw new DeliveryError(
          'Select an exact social set with ' + variable + '.',
        );
      target.accountId = exact(data.results.map(record), pin, variable);
    }
    if (!/^[1-9]\d*$/.test(target.accountId))
      throw new DeliveryError('Invalid Typefully social set.');
  } else if (provider === 'postly') {
    if (!postlyChannels.has(channel))
      throw new DeliveryError('Unsupported Postly channel.');
    const data = record(
      await jsonRequest(
        postly + '/workspaces/' + encodeURIComponent(scope) + '/socials',
        { 'X-API-Key': key },
      ),
    );
    const network =
      channel === 'GoogleBusinessProfile'
        ? 'googlemybusiness'
        : channel.toLowerCase();
    const rows = Array.isArray(data.data)
      ? data.data.map(record).filter((row) => {
          const name = String(row.target ?? row.platform)
            .toLowerCase()
            .replace(/^twitter$/, 'x')
            .replaceAll('_', '');
          return (
            name === network &&
            row.connected !== false &&
            row.hidden !== true &&
            !row.audience_group_id &&
            !row.target_type
          );
        })
      : [];
    target.accountId = exact(
      rows,
      pin,
      'POSTLY_' + channel.toUpperCase() + '_ID' + suffix,
    );
    if (broadPostlyTargets.has(target.accountId.toLowerCase()))
      throw new DeliveryError('Postly requires an individual account ID.');
  } else if (provider === 'postiz') {
    const data = await jsonRequest(url + '/integrations', {
      Authorization: key,
    });
    const rows = Array.isArray(data)
      ? data
          .map(record)
          .filter(
            (row) =>
              row.disabled === false &&
              postizIntegrations.some(
                (i) => i.channelId === channel && i.id === row.identifier,
              ),
          )
      : [];
    target.accountId = exact(
      rows,
      pin,
      'POSTIZ_' + channel.toUpperCase() + '_ID' + suffix,
    );
    target.variant = String(
      rows.find((row) => row.id === target.accountId)?.identifier,
    );
  } else if (provider === 'buffer' || provider === 'metricool') {
    const adapter = socialAdapter(provider);
    const supported =
      provider === 'buffer' ? BUFFER_CHANNELS : METRICOOL_CHANNELS;
    if (!adapter || !(supported as readonly string[]).includes(channel))
      throw new DeliveryError('Unsupported ' + provider + ' channel.');
    const discovery = await adapter.discover(
      jsonRequest,
      {
        ['BUFFER_API_KEY' + suffix]: key,
        ['METRICOOL_API_TOKEN' + suffix]: key,
        ['METRICOOL_USER_ID' + suffix]: scope,
        ['METRICOOL_BLOG_ID' + suffix]: setting(
          'METRICOOL_BLOG_ID' + suffix,
          false,
        ),
      },
      suffix,
    );
    if (!discovery.configured)
      throw new DeliveryError('Missing ' + adapter.docs.label + ' credentials.');
    if (discovery.failed)
      throw new DeliveryError(
        adapter.docs.label + ' account lookup failed (HTTP ' + discovery.failed + ').',
      );
    const rows = discovery.accounts
      .filter((account) => account.channel === channel && !account.disabled)
      .map((account) => ({ id: account.id, type: account.type, service: account.service }));
    const variable =
      (provider === 'buffer' ? 'BUFFER_' : 'METRICOOL_') +
      channel.toUpperCase() +
      '_ID' +
      suffix;
    target.accountId = exact(rows, pin, variable);
    const matched = discovery.accounts.find((account) => account.id === target.accountId);
    target.variant = matched?.type ?? matched?.service;
  } else if (provider === 'zernio') {
    await discoverZernioAccount(target, pin || selection, pin, key);
  } else {
    const channelProvider =
      (channel === 'X' && provider === 'native_x') ||
      (channel === 'Telegram' && provider === 'native_telegram') ||
      (channel === 'Mastodon' && provider === 'native_mastodon') ||
      (Object.hasOwn(defaults, channel) && defaults[channel] === provider);
    if (!channelProvider)
      throw new DeliveryError('Provider does not support this channel.');
    if (selection && !config.pin && selection !== scope)
      throw new DeliveryError(
        'The selected account cannot be verified for this provider.',
      );
    target.accountId = pin || scope || target.envVarName;
  }
  target.account += ' (' + target.accountId + ')';
}

export async function resolveTarget(
  db: D1Database,
  workspaceId: string,
  draftId: string | null,
  channel: string,
  provider?: string,
  event?: Record<string, unknown>,
  selectedAccountId?: string,
): Promise<DeliveryTarget> {
  const target: DeliveryTarget = {
    channel,
    provider: chooseProvider(channel, provider),
    brand: 'Unbranded',
    brandId: '',
    account: 'Default',
    instanceId: '',
    envVarName: '',
    accountId: '',
  };
  try {
    if (draftId) {
      await ensureBrands(db, workspaceId);
      const assigned = await db
        .prepare(
          'SELECT brand_id FROM draft_brands WHERE workspace_id=? AND draft_id=?',
        )
        .bind(workspaceId, draftId)
        .first<{ brand_id: string }>();
      if (assigned) {
        const brands = await listBrands(db, workspaceId);
        const brand = brands.find((b) => b.id === assigned.brand_id);
        if (!brand)
          throw new DeliveryError('The assigned brand no longer exists.');
        target.brandId = brand.id;
        target.brand = brand.name;
        if (target.provider !== 'manual') {
          const route = brand.routes.find((r) => r.channel === channel);
          if (!route?.provider || !route.envVarName)
            throw new DeliveryError(
              'No account mapped for ' + brand.name + ' on ' + channel + '.',
            );
          const instance = await db
            .prepare(
              'SELECT brand_id,channels_json FROM provider_instances WHERE workspace_id=? AND id=?',
            )
            .bind(workspaceId, route.instanceId)
            .first<{ brand_id: string | null; channels_json: string }>();
          if (
            !instance ||
            (instance.brand_id && instance.brand_id !== brand.id) ||
            brands.some(
              (b) =>
                b.id !== brand.id &&
                b.routes.some(
                  (r) =>
                    r.instanceId === route.instanceId ||
                    r.envVarName === route.envVarName,
                ),
            )
          )
            throw new DeliveryError('Account belongs to another brand.');
          if (!JSON.parse(instance.channels_json).includes(channel))
            throw new DeliveryError(
              'Channel is not enabled on the mapped account.',
            );
          target.provider = chooseProvider(channel, route.provider);
          target.instanceId = route.instanceId;
          target.account = route.accountLabel;
          target.envVarName = route.envVarName;
          if (
            selectedAccountId &&
            provider &&
            target.provider !== chooseProvider(channel, provider)
          )
            throw new DeliveryError(
              'Selected provider conflicts with the brand route.',
            );
        }
      }
    }
    if (!Object.hasOwn(credentials, target.provider))
      return { ...target, manual: true, account: 'Manual handoff' };
    target.envVarName ||= credentials[target.provider];
    if (target.provider === 'eventbrite') {
      target.accountId = identifier(event?.eventbriteOrganizationId);
      if (event?.eventbriteOrganizationId && !target.accountId)
        throw new DeliveryError('Invalid Eventbrite organization ID.');
    }
    if (target.provider === 'meetup') {
      target.accountId = identifier(event?.meetupGroupUrlname);
      if (!target.accountId)
        throw new DeliveryError('Enter the Meetup group URL name.');
    }
    await discover(target, selectedAccountId);
  } catch (error) {
    target.error =
      error instanceof DeliveryError
        ? error.message
        : 'Could not verify the mapped publishing account.';
  }
  return target;
}
