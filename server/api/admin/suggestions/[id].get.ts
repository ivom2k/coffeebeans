import type { SuggestionForReview } from '../../../../shared/types/suggestion.ts';
import { getSuggestionForReview } from '../../../features/suggestion/getSuggestionForReview.ts';
import { suggestionIdSchema } from '../../../features/suggestion/reviewInput.ts';

export default defineEventHandler(async (event): Promise<SuggestionForReview> => {
  requireAdmin(event);
  const { id } = await getValidatedRouterParams(event, suggestionIdSchema.parse);
  const found = await getSuggestionForReview(useDb(), id);
  if (!found) {
    throw createError({ statusCode: 404, statusMessage: 'Suggestion not found or already reviewed' });
  }
  return found;
});
