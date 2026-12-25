const highlightedItem = 'forced-colors:data-highlighted:outline-2 forced-colors:data-highlighted:-outline-offset-2 forced-colors:data-highlighted:outline-solid';

export default defineAppConfig({
  ui: {
    colors: {
      primary: 'cornflower',
      neutral: 'slate',
      success: 'pine',
      warning: 'ochre',
      error: 'brick',
    },
    // Windows High Contrast (forced colours) replaces every background, so what only a fill shows
    // needs another cue there. Edges drawn with ring are handled in main.css.
    chip: {
      slots: { base: 'forced-colors:bg-[Highlight] forced-colors:forced-color-adjust-none' },
    },
    radioGroup: {
      slots: { indicator: 'forced-colors:bg-[Highlight] forced-colors:forced-color-adjust-none forced-colors:after:bg-[HighlightText]' },
    },
    checkbox: {
      slots: { indicator: 'forced-colors:bg-[Highlight] forced-colors:text-[HighlightText] forced-colors:forced-color-adjust-none' },
    },
    // The option the arrow keys are on.
    select: { slots: { item: highlightedItem } },
    selectMenu: { slots: { item: highlightedItem } },
    inputMenu: { slots: { item: highlightedItem } },
    dropdownMenu: { slots: { item: highlightedItem } },
    tabs: {
      slots: { indicator: 'forced-colors:bg-[Highlight] forced-colors:forced-color-adjust-none' },
      // The focus ring in solid primary, for the same reason as the buttons' below.
      compoundVariants: [{ color: 'primary', variant: 'link', class: { trigger: 'outline-primary' } }],
    },
    // Nuxt UI rings a focused button in its colour at 25 % opacity, under 2:1 on white, where
    // a focus ring needs 3:1. Solid primary instead, set off from the button so it still shows
    // around a solid primary one.
    button: {
      slots: { base: 'focus-visible:outline-primary focus-visible:outline-offset-2' },
      // Filled buttons have no ring to turn into an edge in forced colours.
      variants: {
        variant: { solid: 'forced-colors:border', soft: 'forced-colors:border' },
      },
    },
    badge: {
      // Soft badges on the canvas sit on a light tint of their colour rather than on
      // Nuxt UI's 10 % mix, which turns muddy for the dark text shades.
      compoundVariants: [
        { color: 'success', variant: 'soft', class: 'bg-success-50' },
        { color: 'warning', variant: 'soft', class: 'bg-warning-50' },
        { color: 'error', variant: 'soft', class: 'bg-error-50' },
      ],
    },
  },
});
