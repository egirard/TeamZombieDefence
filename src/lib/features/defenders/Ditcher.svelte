<script lang="ts">
  import type { DefenderState } from '$lib/game/state';
  import { seatColour } from '$features/seats/colours';
  import { DITCHER } from './rules';

  let { defender }: { defender: DefenderState } = $props();
  const r = DITCHER.radius;
</script>

<g
  class="ditcher"
  style="transform: translate({defender.x.toFixed(1)}px, {defender.y.toFixed(1)}px); --seat:{seatColour(defender.seat)}"
  data-testid="defender-{defender.id}"
  data-seat={defender.seat}
  data-kind="ditcher"
  data-digging={defender.quarry !== null}
  data-work={defender.quarry ?? ''}
  data-doing={defender.doing}
  data-turned={defender.turned}
  role="img"
  aria-label={`Ditch digger of seat ${defender.seat}`}
>
  <!-- A square with rounded corners: no fighter's shape. -->
  <rect class="body" x={-r} y={-r} width={r * 2} height={r * 2} rx="6" />
  <!-- The trench he digs, as on his control: level ground, a dip, level ground. It reads the same from both long sides. -->
  <path class="trench" d="M-9 -4 h5 l1.5 8 h5 l1.5 -8 h5" />
</g>

<style>
  :global(.glide) .ditcher {
    transition: transform 100ms linear;
  }
  @media (prefers-reduced-motion: reduce) {
    :global(.glide) .ditcher {
      transition: none;
    }
  }
  .body {
    fill: var(--seat);
    stroke: #101815;
    stroke-width: 3;
    stroke-linejoin: round;
  }
  .trench {
    fill: none;
    stroke: #101815;
    stroke-width: 3;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
