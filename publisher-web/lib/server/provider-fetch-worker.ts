import { env as workerEnv } from 'cloudflare:workers';
export const env = workerEnv as unknown as Record<string, unknown>;
