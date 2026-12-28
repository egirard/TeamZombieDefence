<script lang="ts">
  import type { WorkState } from '$lib/game/state';
  import { seatColour } from '$features/seats/colours';
  import { builtFraction, DITCH } from './rules';

  /** `tick` is the tick being shown: a ditch is dug from its near end to its far end, and is a ditch as far as it is dug. */
  /** `full` is the health a new work of this kind and seat has. */
  /** `banks`: only the thrown-up earth is drawn, to lie under every trench; without it, everything else. */
  let { work, tick, full = DITCH.health, banks = false }: { work: WorkState; tick: number; full?: number; banks?: boolean } = $props();

  const built = $derived(builtFraction(work, tick));
  const mx = $derived((work.ax + (work.bx - work.ax) * built).toFixed(1));
  const my = $derived((work.ay + (work.by - work.ay) * built).toFixed(1));
  // A digger fills it in a third at a time: the earth is shown thrown back in from the near end.
  const filled = $derived(1 - work.health / full);
  const fx = $derived((work.ax + (work.bx - work.ax) * filled).toFixed(1));
  const fy = $derived((work.ay + (work.by - work.ay) * filled).toFixed(1));
</script>

{#if banks}
  {#if built > 0}
    <line class="bank" x1={work.ax} y1={work.ay} x2={mx} y2={my} stroke-width={DITCH.width} />
  {/if}
{:else}
<g
  class="ditch"
  style="--seat:{seatColour(work.seat)}"
  data-testid="work-{work.id}"
  data-kind="ditch"
  data-seat={work.seat}
  data-done={built === 1}
  data-health={work.health}
  role="img"
  aria-label={built === 1 ? 'Ditch' : `Ditch being dug, ${Math.round(built * 100)}% done`}
>
  {#if built < 1}
    <!-- Where it will run, in the colour of the player who ordered it. -->
    <line class="plan" x1={work.ax} y1={work.ay} x2={work.bx.toFixed(1)} y2={work.by.toFixed(1)} />
  {/if}
  {#if built > 0}
    <line class="trench" x1={work.ax} y1={work.ay} x2={mx} y2={my} stroke-width={DITCH.width - 12} />
  {/if}
  {#if filled > 0}
    <line class="fill" x1={work.ax} y1={work.ay} x2={fx} y2={fy} stroke-width={DITCH.width - 12} data-testid="work-fill-{work.id}" />
  {/if}
</g>
{/if}

<style>
  .ditch,
  .bank {
    pointer-events: none;
  }
  .plan {
    stroke: var(--seat);
    stroke-opacity: 0.7;
    stroke-width: 3;
    stroke-dasharray: 6 10;
    stroke-linecap: round;
  }
  /* Thrown-up earth either side of a dark trench. */
  .bank {
    stroke: #8a6a48;
    stroke-linecap: round;
  }
  .trench {
    stroke: #0e0b08;
    stroke-linecap: round;
  }
  /* Filled in again by a digger: the trench is earth once more. */
  .fill {
    stroke: #8a6a48;
    stroke-linecap: round;
  }
</style>
