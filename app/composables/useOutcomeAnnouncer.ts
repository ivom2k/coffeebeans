// Tells a screen reader what an action led to (a search's result count, a filtered list's
// size) through Nuxt's announcer, the one polite region pages speak through.
//
// The announcer ignores a message equal to the one it already holds, so the same search
// again, or a filter change that leaves the same count, would go unheard. The region is
// emptied first and filled again once the page has rendered it empty.
export const useOutcomeAnnouncer = () => {
  const { polite } = useAnnouncer();

  const announce = async (message: string) => {
    polite('');
    await nextTick();
    polite(message);
  };

  return { announce };
};
