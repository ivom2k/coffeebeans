<script setup lang="ts">
import { Toggle, ToggleGroupItem, ToggleGroupRoot } from 'reka-ui';
import type { RankingFilters } from '#shared/types/coffee';

const filters = defineModel<RankingFilters>({ required: true });

const { t } = useI18n();
const roastLabelId = useId();

// The chips show only the digit; the ends of the scale are named under the row, as on the
// coffee page's roast bar. A screen reader gets the end's name with the digit instead.
const roastAriaLabel = (level: number) => {
  if (level === 1) {
    return t('ranking.roastLight', { level });
  }
  return level === 5 ? t('ranking.roastDark', { level }) : undefined;
};

const roastOptions = computed(() => [1, 2, 3, 4, 5].map(level => ({ value: level, ariaLabel: roastAriaLabel(level) })));

const roastLevels = computed<number[]>({
  get: () => filters.value.roastLevels,
  set: (levels) => {
    filters.value = { ...filters.value, roastLevels: levels.toSorted((a, b) => a - b) };
  },
});

const fewIssuesOnly = computed<boolean>({
  get: () => filters.value.fewIssuesOnly,
  set: (value) => {
    filters.value = { ...filters.value, fewIssuesOnly: value };
  },
});

// Both filters are rows of toggle chips: always in view, one tap each, and a chip that is
// on is filled. They look like the chips of RatingSegmentControl, but stay apart from its
// joined segments, which choose only one value.
//
// Turning a chip on changes only its colours, never its size, so nothing beside or below it
// moves: no check mark, and no bolder text. The fill reads as dark against light, not as a
// hue. Forced colours (Windows High Contrast) replace the fill and drop the ring, which is a
// box-shadow, so there a border keeps the chip's edge and the system's Highlight colours
// show which chips are on. Those need forced-color-adjust: none, or the browser draws a
// backplate in the page colour behind the text and hides HighlightText on it. That also stops
// the browser choosing the focus ring's colour, so it is set to CanvasText there.
//
// Hover and press darken the fill a step, colour again, so a tap shows at once. Not in forced
// colours, where they would paint over the Highlight of a chip that is on.
const chip = [
  // min-w-11: a one-digit chip is 44 px wide too, like every other thumb target.
  'h-11 min-w-11 cursor-pointer rounded-full bg-default px-4 text-[15px] font-medium text-default ring ring-accented ring-inset transition-colors',
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
  'data-[state=on]:bg-primary data-[state=on]:text-inverted data-[state=on]:ring-0',
  'not-forced-colors:hover:bg-elevated not-forced-colors:active:bg-accented',
  'not-forced-colors:data-[state=on]:hover:bg-primary-800 not-forced-colors:data-[state=on]:active:bg-primary-900',
  'forced-colors:border forced-colors:focus-visible:outline-[CanvasText]',
  'forced-colors:data-[state=on]:bg-[Highlight] forced-colors:data-[state=on]:text-[HighlightText] forced-colors:data-[state=on]:forced-color-adjust-none',
];
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <span
      :id="roastLabelId"
      class="text-sm font-semibold text-muted"
    >
      {{ $t('ranking.roastFilter') }}
    </span>
    <!-- On a phone the issue chip wraps under the roast chips; on a wide screen it sits beside them. -->
    <div class="flex flex-wrap items-start gap-x-6 gap-y-3">
      <!-- Five 44 px chips: 252 px, one row even on a 320 px phone. -->
      <div class="flex flex-col gap-1">
        <!-- Several levels may be on at once: a coffee at any of them is listed. Each chip is
             its own Tab stop, like a checkbox: Reka's default roving focus would make the row one
             stop with arrow keys inside, which suits a single choice, not independent chips. -->
        <ToggleGroupRoot
          v-model="roastLevels"
          type="multiple"
          :roving-focus="false"
          :aria-labelledby="roastLabelId"
          class="flex gap-2"
        >
          <ToggleGroupItem
            v-for="option in roastOptions"
            :key="option.value"
            :value="option.value"
            :aria-label="option.ariaLabel"
            :class="chip"
          >
            {{ option.value }}
          </ToggleGroupItem>
        </ToggleGroupRoot>
        <div
          class="flex justify-between text-[13px] text-muted"
          aria-hidden="true"
        >
          <span class="w-11 text-center">{{ $t('coffee.roastLight') }}</span>
          <span class="w-11 text-center">{{ $t('coffee.roastDark') }}</span>
        </div>
      </div>
      <Toggle
        v-model="fewIssuesOnly"
        :class="chip"
      >
        {{ $t('ranking.issuesFew') }}
      </Toggle>
    </div>
  </div>
</template>
