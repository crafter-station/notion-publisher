const url = new URL(process.env.TEST_BASE_URL || 'http://localhost:3000');
if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.protocol !== 'http:') {
  throw new Error('This fixture requires a local HTTP server');
}
export const base = url.origin;
