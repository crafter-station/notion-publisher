import { composioConnections } from './composio-connections';
import { redditConnections } from './reddit-connections';
import { postizConnections } from './postiz-connections';
import { typefullyConnections } from './typefully-connections';
import { bufferConnections } from './buffer-connections';
import { metricoolConnections } from './metricool-connections';
import {
  postlyConnections,
  identityConnections,
} from './connections';
import { zernioConnections } from './zernio/connections';
export const connectionReaders = {
      postly: postlyConnections,
      postiz: postizConnections,
      typefully: typefullyConnections,
      zernio: zernioConnections,
      composio: composioConnections,
      reddit: redditConnections,
      gumroad: () => identityConnections('gumroad'),
      luma: () => identityConnections('luma'),
      github: () => identityConnections('github'),
      skool: () => identityConnections('skool'),
      buffer: bufferConnections,
      metricool: metricoolConnections,
    };
