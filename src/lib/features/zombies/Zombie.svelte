<script lang="ts">
  import type { ZombieState } from '$lib/game/state';
  import { TIERS } from './sim';

  let { zombie }: { zombie: ZombieState } = $props();
</script>

<g
  class="zombie"
  style="transform: translate({zombie.x.toFixed(1)}px, {zombie.y.toFixed(1)}px)"
  data-testid="zombie-{zombie.id}"
  data-kind={zombie.kind}
  data-mood={zombie.mood}
  role="img"
  aria-label={`${zombie.kind === 'shambler' ? 'Zombie' : `Zombie, a ${zombie.kind}`}, ${zombie.mood}`}
>
  <circle class="body" r={TIERS[zombie.kind].radius} />
  <circle class="eye" cx="-4.5" cy="-2" r="2.6" />
  <circle class="eye" cx="4.5" cy="-2" r="2.6" />
  <path class="mouth" d="M-4.5 5h9" />
</g>

<style>
  /* The simulation moves in ticks of 100 ms; the glide between them is only for the eye, and
     only while the table's own clock is running (the board is marked `glide`). */
  :global(.glide) .zombie {
    transition: transform 100ms linear;
  }
  @media (prefers-reduced-motion: reduce) {
    :global(.glide) .zombie {
      transition: none;
    }
  }
  .body {
    fill: #7fae5b;
    stroke: #1d2a16;
    stroke-width: 2.5;
  }
  /* A runner is a sallow yellow with a bright rim: quicker and sharper-eyed than the green shamblers. */
  .zombie[data-kind='runner'] .body {
    fill: #e0c95a;
    stroke: #fff3b0;
  }
  .eye {
    fill: #101815;
  }
  /* A zombie that has noticed a target stares at it with red eyes. */
  .zombie[data-mood='approach'] .eye,
  .zombie[data-mood='attack'] .eye {
    fill: #e23b3b;
  }
  /* One that is running from a defender has wide white eyes. */
  .zombie[data-mood='flee'] .eye {
    fill: #fff;
    stroke: #101815;
    stroke-width: 1.5;
  }
  .zombie[data-mood='attack'] .body {
    fill: #a9c44f;
  }
  .mouth {
    stroke: #101815;
    stroke-width: 2;
    stroke-linecap: round;
  }
</style>
