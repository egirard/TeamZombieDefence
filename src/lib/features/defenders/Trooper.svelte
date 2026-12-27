<script lang="ts">
  import type { DefenderState } from '$lib/game/state';
  import { seatColour } from '$features/seats/colours';
  import { TROOPER } from './rules';

  let { defender }: { defender: DefenderState } = $props();
  // A square stood on its corner, as big across its flats as the other defenders.
  const r = TROOPER.radius + 4;
</script>

<g
  class="trooper"
  style="transform: translate({defender.x.toFixed(1)}px, {defender.y.toFixed(1)}px); --seat:{seatColour(defender.seat)}"
  data-testid="defender-{defender.id}"
  data-seat={defender.seat}
  data-kind="trooper"
  data-marching={defender.quarry !== null}
  role="img"
  aria-label={`Trooper of seat ${defender.seat}`}
>
  <path class="body" d="M0 -{r} L{r} 0 L0 {r} L-{r} 0 Z" />
  <!-- One upright cross: reads the same from every side, and is not the sentry's crossed blades. -->
  <path class="blade" d="M0 -8 V8 M-8 0 H8" />
</g>

<style>
  :global(.glide) .trooper {
    transition: transform 100ms linear;
  }
  @media (prefers-reduced-motion: reduce) {
    :global(.glide) .trooper {
      transition: none;
    }
  }
  .body {
    fill: var(--seat);
    stroke: #101815;
    stroke-width: 3;
    stroke-linejoin: round;
  }
  .blade {
    stroke: #101815;
    stroke-width: 4;
    stroke-linecap: round;
  }
</style>
