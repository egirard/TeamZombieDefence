<script lang="ts">
  import type { HqState } from '$lib/game/state';
  import { seatColour } from '$features/seats/colours';
  import { HQ_MAX_HEALTH, HQ_RADIUS } from './placement';

  let { hq }: { hq: HqState } = $props();

  // Health is a ring around the keep: it reads from every side and needs no digits.
  const ringRadius = HQ_RADIUS + 10;
  const circumference = 2 * Math.PI * ringRadius;
  const fraction = $derived(Math.max(0, hq.health) / HQ_MAX_HEALTH);
</script>

<g
  class="hq"
  transform="translate({hq.x} {hq.y})"
  style="--seat:{seatColour(hq.seat)}"
  data-testid="hq-{hq.seat}"
  data-health={hq.health}
  data-fallen={hq.health <= 0}
  role="img"
  aria-label={`Headquarters of seat ${hq.seat}, health ${hq.health} of ${HQ_MAX_HEALTH}`}
>
  <circle class="track" r={ringRadius} />
  <circle class="health" r={ringRadius} stroke-dasharray="{fraction * circumference} {circumference}" transform="rotate(-90)" />
  <circle class="yard" r={HQ_RADIUS} />
  <!-- A keep seen from above: four corner towers around a square hall. -->
  <rect class="hall" x="-20" y="-20" width="40" height="40" rx="4" />
  {#each [[-22, -22], [22, -22], [22, 22], [-22, 22]] as [cx, cy]}
    <circle class="tower" {cx} {cy} r="10" />
  {/each}
</g>

<style>
  .track {
    fill: none;
    stroke: #101815;
    stroke-width: 9;
  }
  .health {
    fill: none;
    stroke: var(--seat);
    stroke-width: 9;
  }
  .yard {
    fill: #3a4a40;
    stroke: #101815;
    stroke-width: 3;
  }
  .hall {
    fill: var(--seat);
    stroke: #101815;
    stroke-width: 3;
  }
  .tower {
    fill: var(--seat);
    stroke: #101815;
    stroke-width: 3;
  }
  /* Fallen: the colour is gone and the ring is a red wound. */
  .hq[data-fallen='true'] .hall,
  .hq[data-fallen='true'] .tower {
    fill: #4d4d4d;
  }
  .hq[data-fallen='true'] .track {
    stroke: #c0392b;
  }
</style>
