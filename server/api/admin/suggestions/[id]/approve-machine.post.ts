import { machineCatalogueInputSchema } from '../../../../features/machine/machineCatalogueInput.ts';
import { approveMachineSuggestion } from '../../../../features/suggestion/approveMachineSuggestion.ts';
import { suggestionIdSchema } from '../../../../features/suggestion/reviewInput.ts';
import { removeReviewedPhoto } from '../../../../features/suggestion/suggestionPhotoFiles.ts';

// The machine approve form in the queue: the model, a new manufacturer if there is one, and the
// suggestion's outcome in one transaction. The machine list isn't cached, so the public cache
// stays as it is.
export default defineEventHandler(async (event): Promise<{ id: number }> => {
  requireAdmin(event);
  const { id } = await getValidatedRouterParams(event, suggestionIdSchema.parse);
  const input = await readValidatedBody(event, machineCatalogueInputSchema.parse);
  const result = await approveMachineSuggestion(useDb(), id, input);
  switch (result.kind) {
    case 'approved':
      // A machine suggestion takes no photo; removed all the same, should a row ever name one.
      await removeReviewedPhoto(useRuntimeConfig(event).privateMediaDir, result.imagePath);
      setResponseStatus(event, 201);
      return { id: result.machineModelId };
    case 'unknownManufacturer':
      throw createError({ statusCode: 422, statusMessage: 'Unknown manufacturer', data: { reason: 'unknownManufacturer' } });
    case 'conflict':
      throw createError({ statusCode: 409, statusMessage: 'Machine conflict', data: result.conflict });
    default:
      throw reviewRefusalError(result);
  }
});
