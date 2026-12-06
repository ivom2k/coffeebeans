import type { CoffeeEditorInput } from '#shared/types/catalogue';
import type { MachineCatalogueInput, ManufacturerOption, MachineModelRef } from '#shared/types/machine';
import type { MarkDuplicateRequest, QueuedSuggestion, RejectSuggestionRequest } from '#shared/types/suggestion';

// The admin suggestion queue, fetched in the browser only like every admin request. An outcome
// refreshes the menu's badge; the queue page takes the suggestion off its list itself, since it
// picks the next one by the old one's place.
export const useSuggestionQueue = () => {
  const { data, status, error } = useFetch('/api/admin/suggestions', {
    server: false,
    default: (): QueuedSuggestion[] => [],
  });

  const remove = (id: number) => {
    data.value = data.value.filter(item => item.id !== id);
  };

  return { suggestions: readonly(data), status: readonly(status), error: readonly(error), remove };
};

// One waiting suggestion with what the catalogue holds that looks like it. The queue mounts its
// detail afresh for each choice, so each is fetched when chosen: another tab may have reviewed it
// meanwhile.
export const useSuggestionForReview = (id: number) => {
  const { data, status, error } = useFetch(`/api/admin/suggestions/${id}`, { server: false });
  return { suggestion: readonly(data), status: readonly(status), error: readonly(error) };
};

export const markSuggestionDuplicate = async (id: number, target: MarkDuplicateRequest): Promise<void> => {
  await $fetch(`/api/admin/suggestions/${id}/duplicate`, { method: 'POST', body: target });
  await refreshAdminInboxCounts();
};

export const rejectSuggestion = async (id: number, input: RejectSuggestionRequest): Promise<void> => {
  await $fetch(`/api/admin/suggestions/${id}/reject`, { method: 'POST', body: input });
  await refreshAdminInboxCounts();
};

export const approveMachineSuggestion = async (id: number, input: MachineCatalogueInput): Promise<void> => {
  await $fetch(`/api/admin/suggestions/${id}/approve-machine`, { method: 'POST', body: input });
  await refreshAdminInboxCounts();
};

// From the pre-filled coffee form, which then opens the new coffee's editor.
export const approveCoffeeSuggestion = async (id: number, input: CoffeeEditorInput): Promise<{ id: number }> => {
  const created = await $fetch(`/api/admin/suggestions/${id}/approve-coffee`, { method: 'POST', body: input });
  await refreshAdminInboxCounts();
  return created;
};

// The machine catalogue for "Juba olemas", and its manufacturers for the approve form. Each is
// fetched only by the form that shows it.
export const useMachineModels = () => {
  const { data } = useFetch('/api/machines', { server: false, default: (): MachineModelRef[] => [] });
  return { models: readonly(data) };
};

export const useManufacturers = () => {
  const { data } = useFetch('/api/admin/manufacturers', { server: false, default: (): ManufacturerOption[] => [] });
  return { manufacturers: readonly(data) };
};
