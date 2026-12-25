<script lang="ts">
  import type { DefenderState } from '$lib/game/state';
  import { DEFENDER_RADIUS } from './rules';

  /** `full` is what a fresh defender of his kind and seat has. */
  let { defender, full }: { defender: DefenderState; full: number } = $props();

  // What a defender has left of his blows, arrows, nets or bursts, as a pale ring close about him that runs down as he uses them. Inside the red ring of his wounds.
  const radius = DEFENDER_RADIUS + 6;
  const circumference = 2 * Math.PI * radius;
  const fraction = $derived(Math.max(0, defender.supply) / full);
</script>

<g
  class="supply"
  style="transform: translate({defender.x.toFixed(1)}px, {defender.y.toFixed(1)}px)"
  data-testid="supply-{defender.id}"
  data-supply={defender.supply}
  role="img"
  aria-label={`Supply ${defender.supply} of ${full}`}
>
  <circle class="track" r={radius} />
  <circle class="left" r={radius} stroke-dasharray="{fraction * circumference} {circumference}" transform="rotate(-90)" />
</g>

<style>
  .supply {
    pointer-events: none;
  }
  :global(.glide) .supply {
    transition: transform 100ms linear;
  }
  @media (prefers-reduced-motion: reduce) {
    :global(.glide) .supply {
      transition: none;
    }
  }
  .track {
    fill: none;
    stroke: #101815;
    stroke-width: 5;
  }
  .left {
    fill: none;
    stroke: #e8d8b0;
    stroke-width: 3;
  }
</style>
