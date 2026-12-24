<script lang="ts">
  import { onMount } from 'svelte';
  import { openGame, type Game } from '$lib/game/store';
  import type { GameState } from '$lib/game/state';
  import { initialState } from '$lib/game/state';
  import SeatRail from '$features/seats/SeatRail.svelte';
  import { WORLD } from '$features/map/world';
  import Hole from '$features/map/Hole.svelte';
  import Hq from '$features/hq/Hq.svelte';
  import { DEFAULT_LAYOUT, seatsFor, type Seat } from '$lib/tabletop/seats';
  import { mmPerPx, pxFor, readDiagonalInches } from '$lib/tabletop/screen';

  const layout = DEFAULT_LAYOUT;
  const seats = seatsFor(layout);

  let game = $state<Game | null>(null);
  let gameState = $state<GameState>(initialState());
  let status = $state<'offline' | 'syncing' | 'synced'>('syncing');
  let diagonal = $state(55);
  let viewport = $state({ w: 1920, h: 1080 });

  const k = $derived(mmPerPx(diagonal, viewport.w, viewport.h));
  const target = $derived(pxFor(12, k));

  function seatState(seat: Seat) {
    return gameState.seats.find((s) => s.id === seat.id) ?? { id: seat.id, uid: null, name: null };
  }

  async function join(seat: Seat) {
    await game?.append('seat/taken', { seat: seat.id, uid: `table:${seat.id}` });
  }

  onMount(() => {
    diagonal = readDiagonalInches();
    viewport = { w: innerWidth, h: innerHeight };
    let opened: Game | null = null;
    openGame({
      layout,
      onChange: (g) => {
        gameState = g.state;
        status = g.status;
      }
    }).then((g) => {
      opened = g;
      game = g;
    });
    return () => opened?.close();
  });
</script>

<svelte:head><title>Team Zombie Defence</title></svelte:head>

<main
  data-e2e-layout
  data-testid="table"
  data-e2e-no-scroll
  style="--target:{target}px; --rail-length:{Math.min(viewport.w, viewport.h) * 0.6}px; --rail-depth:{target * 2.6}px; --gap:{target * 0.3}px"
>
  <svg class="board" data-testid="board" data-e2e-fit viewBox="0 0 {WORLD.width} {WORLD.height}" role="img" aria-label="Battlefield">
    <rect class="ground" x="12" y="12" width={WORLD.width - 24} height={WORLD.height - 24} rx="40" />
    <Hole />
    {#each gameState.hqs as hq (hq.seat)}
      <Hq {hq} />
    {/each}
  </svg>

  {#each seats as seat (seat.id)}
    <SeatRail {seat} state={seatState(seat)} onjoin={join} />
  {/each}

  <div class="corner">
    <span class="code" data-testid="room-code" aria-label="Room code">{gameState.gameId ?? ''}</span>
    <span class="status" role="status" data-status={status} data-e2e-status-area aria-label="Connection status"><span class="dot"></span></span>
    <span class="build" data-testid="build-marker">{__GIT_HASH__.slice(0, 7)}</span>
  </div>
</main>

<style>
  :global(body) {
    margin: 0;
    overflow: hidden;
    background: #141d1a;
    font-family: 'Inter', sans-serif;
    --ink: #1c2a2e;
    --paper: #e8d8b0;
    --accent: #c9a24a;
  }
  main {
    position: relative;
    width: 100vw;
    height: 100vh;
    overflow: hidden;
    color: var(--paper);
  }
  .board {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .ground {
    fill: #24332b;
    stroke: #33483c;
    stroke-width: 4;
  }
  .corner {
    position: absolute;
    right: 1.5rem;
    bottom: 1.25rem;
    display: flex;
    align-items: center;
    gap: 0.6rem;
    font-size: 0.75rem;
    opacity: 0.55;
    pointer-events: none;
  }
  .code {
    letter-spacing: 0.2em;
  }
  .status {
    width: 0.6rem;
    height: 0.6rem;
  }
  .dot {
    display: block;
    width: 100%;
    height: 100%;
    border-radius: 50%;
    background: #6a7;
  }
  .status[data-status='syncing'] .dot { background: #cb5; }
  .status[data-status='offline'] .dot { background: #c55; }
</style>
