// Server-side HTTP adapters (publish / discover / status).
// Orchestration registry: registerProviderAdapter in lib/buffer-metricool-orchestration.ts.

import type { RegisteredSocialAdapter, SocialAdapterId } from '../social-adapter-contract';
import { bufferAdapter } from './buffer-adapter';
import { metricoolAdapter } from './metricool-adapter';

const adapters = new Map<string, RegisteredSocialAdapter>();

export function registerSocialAdapter(adapter: RegisteredSocialAdapter) {
  adapters.set(adapter.id, adapter);
}

export function socialAdapter(id: string): RegisteredSocialAdapter | undefined {
  return adapters.get(id);
}

export function socialAdapters(): RegisteredSocialAdapter[] {
  return [...adapters.values()];
}

export function isSocialAdapterId(id: string): id is SocialAdapterId {
  return adapters.has(id);
}

registerSocialAdapter(bufferAdapter);
registerSocialAdapter(metricoolAdapter);
