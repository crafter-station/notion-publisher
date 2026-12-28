import { z } from 'zod';
import {
  ApiError,
  context,
  handle,
  respond,
} from '../../../../../lib/server/context';
import { readInput } from '../../../../../lib/server/drafts';
import { inspectPostizDryRun } from '../../../../../lib/postiz-dry-run-inspector';

export const dynamic = 'force-dynamic';

const mediaSchema = z.strictObject({
  id: z.string().trim().min(1).max(120),
  mime: z.string().trim().min(1).max(120),
  bytes: z.number().int().nonnegative().max(500 * 1024 * 1024).default(0),
  variantGroup: z.string().trim().max(120).nullable().optional(),
  assetId: z.string().trim().max(120).optional(),
});

const postizDryRunSchema = z.strictObject({
  channelId: z.string().trim().min(1).max(80).optional(),
  variantId: z.string().trim().min(1).max(80).optional(),
  integrationId: z.string().trim().max(200).optional(),
  title: z.string().max(300).optional(),
  text: z.string().max(100_000).optional(),
  media: z.array(mediaSchema).max(20).optional(),
  settings: z.record(z.string().max(80), z.string().max(2000)).optional(),
  scheduleLima: z.string().trim().min(1).max(64).optional(),
  date: z.string().trim().min(1).max(64).optional(),
  baseUrl: z.string().trim().min(1).max(200).optional(),
});

export const POST = (request: Request) =>
  handle(async () => {
    await context(request);
    const raw = await readInput(request);
    const parsed = postizDryRunSchema.safeParse(raw);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'invalid_postiz_input',
        'Invalid Postiz dry-run payload inspection input.',
      );
    }

    const result = inspectPostizDryRun(parsed.data);
    if (!result.ok) {
      throw new ApiError(400, result.code, result.message);
    }
    return respond(result.data);
  });
