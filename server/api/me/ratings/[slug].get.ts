import type { MyRating } from '../../../../shared/types/rating.ts';
import { maxSlugLength } from '../../../../shared/utils/slug.ts';
import { getMyRating } from '../../../features/rating/getMyRating.ts';

// rating null: not rated yet. Wrapped in an object, since a bare null answers 204.
export default defineEventHandler(async (event): Promise<{ rating: MyRating | null }> => {
  const user = requireUser(event);
  const slug = requireSlugParam(event, maxSlugLength.coffee, 'Coffee not found');
  const result = await getMyRating(useDb(), user.id, slug);
  if (result.kind === 'notFound') {
    throw createError({ statusCode: 404, statusMessage: 'Coffee not found' });
  }
  return { rating: result.rating };
});
