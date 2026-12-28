import { z } from 'zod';
import {
  ANALYTICS_RANGES,
  analyticsToCsv,
  getPublisherAnalytics,
} from '../../../../lib/server/analytics';
import { ApiError, context, handle, respond } from '../../../../lib/server/context';

export const dynamic = 'force-dynamic';

const querySchema = z.strictObject({
  range: z.enum(ANALYTICS_RANGES).default('30d'),
  format: z.enum(['json', 'csv']).default('json'),
});

export const GET = (request: Request) =>
  handle(async () => {
    const ctx = await context(request);
    const parsed = querySchema.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!parsed.success) {
      throw new ApiError(
        400,
        'invalid_analytics_query',
        'Invalid analytics range or format. Use range=7d|30d|all and format=json|csv.',
      );
    }

    const report = await getPublisherAnalytics(ctx, {
      range: parsed.data.range,
    });

    if (parsed.data.format === 'csv') {
      return new Response(analyticsToCsv(report), {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition':
            'attachment; filename="open-publisher-analytics.csv"',
          'Cache-Control': 'no-store',
        },
      });
    }

    return respond(report);
  });
