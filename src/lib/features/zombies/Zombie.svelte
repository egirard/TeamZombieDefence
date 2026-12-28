<script lang="ts">
  import type { ZombieState } from '$lib/game/state';
  import { TIERS } from './sim';

  /** `held`: caught in a net at the tick being shown. */
  /** `picture`: not a zombie on the field but a picture of its kind, as a wave's announcement shows. */
  let { zombie, held = false, picture = false }: { zombie: ZombieState; held?: boolean; picture?: boolean } = $props();
</script>

<g
  class="zombie"
  style="transform: translate({zombie.x.toFixed(1)}px, {zombie.y.toFixed(1)}px)"
  data-testid={picture ? `picture-${zombie.id}` : `zombie-${zombie.id}`}
  data-kind={zombie.kind}
  data-mood={zombie.mood}
  data-held={held}
  role="img"
  aria-hidden={picture}
  aria-label={`${zombie.kind === 'shambler' ? 'Zombie' : `Zombie, a ${zombie.kind}`}, ${zombie.mood}`}
>
  <circle class="body" r={TIERS[zombie.kind].radius} />
  <circle class="eye" cx="-4.5" cy="-2" r="2.6" />
  <circle class="eye" cx="4.5" cy="-2" r="2.6" />
  <path class="mouth" d="M-4.5 5h9" />
  {#if held}
    <!-- The net over it. -->
    <circle class="net" r="17" />
    <path class="net" d="M-12 -12L12 12M12 -12L-12 12M0 -17V17M-17 0H17" />
  {/if}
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
  /* A stalker is a cold violet with a dark rim: it watches from further off still and keeps clear of the dead. */
  .zombie[data-kind='stalker'] .body {
    fill: #a78bda;
    stroke: #2a1d4a;
  }
  /* A brute is big and the colour of rust, with a heavy black rim: it comes at defenders, not away. */
  .zombie[data-kind='brute'] .body {
    fill: #c8623f;
    stroke: #101815;
    stroke-width: 4;
  }
  /* A digger is the brown of turned earth with a pale rim: it makes for ditches and fills them in. */
  .zombie[data-kind='digger'] .body {
    fill: #9c6b3a;
    stroke: #e8d8b0;
  }
  /* A breaker is the grey of stone with a white rim: it makes for walls and breaks them down. */
  .zombie[data-kind='breaker'] .body {
    fill: #9aa5ad;
    stroke: #ffffff;
  }
  /* A ladder zombie is a dark teal with a rim the colour of its ladder: it makes for walls and holds a ladder over them for the rest. */
  .zombie[data-kind='ladder'] .body {
    fill: #1f8f86;
    stroke: #f0d9a0;
  }
  .eye {
    fill: #101815;
  }
  /* A zombie that has noticed a target stares at it with red eyes. */
  .zombie[data-mood='approach'] .eye,
  .zombie[data-mood='attack'] .eye {
    fill: #e23b3b;
  }
  /* A hungry one, marching on a headquarters it cannot see yet, has eyes of amber. */
  .zombie[data-mood='hunt'] .eye {
    fill: #ffb020;
  }
  /* One that is running from a defender has wide white eyes. */
  .zombie[data-mood='flee'] .eye {
    fill: #fff;
    stroke: #101815;
    stroke-width: 1.5;
  }
  /* One caught in a pit is down in it: half seen, with a broken rim. */
  .zombie[data-mood='trapped'] .body {
    fill-opacity: 0.5;
    stroke-dasharray: 5 4;
  }
  .zombie[data-kind='shambler'][data-mood='attack'] .body {
    fill: #a9c44f;
  }
  .net {
    fill: none;
    stroke: #f3e6b8;
    stroke-width: 2;
  }
  .mouth {
    stroke: #101815;
    stroke-width: 2;
    stroke-linecap: round;
  }
</style>
