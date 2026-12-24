<script lang="ts">
  import type { GraveState } from '$lib/game/state';
  import { GRAVE } from './graves';

  let { grave }: { grave: GraveState } = $props();
</script>

<!-- Where a zombie died: a pale cross, and the ring that stalkers will not step inside. -->
<g class="grave" transform="translate({grave.x.toFixed(1)} {grave.y.toFixed(1)})" data-testid="grave-{grave.id}" role="img" aria-label="A zombie died here: stalkers keep away">
  <circle class="dread" r={GRAVE.dread} />
  <path class="cross" d="M-6 -6L6 6M6 -6L-6 6" />
</g>

<style>
  .grave {
    pointer-events: none;
  }
  .dread {
    fill: none;
    stroke: #b9b2a0;
    stroke-opacity: 0.65;
    stroke-width: 2;
    stroke-dasharray: 1 8;
    stroke-linecap: round;
  }
  .cross {
    stroke: #b9b2a0;
    stroke-width: 3;
    stroke-linecap: round;
  }
</style>
