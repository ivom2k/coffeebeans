// The look shared by every toggle chip and segment: RatingSegmentControl (one choice) and
// CoffeeRankingFilters (several). Each adds its own size and shape.
//
// Turning one on changes only its colours, never its size, so nothing beside or below it moves:
// no check mark, and no bolder text. The fill reads as dark against light, not as a hue. Forced
// colours (Windows High Contrast) replace the fill, so there the system's Highlight colours show
// which ones are on; the edge comes from the `ring` rule in main.css. Highlight needs
// forced-color-adjust: none, or the browser draws a backplate in the page colour behind the text
// and hides HighlightText on it. That also stops the browser choosing the focus ring's colour, so
// it is set to CanvasText there.
//
// Hover and press darken the fill a step, colour again, so a tap shows at once. Not in forced
// colours, where they would paint over the Highlight of one that is on.
export const toggleClasses = [
  'cursor-pointer bg-default font-medium text-default ring ring-accented ring-inset transition-colors',
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
  'data-[state=on]:bg-primary data-[state=on]:text-inverted data-[state=on]:ring-0',
  'not-forced-colors:hover:bg-elevated not-forced-colors:active:bg-accented',
  'not-forced-colors:data-[state=on]:hover:bg-primary-800 not-forced-colors:data-[state=on]:active:bg-primary-900',
  'forced-colors:focus-visible:outline-[CanvasText]',
  'forced-colors:data-[state=on]:bg-[Highlight] forced-colors:data-[state=on]:text-[HighlightText] forced-colors:data-[state=on]:forced-color-adjust-none',
];
