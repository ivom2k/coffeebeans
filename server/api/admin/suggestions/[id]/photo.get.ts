import { findPendingPhotoPath } from '../../../../features/suggestion/getSuggestionForReview.ts';
import { suggestionIdSchema } from '../../../../features/suggestion/reviewInput.ts';
import { readPhoto } from '../../../../features/suggestion/suggestionPhotoFiles.ts';

// A waiting suggestion's photo, for the admin only (decisions log §6). The file's path comes from
// the row, which suggestion_image_path_chk limits to a name the server generated, and is checked
// again against that pattern and the private folder before the read. Only while the suggestion
// waits: a review deletes the file. `private, no-store` comes from the /api/admin/** route rule.
export default defineEventHandler(async (event): Promise<Buffer> => {
  requireAdmin(event);
  const { id } = await getValidatedRouterParams(event, suggestionIdSchema.parse);
  const path = await findPendingPhotoPath(useDb(), id);
  const photo = path === null ? null : await readPhoto(useRuntimeConfig(event).privateMediaDir, path);
  if (photo === null) {
    throw createError({ statusCode: 404, statusMessage: 'Photo not found' });
  }
  // The server wrote these bytes as WebP. Under these headers a browser can only ever treat them
  // as an image: no sniffing, no scripts or styles if opened on their own, and no other site may
  // embed them.
  setResponseHeaders(event, {
    'content-type': 'image/webp',
    'x-content-type-options': 'nosniff',
    'content-security-policy': 'default-src \'none\'; sandbox',
    'cross-origin-resource-policy': 'same-origin',
    'content-disposition': 'inline',
  });
  return photo;
});
