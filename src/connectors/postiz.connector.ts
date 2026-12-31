import { buildPostizCreatePayload, PostizCreateInput, PostizService } from '../services/postiz.service';
import { Connector, ConnectorCapabilities, ConnectorValidation } from './types';

export class PostizConnector implements Connector<PostizCreateInput> {
  id = 'postiz' as const;
  constructor(private service = new PostizService()) {}

  validate(input: PostizCreateInput): ConnectorValidation {
    const { missing } = buildPostizCreatePayload(input);
    return { ok: missing.length === 0, missing };
  }

  publish(input: PostizCreateInput, options: { dryRun: boolean }) {
    return this.service.createPost(input, options);
  }

  capabilities(): ConnectorCapabilities {
    return {
      id: 'postiz',
      distributor: 'postiz',
      webhook: 'POST /webhooks/publish-postiz',
      notes: 'Publishes through the configured Postiz API on confirmation.',
    };
  }
}
