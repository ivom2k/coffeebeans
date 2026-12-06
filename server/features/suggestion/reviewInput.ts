import { z } from 'zod';
import {
  suggestionReviewReasons, type MarkDuplicateRequest, type RejectSuggestionRequest,
} from '../../../shared/types/suggestion.ts';
import { maxReviewNoteLength, reviewNoteRequired } from '../../../shared/utils/suggestion.ts';
import { textSchema } from '../security/textInput.ts';

// What the admin queue's endpoints take (decisions log §6). Which reasons fit which kind of
// suggestion depends on the row, so resolveSuggestion checks that once it has read it.

// The route's id. Route parameters arrive still percent-encoded, so `1%2F..` is no number: a 400.
export const suggestionIdSchema = z.object({ id: z.coerce.number().int().positive() });

const recordId = z.number().int().positive();

// Exactly one of the two: a body naming both, or neither, is a 400.
export const markDuplicateSchema = z.union([
  z.strictObject({ coffeeBeanId: recordId }),
  z.strictObject({ machineModelId: recordId }),
]) satisfies z.ZodType<MarkDuplicateRequest>;

export const rejectSuggestionSchema = z.strictObject({
  reason: z.enum(suggestionReviewReasons),
  // Blank is no note rather than an empty one.
  note: textSchema({ max: maxReviewNoteLength, multiline: true }).nullish().transform(note => note || null),
}).refine(
  input => !reviewNoteRequired(input.reason) || input.note !== null,
  { message: 'This reason needs a note', path: ['note'] },
) satisfies z.ZodType<RejectSuggestionRequest>;
