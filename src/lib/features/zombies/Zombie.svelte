<script lang="ts">
  import type { ZombieState } from '$lib/game/state';
  import { SHAMBLER } from './sim';

  let { zombie }: { zombie: ZombieState } = $props();
</script>

<g
  class="zombie"
  style="transform: translate({zombie.x.toFixed(1)}px, {zombie.y.toFixed(1)}px)"
  data-testid="zombie-{zombie.id}"
  role="img"
  aria-label="Zombie"
>
  <circle class="body" r={SHAMBLER.radius} />
  <circle class="eye" cx="-4.5" cy="-2" r="2.6" />
  <circle class="eye" cx="4.5" cy="-2" r="2.6" />
  <path class="mouth" d="M-4.5 5h9" />
</g>

<style>
  .zombie {
    /* The simulation moves in ticks of 100 ms; the glide between them is only for the eye. */
    transition: transform 100ms linear;
  }
  @media (prefers-reduced-motion: reduce) {
    .zombie {
      transition: none;
    }
  }
  .body {
    fill: #7fae5b;
    stroke: #1d2a16;
    stroke-width: 2.5;
  }
  .eye {
    fill: #101815;
  }
  .mouth {
    stroke: #101815;
    stroke-width: 2;
    stroke-linecap: round;
  }
</style>
