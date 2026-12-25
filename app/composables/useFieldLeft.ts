// Runs a check once the admin has left a field, or a group of fields: the message of a check made
// while they are still typing would be premature. Half a second later, so a screen reader has read
// the next field first, and never while the pointer is down: a message moves what stands below it,
// and would take the button being pressed out from under the pointer (decisions log §7).
export const useFieldLeft = () => {
  const waiting = new Map<string, ReturnType<typeof setTimeout>>();
  onScopeDispose(() => waiting.forEach(timer => clearTimeout(timer)));

  // One wait per key, however many edits start it.
  const whenLeft = (key: string, isInside: () => boolean, run: () => void) => {
    if (waiting.has(key)) {
      return;
    }
    const look = () => {
      if (isInside() || document.documentElement.matches(':active')) {
        waiting.set(key, setTimeout(look, 500));
        return;
      }
      waiting.delete(key);
      run();
    };
    waiting.set(key, setTimeout(look, 500));
  };

  return { whenLeft };
};
