import {
  ApiError,
  context,
  handle,
  respond,
} from '../../../../../lib/server/context';
import {
  buildNotionBridgePreview,
  type NotionBridgeRawRow,
} from '../../../../../lib/notion-bridge-preview';
import {
  isNotionConfigured,
  readNotionBridgePages,
} from '../../../../../lib/server/notion';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handle(async () => {
    await context(request);
    const fixtureId =
      new URL(request.url).searchParams.get('fixtureId')?.trim() || undefined;
    const notionConfigured = isNotionConfigured();
    let liveRows: NotionBridgeRawRow[] = [];
    let liveError: string | null = null;

    if (notionConfigured) {
      try {
        const pages = await readNotionBridgePages(10);
        liveRows = pages.map((page) => ({
          id: page.id,
          source: 'live_notion',
          url: page.url,
          updatedAt: page.last_edited_time,
          properties: page.properties,
        }));
      } catch (error) {
        liveError =
          error instanceof Error
            ? error.message
            : 'No se pudo leer Notion en modo solo lectura; mostrando fixtures locales.';
      }
    }

    const preview = buildNotionBridgePreview({
      fixtureId,
      notionConfigured,
      liveRows,
      liveError,
    });
    if (!preview) {
      throw new ApiError(
        404,
        'fixture_not_found',
        'No encontramos el registro de vista previa solicitado en el puente de Notion.',
      );
    }
    return respond(preview);
  });
}
