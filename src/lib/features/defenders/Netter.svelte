<script lang="ts">
  import type { DefenderState, ZombieState } from '$lib/game/state';
  import { seatColour } from '$features/seats/colours';
  import { NETTER } from './rules';

  /** `mark` is the zombie he is about to throw at, if any. */
  let { defender, mark }: { defender: DefenderState; mark: ZombieState | null } = $props();
</script>

<!-- How far he can throw from his post. -->
<circle class="range" cx={defender.px} cy={defender.py} r={NETTER.range} style="--seat:{seatColour(defender.seat)}" data-testid="range-{defender.id}" />

{#if mark}
  <!-- Swinging the net: a line from the net-thrower to his mark. -->
  <line class="aim" x1={defender.x} y1={defender.y} x2={mark.x.toFixed(1)} y2={mark.y.toFixed(1)} data-testid="aim-{defender.id}" />
{/if}

<g
  class="netter"
  transform="translate({defender.x} {defender.y})"
  style="--seat:{seatColour(defender.seat)}"
  data-testid="defender-{defender.id}"
  data-seat={defender.seat}
  data-kind="netter"
  data-aiming={mark !== null}
  role="img"
  aria-label={`Net-thrower of seat ${defender.seat}`}
>
  <!-- A disc of net: reads the same from every side. -->
  <circle class="body" r={NETTER.radius + 1} />
  <path class="mesh" d="M-12 -12L12 12M12 -12L-12 12M0 -17V17M-17 0H17" />
</g>

<style>
  .range {
    fill: none;
    stroke: var(--seat);
    stroke-opacity: 0.45;
    stroke-width: 2;
    stroke-dasharray: 2 7;
    pointer-events: none;
  }
  .aim {
    stroke: #f3e6b8;
    stroke-width: 2.5;
    stroke-dasharray: 9 5;
    pointer-events: none;
  }
  .body {
    fill: var(--seat);
    stroke: #101815;
    stroke-width: 3;
  }
  .mesh {
    stroke: #101815;
    stroke-width: 2;
  }
</style>
