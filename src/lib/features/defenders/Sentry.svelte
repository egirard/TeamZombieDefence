<script lang="ts">
  import type { DefenderState } from '$lib/game/state';
  import { seatColour } from '$features/seats/colours';
  import { SENTRY } from './rules';

  let { defender }: { defender: DefenderState } = $props();
  const away = $derived(defender.x !== defender.px || defender.y !== defender.py);
</script>

<!-- The circle he guards, around his post. -->
<circle
  class="guard"
  cx={defender.px}
  cy={defender.py}
  r={SENTRY.guard}
  style="--seat:{seatColour(defender.seat)}"
  data-testid="guard-{defender.id}"
/>

<g
  class="sentry"
  style="transform: translate({defender.x.toFixed(1)}px, {defender.y.toFixed(1)}px); --seat:{seatColour(defender.seat)}"
  data-testid="defender-{defender.id}"
  data-seat={defender.seat}
  data-away={away}
  role="img"
  aria-label={`Sentry of seat ${defender.seat}`}
>
  <rect class="body" x={-SENTRY.radius} y={-SENTRY.radius} width={SENTRY.radius * 2} height={SENTRY.radius * 2} rx="6" />
  <!-- Crossed blades: reads the same from every side. -->
  <path class="blade" d="M-9 -9 L9 9 M9 -9 L-9 9" />
</g>

<style>
  .guard {
    fill: var(--seat);
    fill-opacity: 0.05;
    stroke: var(--seat);
    stroke-opacity: 0.35;
    stroke-width: 2;
    pointer-events: none;
  }
  :global(.glide) .sentry {
    transition: transform 100ms linear;
  }
  @media (prefers-reduced-motion: reduce) {
    :global(.glide) .sentry {
      transition: none;
    }
  }
  .body {
    fill: var(--seat);
    stroke: #101815;
    stroke-width: 3;
  }
  .blade {
    stroke: #101815;
    stroke-width: 4;
    stroke-linecap: round;
  }
</style>
