import { suggestionReviewReasons, type SuggestionReviewReason, type SuggestionType } from '../types/suggestion';
import { toHttpUrl } from './httpUrl';

// How much one account, and the whole site, may have waiting for review (decisions log §6).
// Google accounts cost nothing, so the site-wide caps are what bound the disk: 500 photos are
// about 200 MB. Counted from the table, so they hold across a deploy, unlike the rate limiter.
export const suggestionLimits = {
  pendingPerAccount: 10,
  newPerAccountPerDay: 10,
  pendingSiteWide: 2000,
  pendingPhotosSiteWide: 500,
} as const;

// The longest value each field takes, as the inputs' maxlength and the API's check. Together they
// keep `details` well inside the 2000 bytes suggestion_details_size_chk allows.
export const suggestionFieldLengths = { name: 150, url: 500, manufacturer: 100, model: 100 } as const;

// The suggestion form as typed, before anything is trimmed or sent.
export type SuggestionDraft = {
  type: SuggestionType;
  name: string;
  url: string;
  hasPhoto: boolean;
  manufacturer: string;
  model: string;
};
export type SuggestionField = 'name' | 'url' | 'manufacturer' | 'model';

// The fields that still keep the form from being sent, in the order they stand on it. A coffee
// needs at least one of a name, a link and a photo (decisions log §4), asked for at the first of
// them. The server checks the same again.
export const suggestionProblems = (draft: SuggestionDraft): readonly SuggestionField[] => {
  if (draft.type === 'MACHINE_MODEL') {
    return (['manufacturer', 'model'] as const).filter(field => draft[field].trim() === '');
  }
  const url = draft.url.trim();
  const problems = {
    name: draft.name.trim() === '' && url === '' && !draft.hasPhoto,
    url: url !== '' && toHttpUrl(url) === null,
  };
  return (['name', 'url'] as const).filter(field => problems[field]);
};

// The largest photo the server takes. The form downsizes a photo to at most 2000 px as JPEG
// before sending it, a few hundred kilobytes; this is for the original it falls back to.
export const maxSuggestionPhotoBytes = 6 * 1024 * 1024;

// The longest side the form downsizes a photo to before sending it.
export const suggestionPhotoUploadBound = 2000;

// The reasons the admin can give for not adding a suggestion. A machine is never "not whole
// beans" or "not sold in Estonia" (decisions log §6). One rule for the queue's choices and the
// server's check.
const machineReviewReasons: readonly SuggestionReviewReason[] = ['NOT_ENOUGH_INFO', 'OTHER'];

export const reviewReasonsFor = (type: SuggestionType): readonly SuggestionReviewReason[] =>
  type === 'COFFEE_BEAN' ? suggestionReviewReasons : machineReviewReasons;

// "Muu põhjus" on its own tells the author nothing, so it comes with a note.
export const reviewNoteRequired = (reason: SuggestionReviewReason): boolean => reason === 'OTHER';

// review_note's length in the table.
export const maxReviewNoteLength = 500;
