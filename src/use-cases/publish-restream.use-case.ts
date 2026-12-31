import { isDryRun, PublishModeOptions } from '../connectors/dry-run';
import {
  extractRestreamContent,
  checkLegacyTarget,
  getNotionPage,
  updateRestreamMetadata,
} from '../services/notion.service';
import { RestreamService } from '../services/restream.service';

/**
 * Build a Restream create/schedule event payload from Notion.
 */
export async function executePublishRestreamUseCase(
  notion_page_id: string,
  options: PublishModeOptions = {}
) {
  const dryRun = isDryRun(options);
  console.log(`[INFO] Restream publish start (notionPageId: ${notion_page_id}, dryRun=${dryRun})`);

  const page = await getNotionPage(notion_page_id);
  checkLegacyTarget(page?.properties || {});
  const content = extractRestreamContent(page?.properties || {});

  if (!content.is_complete) {
    await updateRestreamMetadata(notion_page_id, {
      restream_status: 'Failed',
      final_status: 'Error',
    });
    throw new Error(`Incomplete Restream content: ${content.missing.join('; ')}`);
  }

  const service = new RestreamService();
  const result = await service.createEvent(
    {
      title: content.title,
      description: content.description || undefined,
      scheduledFor: content.scheduled_for || undefined,
      streamType: content.stream_type,
      fileId: content.file_id || undefined,
    },
    options
  );

  if (result.called_publish) {
    await updateRestreamMetadata(notion_page_id, { restream_status: 'Published', final_status: 'Published' });
  }
  console.log(
    `[INFO] Restream request complete (${notion_page_id}) streamType=${result.payload.streamType} title=${result.payload.title}`
  );
  return result;
}
