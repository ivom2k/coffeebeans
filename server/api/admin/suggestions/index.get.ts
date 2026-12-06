import type { QueuedSuggestion } from '../../../../shared/types/suggestion.ts';
import { listPendingSuggestions } from '../../../features/suggestion/listPendingSuggestions.ts';

export default defineEventHandler(async (event): Promise<QueuedSuggestion[]> => {
  requireAdmin(event);
  return listPendingSuggestions(useDb());
});
