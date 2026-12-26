import type { BrandPageResponse } from '../../../shared/types/brand.ts';
import { maxSlugLength } from '../../../shared/utils/slug.ts';
import { getBrandPage } from '../../features/brand/getBrandPage.ts';

export default defineEventHandler(async (event): Promise<BrandPageResponse> => {
  const slug = requireSlugParam(event, maxSlugLength.brand, 'Brand not found');
  const page = await getBrandPage(useDb(), slug);
  if (!page) {
    throw createError({ statusCode: 404, statusMessage: 'Brand not found' });
  }
  return page;
});
