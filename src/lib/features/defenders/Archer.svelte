<script lang="ts">
  import type { DefenderState, ZombieState } from '$lib/game/state';
  import { seatColour } from '$features/seats/colours';
  import { ARCHER } from './rules';

  /** `mark` is the zombie he is aiming at, if any; `range` how far his seat's archers shoot. */
  let { defender, mark, range = ARCHER.range }: { defender: DefenderState; mark: ZombieState | null; range?: number } = $props();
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
