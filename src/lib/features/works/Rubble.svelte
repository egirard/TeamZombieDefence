<script lang="ts">
  import type { RubbleState } from '$lib/game/state';

  let { rubble }: { rubble: RubbleState } = $props();
</script>

<!-- A wall that would have sealed the zombies in fell down as it was finished: a line of scattered stones for a while. -->
<g class="rubble" data-testid="rubble-{rubble.id}" data-seat={rubble.seat} role="img" aria-label="Rubble of a wall that crumbled: it would have left the zombies no way out">
  <line class="scatter" x1={rubble.ax} y1={rubble.ay} x2={rubble.bx.toFixed(1)} y2={rubble.by.toFixed(1)} />
  <line class="stones" x1={rubble.ax} y1={rubble.ay} x2={rubble.bx.toFixed(1)} y2={rubble.by.toFixed(1)} />
</g>

<style>
  .rubble {
    pointer-events: none;
  }
  .scatter {
    stroke: #6f6a60;
    stroke-width: 22;
    stroke-linecap: round;
    stroke-dasharray: 0.1 17;
  }
  .stones {
    stroke: #cfc8b8;
    stroke-width: 9;
    stroke-linecap: round;
    stroke-dasharray: 0.1 11;
  }
</style>
