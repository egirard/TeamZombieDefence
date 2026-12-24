<script lang="ts">
  import { HOLE } from './world';

  // A ragged pit: mounds of thrown-up earth around a black mouth.
  const mounds = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
    const r = HOLE.radius + (i % 2 ? 2 : 8);
    const a = (i / 8) * 2 * Math.PI + 0.3;
    return { cx: Math.round(Math.cos(a) * r), cy: Math.round(Math.sin(a) * r), r: i % 3 ? 15 : 19 };
  });
</script>

<g class="hole" transform="translate({HOLE.x} {HOLE.y})" data-testid="hole" role="img" aria-label="Zombie hole">
  {#each mounds as m}
    <circle class="mound" cx={m.cx} cy={m.cy} r={m.r} />
  {/each}
  <circle class="rim" r={HOLE.radius + 4} />
  <circle class="mouth" r={HOLE.radius - 6} data-testid="hole-mouth" />
</g>

<style>
  .mound {
    fill: #4a3b2a;
    stroke: #2b2118;
    stroke-width: 2;
  }
  .rim {
    fill: #2b2118;
  }
  .mouth {
    fill: #050706;
  }
</style>
