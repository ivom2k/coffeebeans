import type { H3Event } from 'h3';
import { z } from 'zod';
import { slugPattern } from '../../shared/utils/slug.ts';

// The `slug` of a route such as /api/coffees/[slug], or a 404: a text that can't be a slug names
// nothing the database holds. h3 has decoded it, so `%00` would otherwise reach Postgres as a real
// NUL, which it refuses with an error.
export const requireSlugParam = (event: H3Event, maxLength: number, notFoundMessage: string): string => {
  const slug = z.string().max(maxLength).regex(slugPattern).safeParse(getRouterParam(event, 'slug'));
  if (!slug.success) {
    throw createError({ statusCode: 404, statusMessage: notFoundMessage });
  }
  return slug.data;
};
