<script lang="ts">
  import type { DefenderState, ZombieState } from '$lib/game/state';
  import { seatColour } from '$features/seats/colours';
  import { ARCHER, DEFENDER_RADIUS } from './rules';
  import { arrowAt, reloaded as reloadedAt } from './arrows';

  /**
   * `mark` is the zombie he is aiming at, if any; `range` how far his seat's archers shoot; `tick` the battle's; `every` how many ticks he takes
   * to reload; `counted` whether his arrows are (he then wears his quiver as the inner ring, and the reload ring goes outside his wounds).
   */
  let {
    defender,
    mark,
    range = ARCHER.range,
    tick = 0,
    every = ARCHER.shootEvery,
    counted = false
  }: { defender: DefenderState; mark: ZombieState | null; range?: number; tick?: number; every?: number; counted?: boolean } = $props();

  // While he has a zombie in range he is reloading: a ring about him fills from the top, and the arrow flies when it closes.
  const radius = $derived(DEFENDER_RADIUS + (counted ? 18 : 6));
  const circumference = $derived(2 * Math.PI * radius);
  const reloaded = $derived(reloadedAt(defender, tick, every));

  // The arrow he last loosed, for the few ticks it is on its way: a red dot along the line to where it struck.
  const arrow = $derived(arrowAt(defender, tick));
</script>

<!-- How far he can shoot from his post. -->
<circle
  class="range"
  cx={defender.px}
  cy={defender.py}
  r={range}
  style="--seat:{seatColour(defender.seat)}"
  data-testid="range-{defender.id}"
/>

{#if mark}
  <!-- Taking aim: a line from the archer to his mark. -->
  <line class="aim" x1={defender.x} y1={defender.y} x2={mark.x.toFixed(1)} y2={mark.y.toFixed(1)} data-testid="aim-{defender.id}" />
{/if}

{#if arrow}
  <circle class="arrow" r="6" style="transform: translate({arrow.x.toFixed(1)}px, {arrow.y.toFixed(1)}px)" data-testid="arrow-{defender.id}" />
{/if}

{#if reloaded !== null}
  <g
    class="reload"
    transform="translate({defender.x} {defender.y})"
    data-testid="reload-{defender.id}"
    data-reloaded={reloaded.toFixed(2)}
    role="img"
    aria-label={`Reloading: ${Math.round(reloaded * 100)}%`}
  >
    <circle class="track" r={radius} />
    <circle class="drawn" r={radius} stroke-dasharray="{reloaded * circumference} {circumference}" transform="rotate(-90)" />
  </g>
{/if}

<g
  class="archer"
  transform="translate({defender.x} {defender.y})"
  style="--seat:{seatColour(defender.seat)}"
  data-testid="defender-{defender.id}"
  data-seat={defender.seat}
  data-kind="archer"
  data-aiming={mark !== null}
  role="img"
  aria-label={`Archer of seat ${defender.seat}`}
>
  <!-- A hexagon with a ring and a dot, a target: reads the same from every side. -->
  <path class="body" d="M0 -{ARCHER.radius + 2} L15.6 -9 L15.6 9 L0 {ARCHER.radius + 2} L-15.6 9 L-15.6 -9 Z" />
  <circle class="ring" r="7.5" />
  <circle class="dot" r="2.5" />
</g>

<style>
  .range {
    fill: none;
    stroke: var(--seat);
    stroke-opacity: 0.45;
    stroke-width: 2;
    stroke-dasharray: 10 8;
    pointer-events: none;
  }
  .aim {
    stroke: #f3e6b8;
    stroke-width: 2.5;
    stroke-dasharray: 3 6;
    pointer-events: none;
  }
  .arrow {
    fill: #e5484d;
    stroke: #101815;
    stroke-width: 2;
    pointer-events: none;
  }
  :global(.glide) .arrow {
    transition: transform 100ms linear;
  }
  .reload {
    pointer-events: none;
  }
  .track {
    fill: none;
    stroke: #101815;
    stroke-width: 5;
  }
  .drawn {
    fill: none;
    stroke: #f3e6b8;
    stroke-width: 3;
  }
  :global(.glide) .drawn {
    transition: stroke-dasharray 100ms linear;
  }
  @media (prefers-reduced-motion: reduce) {
    :global(.glide) .arrow,
    :global(.glide) .drawn {
      transition: none;
    }
  }
  .body {
    fill: var(--seat);
    stroke: #101815;
    stroke-width: 3;
  }
  .ring {
    fill: none;
    stroke: #101815;
    stroke-width: 3;
  }
  .dot {
    fill: #101815;
  }
</style>
