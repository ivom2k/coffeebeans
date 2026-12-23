// Attributes for text inputs that hold names and codes, not prose (forms guide): brand names
// aren't dictionary words, so a phone's autocorrect would change them.
export const codeInput = { autocomplete: 'off', autocorrect: 'off', autocapitalize: 'none', spellcheck: 'false' } as const;

// A product's or maker's name: the phone's keyboard starts each word with a capital.
export const nameInput = { ...codeInput, autocapitalize: 'words' } as const;
