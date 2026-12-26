// The path to look a request's rules up by: the one Nitro routes, in the one spelling the rules use.
//
// Takes h3's `event.path`, which h3 has decoded before any middleware runs, and which the router
// matches. getRequestURL() gives the path as it was sent, so a rule looked up by it misses
// `/api/%73earch`, which still reaches the search (a lint rule keeps it out of server/).
//
// Lower case and without trailing slashes, since page addresses work either way. The lookbehind
// lets the match start only at the first slash of a run: without it, a long run in the middle of
// a path takes quadratic time.
export const routedPath = (eventPath: string): string =>
  pathOf(eventPath).toLowerCase().replace(/(?<!\/)\/+$/, '');

// No address here has an empty segment or a slash inside one (h3 leaves `%2F` encoded). Nuxt and
// Nitro read such a path in more than one way, so a page could come with another path's rules.
export const isAmbiguousPath = (eventPath: string): boolean => /\/\/|%2f/i.test(pathOf(eventPath));

const pathOf = (eventPath: string): string => eventPath.split('?', 1)[0] ?? '';
