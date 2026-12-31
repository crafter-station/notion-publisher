// Client-safe types and helpers for local-first connector autodetection.
// Metadata only: never stores, transports, or formats raw secrets.

export type DetectionSourceKind =
  | 'claude_code_mcp'
  | 'cursor_mcp'
  | 'codex_mcp'
  | 'gemini_mcp'
  | 'antigravity_mcp'
  | 'cli'
  | 'local_config'
  | 'local_env';

export type DetectedConnectorStatus = 'detected' | 'imported' | 'detected_no_key';

export type DetectedConnector = {
  /** Stable identifier for explicit-click import targeting (e.g. "composio::claude_code_mcp"). */
  detectionId: string;
  /** Provider id matching the connect-status / provider catalog (or "notion" / "github"). */
  providerId: string;
  /** Human-readable provider display name. */
  displayName: string;
  /** Human-readable origin (e.g. "Detected in Claude Code MCP config"). */
  sourceLabel: string;
  sourceKind: DetectionSourceKind;
  /** Status relative to Open Publisher's local vault and configured env. */
  status: DetectedConnectorStatus;
  /** Safe redacted hint (e.g. "••••9a1f" or "gh CLI (@user)"). Never raw keys. */
  redactedHint: string;
  /** Environment variable NAMES that Import will store in the AES-GCM vault (never values). */
  envVarNames: string[];
  /** True when a local credential is available to import on explicit user click. */
  importable: boolean;
  /** True when this provider already has credentials in Open Publisher's vault or runtime env. */
  alreadyConnected: boolean;
  /** Catalog category (Social, Video, Events, Launch, Native, Other, Source). */
  category: string;
  /** Canonical Open Publisher channel ids supported by this provider. */
  supportedChannels: string[];
  /** True if the provider exists in Open Publisher's publishing provider catalog. */
  inConnectCatalog: boolean;
};

export type LocalConnectorDetectResponse = {
  items: DetectedConnector[];
  scannedAt: string;
  runtime: 'node' | 'unavailable';
  publishingLayerNote: string;
};

export type LocalConnectorImportResponse = {
  imported: boolean;
  detectionId: string;
  providerId: string;
  displayName: string;
  sourceLabel: string;
  storedEnvVars: string[];
  hints: { envVarName: string; hint: string }[];
  instanceId: string | null;
  status: string;
  discoveredChannels: {
    id: string;
    nativeId: string;
    handle?: string;
    displayName?: string;
    source: 'discovered' | 'declared' | 'mock';
  }[];
  publishingLayerNote: string;
};

export const PUBLISHING_LAYER_NOTE =
  'Open Publisher stays your publishing layer. Imported credentials are encrypted in the local AES-GCM vault and global tool configs are never modified.';

export function detectedStatusLabel(status: DetectedConnectorStatus): string {
  switch (status) {
    case 'imported':
      return 'Imported';
    case 'detected':
      return 'Detected';
    case 'detected_no_key':
      return 'Detected (no inline key)';
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}
