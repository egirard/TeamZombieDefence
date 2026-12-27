<script lang="ts">
  import { HOLE } from '$features/map/world';
  import type { ZombieKind } from '$lib/game/state';
  import { rotationFor, type Edge } from '$lib/tabletop/seats';
  import Zombie from './Zombie.svelte';
  import { TIERS, ZOMBIE_NAMES } from './sim';

  /** The wave that has just begun, the kinds it brings for the first time, and the edges with a player to read it. */
  let { wave, kinds, edges }: { wave: number; kinds: ZombieKind[]; edges: Edge[] } = $props();

  const names = $derived(kinds.map((kind) => ZOMBIE_NAMES[kind]).join(' and the '));
  // A picture of each newcomer, as it is drawn on the field, in a row to the left of its name.
  const picture = (kind: ZombieKind, i: number) => ({ id: `${kind}`, kind, born: 0, x: -84 + i * 30, y: 38, dx: 0, dy: 0, legEnds: 0, mood: 'wander' as const, health: TIERS[kind].health, strikesAt: 0, heldUntil: 0 });
</script>

<!-- A wave's name and its newcomer, beside the hole where nobody can be posted, once for each edge that has a player and facing that player. -->
{#each edges as edge (edge)}
  <g
    class="banner"
    transform="translate({HOLE.x} {HOLE.y}) rotate({rotationFor(edge)}) translate(0 108)"
    data-testid="wave-banner-{edge}"
    data-wave={wave}
    data-kinds={kinds.join(' ')}
    role="status"
    aria-label={kinds.length ? `Wave ${wave}: introducing the ${names}` : `Wave ${wave}`}
  >
    <rect class="back" x="-104" y="0" width="208" height="56" rx="12" />
    <text class="wave" x="0" y="19">{kinds.length ? `Wave ${wave}: introducing` : `Wave ${wave}`}</text>
    {#each kinds as kind, i (kind)}
      <Zombie zombie={picture(kind, i)} picture />
    {/each}
    {#if kinds.length}
      <text class="name" x={-64 + (kinds.length - 1) * 30} y="45">the {names}</text>
    {/if}
  </g>
{/each}

<style>
  .banner {
    pointer-events: none;
  }
  .back {
    fill: rgb(20 29 26 / 0.88);
    stroke: #f3e6b8;
    stroke-width: 2;
  }
  text {
    fill: #f3e6b8;
    font-family: 'Inter', sans-serif;
  }
  .wave {
    font-size: 15px;
    text-anchor: middle;
  }
  .name {
    font-size: 20px;
    font-weight: 700;
    text-anchor: start;
  }
</style>
