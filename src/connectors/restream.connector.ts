import { buildRestreamCreatePayload, RestreamCreateInput, RestreamService } from '../services/restream.service';
import { Connector, ConnectorCapabilities, ConnectorValidation } from './types';

export class RestreamConnector implements Connector<RestreamCreateInput> {
  id = 'restream' as const;
  constructor(private service = new RestreamService()) {}

  validate(input: RestreamCreateInput): ConnectorValidation {
    const { missing } = buildRestreamCreatePayload(input);
    return { ok: missing.length === 0, missing };
  }

  publish(input: RestreamCreateInput, options: { dryRun: boolean }) {
    return this.service.createEvent(input, options);
  }

  capabilities(): ConnectorCapabilities {
    return {
      id: 'restream',
      distributor: 'restream',
      webhook: 'POST /webhooks/publish-restream',
      notes: 'Creates or schedules an event without starting a stream.',
    };
  }
}
