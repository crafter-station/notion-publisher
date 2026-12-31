import { createPropertyReader } from '../readers/props';
import { PUBLISHER_PROPERTY_NAMES as PN } from '../config/schema';
import { isDryRun, PublishModeOptions } from '../connectors/dry-run';
import {
  extractTypefullyContent,
  checkLegacyTarget,
  getNotionPage,
  updateTypefullyMetadata,
} from '../services/notion.service';
import { parseTypefullySocialSetId, TypefullyService } from '../services/typefully.service';

/**
 * Create a Typefully draft from Publisher Notion props.
 * Dry-run is the default and never calls the drafts endpoint.
 */
export async function executePublishTypefullyUseCase(
  notion_page_id: string,
  options: PublishModeOptions = {}
) {
  console.log(
    `[INFO] Typefully publish start (notionPageId: ${notion_page_id}, dryRun=${isDryRun(options)})`
  );

  const page = await getNotionPage(notion_page_id);
  checkLegacyTarget(page?.properties || {});
  const content = extractTypefullyContent(page?.properties || {});

  if (!content.is_complete) {
    await updateTypefullyMetadata(notion_page_id, {
      typefully_status: 'Failed',
      final_status: 'Error',
    });
    throw new Error(`Incomplete Typefully content: ${content.missing.join('; ')}`);
  }

  const selected = createPropertyReader(page.properties).multiSelect(PN.channels).map(name => name.toLowerCase());
  if (!isDryRun(options) && !selected.length) throw new Error('Select Typefully channels on the Notion page');
  const service = new TypefullyService();
  const result = await service.createDraft(
    {
      social_set_id: content.social_set_id ? parseTypefullySocialSetId(content.social_set_id) : undefined,
      draft_title: content.draft_title,
      plan_at: content.plan_at || undefined,
      platforms: selected.length
        ? Object.fromEntries(Object.entries(content.platforms).filter(([channel]) => selected.includes(channel)))
        : content.platforms,
    },
    options
  );

  if (result.dry_run) {
    console.log(
      `[INFO] Typefully dry-run ok (${notion_page_id}) platforms=${Object.keys(
        result.payload.platforms
      ).join(',')}`
    );
    return result;
  }

  const url =
    (result.response as any)?.private_url ||
    (result.response as any)?.share_url ||
    undefined;
  await updateTypefullyMetadata(notion_page_id, {
    typefully_status: 'Published',
    typefully_url: url,
    final_status: 'Published',
  });
  return result;
}
