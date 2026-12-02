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
    // colours) drops, leaving no edge at all; there a real border takes its place.
    input: {
      slots: { base: 'forced-colors:border' },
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
