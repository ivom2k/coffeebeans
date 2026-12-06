import { rejectSuggestion } from '../../../../features/suggestion/rejectSuggestion.ts';
import { rejectSuggestionSchema, suggestionIdSchema } from '../../../../features/suggestion/reviewInput.ts';
import { removeReviewedPhoto } from '../../../../features/suggestion/suggestionPhotoFiles.ts';

// "Ei lisa". Nothing public changes, so the public cache stays as it is.
export default defineEventHandler(async (event): Promise<Record<string, never>> => {
  requireAdmin(event);
  const { id } = await getValidatedRouterParams(event, suggestionIdSchema.parse);
  const input = await readValidatedBody(event, rejectSuggestionSchema.parse);
  const result = await rejectSuggestion(useDb(), id, input);
  if (result.kind !== 'resolved') {
    throw reviewRefusalError(result);
  }
  await removeReviewedPhoto(useRuntimeConfig(event).privateMediaDir, result.imagePath);
  return {};
});
