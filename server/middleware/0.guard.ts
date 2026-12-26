import { checkBody } from '../features/security/bodyLimits.ts';
import { isSameOriginRequest } from '../features/security/requestOrigin.ts';
import { isAmbiguousPath, routedPath } from '../features/security/requestPath.ts';

// Every request passes here first (Nitro runs middleware in file-name order), before the session
// is loaded and before any handler reads a body. Three refusals no endpoint has to remember: a path
// that can be read in more than one way, a write that doesn't come from this site's own pages, and
// a body larger than its route allows.
// Never exempt a route: a new upload gets a row in bodyLimits.ts instead (CLAUDE.md § Access).
export default defineEventHandler((event) => {
  if (isAmbiguousPath(event.path)) {
    throw createError({ statusCode: 404, statusMessage: 'Page not found' });
  }

  const header = (name: string) => getRequestHeader(event, name);

  const sameOrigin = isSameOriginRequest({
    method: event.method,
    secFetchSite: header('sec-fetch-site'),
    origin: header('origin'),
    host: header('host'),
  });
  if (!sameOrigin) {
    throw createError({ statusCode: 403, statusMessage: 'Cross-site request refused' });
  }

  const body = checkBody({
    method: event.method,
    path: routedPath(event.path),
    contentLength: header('content-length'),
    transferEncoding: header('transfer-encoding'),
    contentType: header('content-type'),
  });
  if (!body.ok) {
    throw createError({ statusCode: body.status, statusMessage: body.message });
  }
});
