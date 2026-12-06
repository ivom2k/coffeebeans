import type { ReviewRefusal } from '../features/suggestion/resolveSuggestion.ts';

// Why the admin queue refused a review, as HTTP, shared by the four outcome endpoints. `data`
// carries the reason, which the queue explains: a 409 alreadyReviewed means another tab or a
// second click got there first.
export const reviewRefusalError = (refusal: ReviewRefusal | { kind: 'unknownTarget' }) => {
  switch (refusal.kind) {
    case 'notFound':
      return createError({ statusCode: 404, statusMessage: 'Suggestion not found' });
    case 'alreadyReviewed':
      return createError({ statusCode: 409, statusMessage: 'Suggestion already reviewed', data: { reason: 'alreadyReviewed' } });
    case 'wrongType':
      return createError({ statusCode: 422, statusMessage: 'Outcome does not fit the suggestion', data: { reason: 'wrongType' } });
    case 'unknownTarget':
      return createError({ statusCode: 422, statusMessage: 'Unknown catalogue record', data: { reason: 'unknownTarget' } });
  }
};
