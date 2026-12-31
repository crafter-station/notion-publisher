/** Preserve the legacy wire fields. Only an explicit false authorizes a write. */
export type PublishModeOptions = { dryRun?: boolean };

export function isDryRun(options: PublishModeOptions = {}): boolean {
  return options.dryRun !== false;
}

export type ConnectorDryRunResult<TPayload> = {
  dry_run: true;
  called_publish: false;
  payload: TPayload;
};

export type ConnectorLiveResult<TPayload, TResponse> = {
  dry_run: false;
  called_publish: true;
  payload: TPayload;
  response: TResponse;
};

export type ConnectorResult<TPayload, TResponse = unknown> =
  | ConnectorDryRunResult<TPayload>
  | ConnectorLiveResult<TPayload, TResponse>;
