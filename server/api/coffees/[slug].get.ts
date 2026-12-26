import { z } from 'zod';
import type { CoffeePageResponse } from '../../../shared/types/coffee.ts';
import { maxSlugLength } from '../../../shared/utils/slug.ts';
import { locales } from '../../db/schema/common.ts';
import { getCoffeePage } from '../../features/coffee/getCoffeePage.ts';

const querySchema = z.object({ locale: z.enum(locales).default('et') });

export default defineEventHandler(async (event): Promise<CoffeePageResponse> => {
  const slug = requireSlugParam(event, maxSlugLength.coffee, 'Coffee not found');
  const { locale } = await getValidatedQuery(event, querySchema.parse);
  const result = await getCoffeePage(useDb(), slug, locale);
  if (result.kind === 'notFound') {
    throw createError({ statusCode: 404, statusMessage: 'Coffee not found' });
  }
  return result;
});
