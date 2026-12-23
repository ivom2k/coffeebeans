import type { Ref } from 'vue';

// The header and footer stay in place between pages, so a sheet or list they opened would still
// cover the page that Back leads to. Closes it when a navigation starts, not once the new page has
// loaded: on a slow connection the visitor may have opened the sheet in between.
export const useCloseOnNavigation = (open: Ref<boolean>): void => {
  onScopeDispose(useRouter().beforeEach(() => {
    open.value = false;
  }));
};
