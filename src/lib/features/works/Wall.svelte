<script lang="ts">
  import type { WorkState } from '$lib/game/state';
  import { seatColour } from '$features/seats/colours';
  import { builtFraction, WALL } from './rules';

  /** `tick` is the tick being shown: a wall is raised from its near end to its far end. */
  /** `full` is the health a new work of this kind and seat has. */
  let { work, tick, full = WALL.health }: { work: WorkState; tick: number; full?: number } = $props();

  const built = $derived(builtFraction(work, tick));
  const mx = $derived((work.ax + (work.bx - work.ax) * built).toFixed(1));
  const my = $derived((work.ay + (work.by - work.ay) * built).toFixed(1));
</script>

<g
  class="wall"
  style="--seat:{seatColour(work.seat)}"
  data-testid="work-{work.id}"
  data-kind="wall"
  data-seat={work.seat}
  data-done={built === 1}
  data-health={work.health}
  role="img"
  aria-label={built === 1 ? 'Wall' : `Wall being built, ${Math.round(built * 100)}% done`}
>
  {#if built < 1}
    <!-- Where it will stand, in the colour of the player who ordered it. -->
    <line class="plan" x1={work.ax} y1={work.ay} x2={work.bx.toFixed(1)} y2={work.by.toFixed(1)} />
  {/if}
  {#if built > 0}
    <line class="edge" x1={work.ax} y1={work.ay} x2={mx} y2={my} stroke-width={WALL.width} />
    <line class="stone" x1={work.ax} y1={work.ay} x2={mx} y2={my} stroke-width={WALL.width - 5} />
    <line class="joints" x1={work.ax} y1={work.ay} x2={mx} y2={my} stroke-width={WALL.width - 5} />
    {#if work.health < full}
      <!-- Breakers have been at it: black breaches along it, closer together the less of it is left. -->
      <line class="breach" x1={work.ax} y1={work.ay} x2={mx} y2={my} stroke-width={WALL.width} stroke-dasharray="5 {work.health * 9}" data-testid="work-breach-{work.id}" />
    {/if}
  {/if}
</g>

<style>
  .wall {
    pointer-events: none;
  }
  .plan {
    stroke: var(--seat);
    stroke-opacity: 0.7;
    stroke-width: 3;
    stroke-dasharray: 6 10;
    stroke-linecap: round;
  }
  .edge {
    stroke: #101815;
  }
  /* Pale stone, cut across by its joints. */
  .stone {
    stroke: #cfc8b8;
  }
  .joints {
    stroke: #101815;
    stroke-dasharray: 1.5 14;
  }
  /* Still going up: grey, so a finished wall reads as the one that stops them. */
  .wall[data-done='false'] .stone {
    stroke: #7d7a72;
  }
  .breach {
    stroke: #101815;
  }
</style>
