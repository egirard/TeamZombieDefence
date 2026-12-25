<script lang="ts">
  import type { DefenderState } from '$lib/game/state';
  import { DEFENDER_RADIUS } from './rules';

  /** `full` is what a fresh defender of his kind and seat has. */
  let { defender, full }: { defender: DefenderState; full: number } = $props();

  // Like a headquarters, a defender who has been hurt wears his health as a ring: it reads from every side and needs no digits.
  const radius = DEFENDER_RADIUS + 12;
  const circumference = 2 * Math.PI * radius;
  const fraction = $derived(Math.max(0, defender.health) / full);
</script>

<g
  class="wounds"
  style="transform: translate({defender.x.toFixed(1)}px, {defender.y.toFixed(1)}px)"
  data-testid="wounds-{defender.id}"
  data-health={defender.health}
  role="img"
  aria-label={`Hurt: health ${defender.health} of ${full}`}
>
  <circle class="track" r={radius} />
  <circle class="health" r={radius} stroke-dasharray="{fraction * circumference} {circumference}" transform="rotate(-90)" />
</g>

<style>
  .wounds {
    pointer-events: none;
  }
  :global(.glide) .wounds {
    transition: transform 100ms linear;
  }
  @media (prefers-reduced-motion: reduce) {
    :global(.glide) .wounds {
      transition: none;
    }
  }
  .track {
    fill: none;
    stroke: #101815;
    stroke-width: 6;
  }
  .health {
    fill: none;
    stroke: #e23b3b;
    stroke-width: 4;
  }
</style>
