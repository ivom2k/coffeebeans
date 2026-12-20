export default defineAppConfig({
  ui: {
    colors: {
      primary: 'cornflower',
      neutral: 'slate',
      success: 'pine',
      warning: 'ochre',
      error: 'brick',
    },
    // Nuxt UI outlines a field with ring, a box-shadow, which Windows High Contrast (forced
    // colours) drops, leaving no edge at all; there a real border takes its place. Popovers too.
    input: {
      slots: { base: 'forced-colors:border' },
    },
    popover: {
      slots: { content: 'forced-colors:border' },
    },
    // Nuxt UI rings a focused button in its colour at 25 % opacity, under 2:1 on white, where
    // a focus ring needs 3:1. Solid primary instead, set off from the button so it still shows
    // around a solid primary one.
    button: {
      slots: { base: 'focus-visible:outline-primary focus-visible:outline-offset-2' },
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
