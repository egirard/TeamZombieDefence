<script lang="ts">
  import type { GeneralState } from '$lib/game/state';
  import { seatColour } from '$features/seats/colours';
  import { GENERAL, hasArrived } from './sim';

  interface Props {
    general: GeneralState;
    /** True while this general is waiting for the tap that says where to go. */
    chosen: boolean;
    /** Set while the general can be given orders. */
    onchoose: (() => void) | null;
    /** While a seat is placing a work, a tap on a general is a tap on the field under them. */
    passthrough?: boolean;
  }
  let { general, chosen, onchoose, passthrough = false }: Props = $props();

  function tap(e: Event) {
    if (passthrough) return;
    // The tap is for the general, not for the field underneath.
    e.stopPropagation();
    onchoose?.();
  }
</script>

{#if !hasArrived(general)}
  <g
    class="destination"
    transform="translate({general.tx} {general.ty})"
    style="--seat:{seatColour(general.seat)}"
    data-testid="general-destination-{general.seat}"
    role="img"
    aria-label={`Where the general of seat ${general.seat} is going`}
  >
    <circle r="14" />
    <circle class="pin" r="4" />
  </g>
{/if}

<g
  class="general"
  class:chosen
  class:idle={!onchoose}
  style="transform: translate({general.x.toFixed(1)}px, {general.y.toFixed(1)}px); --seat:{seatColour(general.seat)}"
  data-testid="general-{general.seat}"
  data-chosen={chosen}
  data-striking={general.strikesAt > 0}
  data-out={general.outUntil > 0}
  role="button"
  tabindex="0"
  aria-label={`General of seat ${general.seat}`}
  aria-pressed={chosen}
  aria-disabled={!onchoose}
  onclick={tap}
  onkeydown={(e) => e.key === 'Enter' && tap(e)}
>
  <!-- Fighting: a red blaze around the general while a zombie is within reach. -->
  {#if general.strikesAt > 0}
    <circle class="blaze" r={GENERAL.radius + 4} />
  {/if}
  <circle class="halo" r={GENERAL.radius + 9} />
  <circle class="body" r={GENERAL.radius} />
  <!-- A five-pointed star: the general's badge. -->
  <path class="star" d="M0 -14 L4.1 -4.4 L14.3 -4.4 L6.1 2.4 L8.8 12.6 L0 6.8 L-8.8 12.6 L-6.1 2.4 L-14.3 -4.4 L-4.1 -4.4 Z" />
</g>

<style>
  .general {
    cursor: pointer;
    outline: none;
  }
  :global(.glide) .general {
    transition: transform 100ms linear;
  }
  /* Caught and carried home: faded until back in action. */
  .general[data-out='true'] {
    opacity: 0.35;
  }
  .general.idle {
    cursor: default;
  }
  @media (prefers-reduced-motion: reduce) {
    :global(.glide) .general {
      transition: none;
    }
  }
  .body {
    fill: var(--seat);
    stroke: #101815;
    stroke-width: 3;
  }
  .star {
    fill: #101815;
  }
  .halo {
    fill: none;
    stroke: #fff;
    stroke-width: 5;
    stroke-dasharray: 10 7;
    opacity: 0;
  }
  .blaze {
    fill: none;
    stroke: #e23b3b;
    stroke-width: 6;
    stroke-dasharray: 5 6;
  }
  .chosen .halo {
    opacity: 1;
  }
  .destination circle {
    fill: none;
    stroke: var(--seat);
    stroke-width: 4;
    stroke-dasharray: 6 5;
  }
  .destination .pin {
    fill: var(--seat);
    stroke: none;
  }
</style>
