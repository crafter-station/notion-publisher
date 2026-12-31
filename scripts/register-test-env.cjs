// Load before ts-node, dotenv and every provider SDK, including in node:test workers.
for (const name of Object.keys(process.env)) {
  if (/^(NOTION|GUMROAD|POSTLY|TYPEFULLY|COMPOSIO|POSTIZ|RESTREAM|SKOOL|GITHUB|LUMA|EVENTBRITE|MEETUP|REDDIT|DAILYDEV|DOTENV|PUBLISHER|CONTENT_OS)_/.test(name)) {
    delete process.env[name];
  }
}
Object.assign(process.env, {
  DOTENV_CONFIG_PATH: require('node:os').devNull,
  OPEN_PUBLISHER_PROVIDER_MOCK: '1',
  NOTION_PUBLISHER_TEST: '1',
  NOTION_TOKEN: 'test-notion-token',
  GUMROAD_TOKEN: 'test-gumroad-token',
  POSTLY_API_KEY: 'test-postly-key',
  POSTLY_WORKSPACE_ID: 'test-workspace',
  POSTLY_TARGET_PLATFORMS: 'x:1',
  COMPOSIO_API_KEY: 'test-composio-key',
  TYPEFULLY_API_KEY: 'test-typefully-key',
  POSTIZ_API_KEY: 'test-postiz-key',
  RESTREAM_ACCESS_TOKEN: 'test-restream-token',
  LUMA_API_KEY: 'test-luma-key',
  GITHUB_TOKEN: 'test-github-token',
  WEBHOOK_TOKEN: 'test-webhook-token-32-chars-min!!',
});

globalThis.fetch = async () => { throw new Error('Unexpected fetch in root tests'); };

// Some SDKs use node:http instead of global fetch. Only the loopback webhook
// fixture uses a network socket. Provider tests install in-memory fetch stubs.
const { Socket } = require('node:net');
const connect = Socket.prototype.connect;
Socket.prototype.connect = function (...args) {
  const options = Array.isArray(args[0]) ? args[0][0] : args[0];
  if (options?.host !== '127.0.0.1' || Number(options.port) < 3018) {
    throw new Error('Unexpected network connection in root tests');
  }
  return connect.apply(this, args);
};
