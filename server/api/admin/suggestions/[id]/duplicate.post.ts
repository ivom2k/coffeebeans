import { markSuggestionDuplicate } from '../../../../features/suggestion/markSuggestionDuplicate.ts';
import { markDuplicateSchema, suggestionIdSchema } from '../../../../features/suggestion/reviewInput.ts';
import { removeReviewedPhoto } from '../../../../features/suggestion/suggestionPhotoFiles.ts';

// "Juba olemas". Nothing public changes, so the public cache stays as it is.
export default defineEventHandler(async (event): Promise<Record<string, never>> => {
  requireAdmin(event);
  const { id } = await getValidatedRouterParams(event, suggestionIdSchema.parse);
  const target = await readValidatedBody(event, markDuplicateSchema.parse);
  const result = await markSuggestionDuplicate(useDb(), id, target);
  if (result.kind !== 'resolved') {
    throw reviewRefusalError(result);
  }
  await removeReviewedPhoto(useRuntimeConfig(event).privateMediaDir, result.imagePath);
  return {};
});
