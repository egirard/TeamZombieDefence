<script lang="ts">
  import type { Ladder } from './ladders';

  let { ladder }: { ladder: Ladder } = $props();

  // From the zombie holding it, over the wall, and as far down the other side.
  const far = $derived({ x: 2 * ladder.x - ladder.zx, y: 2 * ladder.y - ladder.zy });
  const length = $derived(Math.hypot(far.x - ladder.zx, far.y - ladder.zy) || 1);
  const side = $derived({ x: (-(far.y - ladder.zy) / length) * 7, y: ((far.x - ladder.zx) / length) * 7 });
</script>

<!-- A ladder a zombie holds against a wall: the others climb over here. -->
<g class="ladder" data-testid="ladder-{ladder.id}" data-wall={ladder.wall} role="img" aria-label="Ladder over a wall, held by a zombie">
  <line class="rungs" x1={ladder.zx.toFixed(1)} y1={ladder.zy.toFixed(1)} x2={far.x.toFixed(1)} y2={far.y.toFixed(1)} />
  <line class="rail" x1={(ladder.zx + side.x).toFixed(1)} y1={(ladder.zy + side.y).toFixed(1)} x2={(far.x + side.x).toFixed(1)} y2={(far.y + side.y).toFixed(1)} />
  <line class="rail" x1={(ladder.zx - side.x).toFixed(1)} y1={(ladder.zy - side.y).toFixed(1)} x2={(far.x - side.x).toFixed(1)} y2={(far.y - side.y).toFixed(1)} />
</g>

<style>
  .ladder {
    pointer-events: none;
  }
  .rungs {
    stroke: #f0d9a0;
    stroke-width: 14;
    stroke-dasharray: 2.5 5.5;
  }
  .rail {
    stroke: #f0d9a0;
    stroke-width: 3;
    stroke-linecap: round;
  }
</style>
