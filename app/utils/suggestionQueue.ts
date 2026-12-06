import type { QueuedSuggestion } from '#shared/types/suggestion';

// How the queue names a suggestion: the name the user typed, else their link, for a machine its
// manufacturer and model. Null for a photo alone, which the caller names in words.
export const queuedTitle = (suggestion: QueuedSuggestion): string | null => {
  if (suggestion.type === 'MACHINE_MODEL') {
    return `${suggestion.details.manufacturer} ${suggestion.details.model}`.trim() || null;
  }
  return suggestion.details.name ?? suggestion.details.url;
};
