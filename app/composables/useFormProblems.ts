// What a screen reader reads after the field's name.
const descriptionOf = (element: HTMLElement): string => (element.getAttribute('aria-describedby') ?? '').split(' ')
  .map(id => document.getElementById(id)?.textContent.trim() ?? '')
  .filter(text => text !== '')
  .join(' ');

// Where focus is, and what is typed there.
const focusNow = () => {
  const element = document.activeElement;
  return { element, value: element instanceof HTMLInputElement ? element.value : null };
};

// How an admin form says what keeps it from being saved (decisions log §7). Sending it shows every
// problem at its field and moves focus to the first, where a screen reader reads the message with
// the field. A problem goes as soon as it is put right, and comes back only with the next send, so
// nothing turns red while the admin is still typing.
//
// `problems` lists the fields in the order they stand on the form.
export const useFormProblems = <Field extends string>({ problems, fieldOf }: {
  problems: () => readonly Field[];
  fieldOf: (field: Field) => HTMLElement | null | undefined;
}) => {
  const { announce } = useOutcomeAnnouncer();
  const shown = shallowRef<readonly Field[]>([]);
  // The last send was stopped, and not all of what stopped it is put right yet.
  const stopped = shallowRef(false);
  watch(problems, (current) => {
    shown.value = shown.value.filter(field => current.includes(field));
  });
  watch(shown, (fields) => {
    stopped.value &&= fields.length > 0;
  });

  const announceField = (element: HTMLElement) => {
    const message = descriptionOf(element);
    if (message !== '') {
      void announce(message);
    }
  };

  // Sent with Enter from that very field, focus has nowhere to move, so its message is announced.
  const focusField = async (field: Field) => {
    await nextTick();
    const element = fieldOf(field);
    if (element && element === document.activeElement) {
      announceField(element);
    } else {
      element?.focus();
    }
  };

  // For fields the admin has finished with: shown at once if they are still wrong.
  const show = (fields: readonly Field[]) => {
    shown.value = problems().filter(field => shown.value.includes(field) || fields.includes(field));
  };

  // Whether the form may go. If not, the problems now show and focus is on the first.
  let sent = { element: null as Element | null, value: null as string | null };
  const check = async (): Promise<boolean> => {
    sent = focusNow();
    shown.value = problems();
    const [first] = shown.value;
    stopped.value = first !== undefined;
    if (first === undefined) {
      return true;
    }
    await focusField(first);
    return false;
  };

  // The server refused a field. Focus moves there only if it is where the form was sent from: the
  // answer takes a moment, and an admin who has gone on typing elsewhere would type into this one.
  const refuse = async (field: Field) => {
    const now = focusNow();
    if (now.element === document.body || (now.element === sent.element && now.value === sent.value)) {
      await focusField(field);
      return;
    }
    await nextTick();
    const element = fieldOf(field);
    if (element) {
      announceField(element);
    }
  };

  const reset = () => {
    shown.value = [];
  };

  return { shown: readonly(shown), stopped: readonly(stopped), show, check, refuse, reset };
};
