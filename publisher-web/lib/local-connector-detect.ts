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

/**
 * Where detection stands for this app instance.
 * - ready: the local bridge answered.
 * - offline: the bridge is not running.
 * - outdated: a bridge is running but predates connector detection.
 * - remote: the app is not being used from this machine, so nothing is probed.
 * - error: the bridge answered with something unusable.
 */
export type LocalBridgeState = 'ready' | 'offline' | 'outdated' | 'remote' | 'error';

export type LocalImportState =
  | 'available'
  | 'imported'
  /** The tool is configured, but no readable credential was found. */
  | 'no_credential'
  /** A credential exists, but Open Publisher has no provider account type for it. */
  | 'not_supported';

export type LocalChannel = { id: string; name?: string };

/** One row of GET /api/v1/local-connectors. Names and metadata only. */
export type LocalDetection = {
  detectionId: string;
  providerId: string;
  displayName: string;
  sourceKind: DetectionSourceKind;
  envVarNames: string[];
  importState: LocalImportState;
  imported: { instanceId: string; label: string; missingEnvVars: string[] } | null;
  /** Read from the source's own account. Never filled from the provider catalog. */
  discoveredChannels: LocalChannel[];
  /** What the provider could publish to, whether or not this account has it. */
  supportedChannels: string[];
  /** True when a read-only account lookup exists for this provider. */
  channelLookup: boolean;
};

export type LocalDetectionsResponse = {
  bridge: LocalBridgeState;
  items: LocalDetection[];
};

export type LocalImportResponse = {
  outcome: 'imported' | 'already_imported' | 'already_connected';
  detectionId: string;
  instanceId: string;
  label: string;
  missingEnvVars: string[];
};

export type LocalChannelsResponse = {
  detectionId: string;
  state: 'verified' | 'failed' | 'missing_configuration' | 'subscription_required';
  channels: LocalChannel[];
};

export const detectionSourceNames: Record<DetectionSourceKind, string> = {
  claude_code_mcp: 'Claude Code',
  cursor_mcp: 'Cursor',
  codex_mcp: 'Codex',
  gemini_mcp: 'Gemini',
  antigravity_mcp: 'Antigravity',
  cli: 'CLI',
  local_config: 'Local config',
  local_env: 'Environment',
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
