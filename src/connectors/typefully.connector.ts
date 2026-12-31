import {
  buildTypefullyDraftPayload,
  TypefullyDraftInput,
  TypefullyService,
} from '../services/typefully.service';
import { Connector, ConnectorCapabilities, ConnectorValidation } from './types';

export class TypefullyConnector implements Connector<TypefullyDraftInput> {
  id = 'typefully' as const;
  constructor(private service = new TypefullyService()) {}

  validate(input: TypefullyDraftInput): ConnectorValidation {
    const { missing } = buildTypefullyDraftPayload(input);
    return { ok: missing.length === 0, missing };
  }

  publish(input: TypefullyDraftInput, options: { dryRun: boolean }) {
    return this.service.createDraft(input, options);
  }

  capabilities(): ConnectorCapabilities {
    return {
      id: 'typefully',
      distributor: 'typefully',
      webhook: 'POST /webhooks/publish-typefully',
      notes: 'Publishes through Typefully v2 on confirmation.',
    };
  }
}
