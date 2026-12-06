import { coffeeInputSchema } from '../../../../features/catalogue/catalogueInput.ts';
import { approveCoffeeSuggestion } from '../../../../features/suggestion/approveCoffeeSuggestion.ts';
import { suggestionIdSchema } from '../../../../features/suggestion/reviewInput.ts';
import { removeReviewedPhoto } from '../../../../features/suggestion/suggestionPhotoFiles.ts';

// The pre-filled coffee form's save: the coffee and the suggestion's outcome in one transaction.
// The body is the ordinary coffee input, so the user's text reaches the catalogue only as the
// admin saved it, through the same schema as any coffee.
export default defineEventHandler(async (event): Promise<{ id: number }> => {
  requireAdmin(event);
  const { id } = await getValidatedRouterParams(event, suggestionIdSchema.parse);
  const input = await readValidatedBody(event, coffeeInputSchema.parse);
  const result = await approveCoffeeSuggestion(useDb(), id, input);
  switch (result.kind) {
    case 'approved':
      break;
    case 'notFound':
    case 'alreadyReviewed':
    case 'wrongType':
      throw reviewRefusalError(result);
    default:
      // The coffee save's own refusals, as POST /api/admin/coffees answers them.
      throw coffeeSaveError(result);
  }
  // After the commit: the row no longer names the photo. A published coffee joins the lists,
  // and cleared any earlier, a request could cache the old ones again.
  await removeReviewedPhoto(useRuntimeConfig(event).privateMediaDir, result.imagePath);
  await clearPublicPageCache();
  setResponseStatus(event, 201);
  return { id: result.coffeeId };
});
