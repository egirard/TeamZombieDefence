<script lang="ts">
  import type { DefenderState } from '$lib/game/state';
  import { seatColour } from '$features/seats/colours';
  import { WALLER } from './rules';

  let { defender }: { defender: DefenderState } = $props();
  const r = WALLER.radius;
</script>

<g
  class="waller"
  style="transform: translate({defender.x.toFixed(1)}px, {defender.y.toFixed(1)}px); --seat:{seatColour(defender.seat)}"
  data-testid="defender-{defender.id}"
  data-seat={defender.seat}
  data-kind="waller"
  data-building={defender.quarry !== null}
  data-work={defender.quarry ?? ''}
  data-doing={defender.doing}
  data-turned={defender.turned}
  role="img"
  aria-label={`Wall builder of seat ${defender.seat}`}
>
  <!-- A square with rounded corners: no fighter's shape. -->
  <rect class="body" x={-r} y={-r} width={r * 2} height={r * 2} rx="6" />
  <!-- The wall he raises, as on his control: two courses of stone. It reads the same from every side. -->
  <path class="courses" d="M-9 -6 h18 v12 h-18 z M-9 0 h18 M0 -6 v6 M-4.5 0 v6 M4.5 0 v6" />
</g>

<style>
  :global(.glide) .waller {
    transition: transform 100ms linear;
  }
  @media (prefers-reduced-motion: reduce) {
    :global(.glide) .waller {
      transition: none;
    }
  }
  .body {
    fill: var(--seat);
    stroke: #101815;
    stroke-width: 3;
    stroke-linejoin: round;
  }
  .courses {
    fill: none;
    stroke: #101815;
    stroke-width: 3;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
