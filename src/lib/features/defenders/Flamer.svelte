<script lang="ts">
  import type { DefenderState, ZombieState } from '$lib/game/state';
  import { seatColour } from '$features/seats/colours';
  import { FLAMER } from './rules';

  /** `mark` is the zombie he has turned to, if any; `range` how far his seat's flames reach. */
  let { defender, mark, range = FLAMER.range }: { defender: DefenderState; mark: ZombieState | null; range?: number } = $props();

  // The cone of flame: from his post, 30 degrees either side of the line to his mark, out to his range.
  const cone = $derived.by(() => {
    if (!mark) return null;
    const d = Math.hypot(mark.x - defender.px, mark.y - defender.py);
    if (d === 0) return null;
    const ux = (mark.x - defender.px) / d;
    const uy = (mark.y - defender.py) / d;
    const side = Math.sqrt(1 - FLAMER.spread * FLAMER.spread);
    const edge = (sign: number) => `${(defender.px + range * (FLAMER.spread * ux - sign * side * uy)).toFixed(1)} ${(defender.py + range * (FLAMER.spread * uy + sign * side * ux)).toFixed(1)}`;
    return `M${defender.px} ${defender.py} L${edge(-1)} A${range} ${range} 0 0 1 ${edge(1)} Z`;
  });
</script>

<!-- How far his flame reaches from his post. -->
<circle class="range" cx={defender.px} cy={defender.py} r={range} style="--seat:{seatColour(defender.seat)}" data-testid="range-{defender.id}" />

{#if cone}
  <!-- The flame, towards his mark: everything in it burns. -->
  <path class="flame" d={cone} data-testid="flame-{defender.id}" />
{/if}

<g
  class="flamer"
  transform="translate({defender.x} {defender.y})"
  style="--seat:{seatColour(defender.seat)}"
  data-testid="defender-{defender.id}"
  data-seat={defender.seat}
  data-kind="flamer"
  data-burning={mark !== null}
  role="img"
  aria-label={`Flamethrower of seat ${defender.seat}`}
>
  <!-- A diamond with a spark at its heart: reads the same from every side. -->
  <path class="body" d="M0 -{FLAMER.radius + 4} L{FLAMER.radius + 4} 0 L0 {FLAMER.radius + 4} L-{FLAMER.radius + 4} 0 Z" />
  <path class="spark" d="M0 -9 L3 -3 L9 0 L3 3 L0 9 L-3 3 L-9 0 L-3 -3 Z" />
</g>

<style>
  .range {
    fill: none;
    stroke: var(--seat);
    stroke-opacity: 0.45;
    stroke-width: 2;
    stroke-dasharray: 14 5 2 5;
    pointer-events: none;
  }
  .flame {
    fill: #ff8a2a;
    fill-opacity: 0.55;
    stroke: #ffd36b;
    stroke-width: 2.5;
    stroke-linejoin: round;
    pointer-events: none;
  }
  .body {
    fill: var(--seat);
    stroke: #101815;
    stroke-width: 3;
  }
  .spark {
    fill: #101815;
  }
</style>
