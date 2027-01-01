<script lang="ts">
  import { onMount } from 'svelte';
  import { base } from '$app/paths';
  import QRCode from 'qrcode';
  import { joinAddress } from '$lib/repository/lobby-open';
  import { openGame, type Game } from '$lib/game/store';
  import type { AiModel, DefenderKind, GameState } from '$lib/game/state';
  import { initialState } from '$lib/game/state';
  import SeatRail from '$features/seats/SeatRail.svelte';
  import Icon from '$lib/ui/Icon.svelte';
  import { seatColour } from '$features/seats/colours';
  import { WORLD } from '$features/map/world';
  import Hole from '$features/map/Hole.svelte';
  import Hq from '$features/hq/Hq.svelte';
  import Zombie from '$features/zombies/Zombie.svelte';
  import Grave from '$features/zombies/Grave.svelte';
  import Ladder from '$features/zombies/Ladder.svelte';
  import { laddersUp } from '$features/zombies/ladders';
  import WaveBanner from '$features/zombies/WaveBanner.svelte';
  import { announcing, kindsOut, newcomers } from '$features/zombies/sim';
  import General from '$features/generals/General.svelte';
  import { dragAim } from '$features/generals/drag';
  import { insideField } from '$features/generals/sim';
  import Sentry from '$features/defenders/Sentry.svelte';
  import Trooper from '$features/defenders/Trooper.svelte';
  import Archer from '$features/defenders/Archer.svelte';
  import Netter from '$features/defenders/Netter.svelte';
  import Flamer from '$features/defenders/Flamer.svelte';
  import Ditcher from '$features/defenders/Ditcher.svelte';
  import Wounds from '$features/defenders/Wounds.svelte';
  import Supply from '$features/defenders/Supply.svelte';
  import { DEFENDER_KINDS, isDefenderKind, NO_POST_RADIUS, price, recruitBlocked, STARTING_PURSE } from '$features/defenders/rules';
  import { HOLE } from '$features/map/world';
  import Waller from '$features/defenders/Waller.svelte';
  import Ditch from '$features/works/Ditch.svelte';
  import Wall from '$features/works/Wall.svelte';
  import Rubble from '$features/works/Rubble.svelte';
  import { standingWalls } from '$features/works/rules';
  import { describe, effect as effectOf, improvementBlocked, improvementsIn, KINDS, knows, LEARN, researchBlocked, researchReady, stat, type Kind } from '$features/research/rules';
  import { panelShifts } from '$features/research/placement';
  import { HQ_INSET, HQ_RADIUS, railAlong } from '$features/hq/placement';
  import { BattleClock, HEARTBEAT_TICKS } from '$features/clock/battle-clock';
  import { advanceTo } from '$lib/game/sim';
  import { manualClock } from '$lib/game/debug';
  import type { GameEventType } from '$lib/game/events';
  import { layoutOf, seatsFor, type Seat, type SeatId } from '$lib/tabletop/seats';
  import { other } from '$features/seats/reducer';
  import { mmPerPx, otherDiagonal, pxFor, readDiagonalInches, writeDiagonalInches } from '$lib/tabletop/screen';

  let game = $state<Game | null>(null);
  let gameState = $state<GameState>(initialState());
  // The seats are the ones the game was created with: four, or six with two on each long edge.
  const seats = $derived(seatsFor(layoutOf(gameState.seats.map((s) => s.id))));
  const six = $derived(seats.length === 6);

  /** Tells the table it is the other size of screen. Everything a finger must hit keeps its physical size, so on a smaller screen with as many pixels it is drawn with more of them. */
  function resize() {
    diagonal = otherDiagonal(diagonal);
    writeDiagonalInches(diagonal);
    // A size given in the address would win over the one remembered at the next reload: it has been answered.
    const query = new URLSearchParams(location.search);
    if (query.has('diag')) {
      query.delete('diag');
      const rest = query.toString();
      history.replaceState(history.state, '', `${location.pathname}${rest ? `?${rest}` : ''}`);
    }
  }

  /** Lays the table for the other number of seats. Offered only while nobody has sat down, since it clears the table. */
  function relay() {
    const query = new URLSearchParams(location.search);
    query.set('seats', six ? '4' : '6');
    if (gameState.researchOff) query.set('research', 'off');
    if (gameState.hungerOff) query.set('hunger', 'off');
    if (gameState.flatPrices) query.set('prices', 'flat');
    if (gameState.pricesFall) query.set('prices', 'waves');
    if (gameState.timid) query.set('courage', 'off');
    if (gameState.shallow) query.set('pits', 'off');
    if (gameState.quivers) query.set('arrows', 'counted');
    if (gameState.fearedArchers) query.set('archers', 'feared');
    if (gameState.aimless) query.set('wander', 'aimless');
    if (gameState.loosePacks) query.set('packs', 'loose');
    if (gameState.tiered) query.set('programme', 'tiers');
    if (gameState.fullPayout) query.set('payout', 'full');
    if (gameState.startingPurse !== STARTING_PURSE) query.set('purse', String(gameState.startingPurse));
    query.set('new', '1');
    location.assign(`${base}/table/?${query}`);
  }
  let status = $state<'offline' | 'syncing' | 'synced'>('syncing');
  let diagonal = $state(55);
  let viewport = $state({ w: 1920, h: 1080 });

  const k = $derived(mmPerPx(diagonal, viewport.w, viewport.h));
  const target = $derived(pxFor(12, k));
  // The code another table scans to join: 30 mm across, and never so few pixels that a camera cannot read it.
  const qrSize = $derived(pxFor(30, k, 132));

  function seatState(seat: Seat) {
    return gameState.seats.find((s) => s.id === seat.id) ?? { id: seat.id, uid: null, name: null };
  }

  // The battle as it is right now: the recorded state run forward to the tick the clock has
  // reached. With a manual clock (scenarios) the two are always the same tick.
  // With a manual clock nothing glides between ticks: a stepped battle is drawn exactly where it is.
  let manual = $state(false);
  let liveTick = $state(0);
  const view = $derived(advanceTo(gameState, liveTick));

  /** Appends a player's command, stamped with the tick it happened on once the battle is running. */
  async function command(type: GameEventType, payload: Record<string, unknown>) {
    await game?.append(type, view.phase === 'playing' ? { ...payload, tick: view.tick } : payload);
  }

  /** The battle is running: units move and seats give orders. */
  const live = $derived(view.phase === 'playing' && !view.paused);

  // A table opened by a Gameroom: the Gameroom brings the players, each at a screen of their own, so no QR code is shown for more.
  const gameroom = $derived(game?.gameroom ?? false);
  /** Told to join and here before the game: nothing is laid until the member who makes the game arrives. */
  const awaiting = $derived(gameroom && game !== null && gameState.seats.length === 0);

  // A shared table's address as a QR code, for another table to scan and join.
  let joinQr = $state<{ url: string; image: string } | null>(null);
  $effect(() => {
    const code = game?.shared;
    if (!code || gameroom) return;
    const url = joinAddress(location.origin, base, code);
    QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 2, width: 330, color: { dark: '#1c2a2e', light: '#fffaf0' } }).then((image) => (joinQr = { url, image }));
  });

  const pause = (seat: Seat) => {
    // What a seat had chosen and not yet placed is put down: nothing is placed while the battle is stopped.
    staged = [];
    aims = {};
    panels = {};
    command('game/paused', { seat: seat.id });
  };
  // Giving the battle up is asked again at the seat that tapped the flag, and only there. The
  // question is staging; it is dropped when the battle runs again.
  let asking = $state<SeatId[]>([]);
  const resume = (seat: Seat) => {
    asking = [];
    command('game/resumed', { seat: seat.id });
  };
  const abandoning = (seat: Seat) => ({
    asking: asking.includes(seat.id),
    ask: () => (asking = [...asking, seat.id]),
    no: () => (asking = asking.filter((s) => s !== seat.id)),
    yes: () => {
      asking = [];
      command('game/abandoned', { seat: seat.id });
    }
  });

  // A player on a long edge may move to the other place on it while that is free and the battle has not begun.
  const swapping = (seat: Seat) => {
    const to = other(seat.id);
    const mine = gameState.seats.find((s) => s.id === seat.id);
    if (view.phase !== 'lobby' || !to || !mine?.uid || mine.ai) return null;
    const there = gameState.seats.find((s) => s.id === to);
    if (!there || there.uid) return null;
    return () => command('seat/swapped', { seat: seat.id, uid: `table:${to}` });
  };
  const join = (seat: Seat) => command('seat/taken', { seat: seat.id, uid: `table:${seat.id}` });
  // An AI player takes a seat as a person does; from then on the table plays for it.
  const seatAi = (seat: Seat, model: AiModel) => command('seat/taken', { seat: seat.id, uid: `ai:${seat.id}`, ai: model });
  const isAi = (seat: string) => gameState.seats.some((s) => s.id === seat && s.ai);
  // While the battle runs the AI seats think as the clock passes their ticks. What they decide follows from
  // the record, and the game appends it once (src/lib/features/ai/thinking.ts), however often this runs.
  $effect(() => {
    if (live && gameState.seats.some((s) => s.ai)) game?.think(liveTick);
  });
  const start = (seat: Seat) => game?.append('game/started', { seat: seat.id, tick: 0 });

  // Steering a general takes two taps: the general, then the field. Which seats have chosen
  // their general and are waiting to say where to is staging, kept here and not in the game; several players can each have something
  // waiting (one thing a seat), and a tap on the field goes to whatever was chosen most recently.
  type Staged = { seat: SeatId; what: 'order' };
  let staged = $state<Staged[]>([]);
  let board = $state<SVGSVGElement | null>(null);

  const isStaged = (seat: SeatId, what: Staged['what']) => staged.some((s) => s.seat === seat && s.what === what);

  /** Chooses something for a seat, or puts it down again if it was already chosen. */
  function stage(seat: SeatId, what: Staged['what']) {
    const again = isStaged(seat, what);
    staged = staged.filter((s) => s.seat !== seat);
    if (!again) staged = [...staged, { seat, what }];
  }

  function tapField(e: MouseEvent) {
    const last = staged.at(-1);
    const matrix = board?.getScreenCTM();
    if (!last || !matrix || !live) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    const to = { x: Math.round(p.x), y: Math.round(p.y) };
    staged = staged.slice(0, -1);
    command('general/ordered', { seat: last.seat, ...to });
  }

  // Dragging from a general to a point is a shortcut for the two taps. Where each seat's drag
  // is right now is staging too, drawn as a line from the general to the finger.
  let aims = $state<Record<string, { x: number; y: number }>>({});
  /** A drag has just ended in an order: the click the browser makes of it is not a tap. */
  let dragged = false;

  function dragGeneral(seat: SeatId, at: { x: number; y: number } | null, done: boolean) {
    const general = view.generals.find((g) => g.seat === seat);
    const matrix = board?.getScreenCTM();
    const aim = at && general && matrix && live && general.outUntil === 0 && !isAi(seat) ? dragAim(general, new DOMPoint(at.x, at.y).matrixTransform(matrix.inverse())) : null;
    // An aim that is on the general still is no drag; one beyond the field is brought back inside it, as the order would be.
    const { [seat]: _, ...others } = aims;
    aims = aim && !done ? { ...others, [seat]: insideField(aim) } : others;
    if (!aim || !done) return;
    dragged = true;
    staged = staged.filter((s) => s.seat !== seat);
    command('general/ordered', { seat, ...aim });
  }

  /** Swallows the click that ends a drag, wherever the browser delivers it. */
  function afterDrag(e: MouseEvent) {
    if (!dragged) return;
    dragged = false;
    e.stopPropagation();
  }

  // Research: the panel a seat has open, and the kind it is reading about there, is staging.
  let panels = $state<Record<string, Kind>>({});
  // Where each seat's panel lies: moved along its edge so that it is over no other seat's rail, headquarters or panel.
  // The deepest a panel has been measured decides how far in they reach; until one has been opened, a guess.
  let panelDepth = $state(0);
  const panelShift = $derived.by(() => {
    const scale = Math.min(viewport.w / WORLD.width, viewport.h / WORLD.height);
    const depth = target * 2.6;
    const gap = target * 0.3;
    return panelShifts(
      seats.filter((seat) => seat.id in view.purses).map((seat) => ({ id: seat.id, edge: seat.edge, along: railAlong(seat) })),
      { w: viewport.w, h: viewport.h, rail: Math.min(viewport.w, viewport.h) * 0.45, depth, reach: depth + gap + (panelDepth || target * 6.3), home: { half: (HQ_RADIUS + 15) * scale, reach: (HQ_INSET + HQ_RADIUS + 10) * scale }, gap }
    );
  });
  const researching = (seat: Seat) => ({
    kinds: KINDS.map((kind) => ({
      kind,
      blocked: researchBlocked(view, seat.id, kind),
      cost: LEARN[kind].cost,
      wave: LEARN[kind].wave,
      info: { ...describe(kind, view.research, view.quivers), ...(isDefenderKind(kind) && !view.flatPrices ? { price: price(view, seat.id, kind), rising: true } : {}) },
      improvements: improvementsIn(view.quivers).filter((i) => i.kind === kind).map((i) => ({ id: i.id, name: i.name, cost: i.cost, effect: effectOf(i), blocked: improvementBlocked(view, seat.id, i) }))
    })),
    ready: researchReady(view, seat.id),
    chosen: panels[seat.id] ?? null,
    shift: panelShift[seat.id] ?? 0,
    onsize: (depth: number) => (panelDepth = Math.max(panelDepth, depth)),
    toggle: () => {
      const { [seat.id]: open, ...others } = panels;
      // It opens on what can be learned now, or else on what comes next.
      panels = open ? others : { ...others, [seat.id]: KINDS.find((k) => researchBlocked(view, seat.id, k) === null) ?? KINDS.find((k) => improvementsIn(view.quivers).some((i) => i.kind === k && improvementBlocked(view, seat.id, i) === null)) ?? KINDS.find((k) => !knows(view, seat.id, k)) ?? KINDS[0] };
    },
    choose: (kind: Kind) => (panels = { ...panels, [seat.id]: kind }),
    learn: (kind: Kind) => command('kind/learned', { seat: seat.id, kind }),
    improve: (id: string) => command('improvement/bought', { seat: seat.id, improvement: id })
  });

  const recruit = (seat: Seat, kind: DefenderKind) => command('defender/recruited', { seat: seat.id, kind });

  /** Clears the table for a new game, keeping any other settings in the address. */
  function again() {
    const query = new URLSearchParams(location.search);
    query.set('new', '1');
    // The new table is laid as this one was: one that grew from four starts at four again.
    if (gameState.fixedSeats) query.set('seats', '4');
    else if (six && !gameState.grown) query.set('seats', '6');
    else query.delete('seats');
    if (gameState.researchOff) query.set('research', 'off');
    if (gameState.hungerOff) query.set('hunger', 'off');
    if (gameState.flatPrices) query.set('prices', 'flat');
    if (gameState.pricesFall) query.set('prices', 'waves');
    if (gameState.timid) query.set('courage', 'off');
    if (gameState.shallow) query.set('pits', 'off');
    if (gameState.quivers) query.set('arrows', 'counted');
    if (gameState.fearedArchers) query.set('archers', 'feared');
    if (gameState.aimless) query.set('wander', 'aimless');
    if (gameState.loosePacks) query.set('packs', 'loose');
    if (gameState.tiered) query.set('programme', 'tiers');
    if (gameState.fullPayout) query.set('payout', 'full');
    if (gameState.startingPurse !== STARTING_PURSE) query.set('purse', String(gameState.startingPurse));
    location.assign(`${base}/table/?${query}`);
  }

  // The moment the battle is lost or won is recorded at once, so a reload finds it over.
  $effect(() => {
    if ((view.phase === 'lost' || view.phase === 'won') && gameState.phase === 'playing') game?.append('time/advanced', { tick: view.tick });
  });

  onMount(() => {
    diagonal = readDiagonalInches();
    viewport = { w: innerWidth, h: innerHeight };
    let opened: Game | null = null;
    openGame({
      onChange: (g) => {
        gameState = g.state;
        status = g.status;
        liveTick = Math.max(liveTick, g.state.tick);
      }
    }).then((g) => {
      opened = g;
      game = g;
    });

    // The table's clock. It only chooses which tick to show and records the clock in the
    // event stream every few seconds; the simulation itself never sees the time.
    const clock = new BattleClock();
    manual = manualClock();
    const timer = manual
      ? null
      : setInterval(() => {
          if (gameState.phase !== 'playing') return;
          if (gameState.paused) return clock.hold(gameState.tick);
          liveTick = clock.read(performance.now(), gameState.tick);
          if (liveTick - gameState.tick >= HEARTBEAT_TICKS) opened?.append('time/advanced', { tick: liveTick });
        }, 25);

    return () => {
      if (timer) clearInterval(timer);
      opened?.close();
    };
  });
</script>

<svelte:head><title>Team Zombie Defence</title></svelte:head>
<svelte:window onresize={() => (viewport = { w: innerWidth, h: innerHeight })} />

<main
  data-e2e-layout
  data-testid="table"
  data-e2e-no-scroll
  data-phase={view.phase}
  data-tick={view.tick}
  style="--target:{target}px; --text:{pxFor(5, k, 15)}px; --rail-length:{Math.min(viewport.w, viewport.h) * 0.45}px; --rail-depth:{target * 2.6}px; --gap:{target * 0.3}px"
>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <svg
    bind:this={board}
    class="board"
    class:glide={!manual}
    data-testid="board"
    data-e2e-fit
    viewBox="0 0 {WORLD.width} {WORLD.height}"
    role="img"
    aria-label="Battlefield"
    onclick={tapField}
    onclickcapture={afterDrag}
    onpointerdowncapture={() => (dragged = false)}
  >
    <rect class="ground" x="12" y="12" width={WORLD.width - 24} height={WORLD.height - 24} rx="40" />
    <Hole />
    {#if view.phase === 'playing'}
      <!-- Too close to the hole to post anyone. -->
      <circle class="no-post" data-testid="no-post-zone" cx={HOLE.x} cy={HOLE.y} r={NO_POST_RADIUS} />
    {/if}
    {#each view.rubble as rubble (rubble.id)}
      <Rubble {rubble} />
    {/each}
    <!-- The banks of every ditch lie under the trench of every ditch, so that stretches that touch are one pit to the eye. -->
    {#each view.works as work (work.id)}
      {#if work.kind === 'ditch'}
        <Ditch {work} tick={view.tick} banks />
      {/if}
    {/each}
    {#each view.works as work (work.id)}
      {#if work.kind === 'wall'}
        <Wall {work} tick={view.tick} full={stat(view.research, 'waller', 'blows')} />
      {:else}
        <Ditch {work} tick={view.tick} full={stat(view.research, 'ditcher', 'fill')} />
      {/if}
    {/each}
    {#each view.graves as grave (grave.id)}
      <Grave {grave} />
    {/each}
    {#each view.hqs as hq (hq.seat)}
      <Hq {hq} />
    {/each}
    {#each laddersUp(view.zombies, standingWalls(view.works, view.tick)) as ladder (ladder.id)}
      <Ladder {ladder} />
    {/each}
    {#each view.zombies as zombie (zombie.id)}
      <Zombie {zombie} held={view.tick < zombie.heldUntil} />
    {/each}
    {#each view.defenders as defender (defender.id)}
      {@const mine = view.research}
      {#if defender.kind === 'archer'}
        <Archer {defender} mark={view.zombies.find((z) => z.id === defender.quarry) ?? null} range={stat(mine, 'archer', 'range')} tick={view.tick} every={stat(mine, 'archer', 'shootEvery', view.quivers)} counted={view.quivers} />
      {:else if defender.kind === 'netter'}
        <Netter {defender} mark={view.zombies.find((z) => z.id === defender.quarry) ?? null} />
      {:else if defender.kind === 'flamer'}
        <Flamer {defender} mark={view.zombies.find((z) => z.id === defender.quarry) ?? null} range={stat(mine, 'flamer', 'range')} />
      {:else if defender.kind === 'trooper'}
        <Trooper {defender} />
      {:else if defender.kind === 'ditcher'}
        <Ditcher {defender} />
      {:else if defender.kind === 'waller'}
        <Waller {defender} />
      {:else}
        <Sentry {defender} />
      {/if}
      {#if defender.supply < stat(mine, defender.kind, 'supply', view.quivers)}
        <Supply {defender} full={stat(mine, defender.kind, 'supply', view.quivers)} />
      {/if}
      {#if defender.health < stat(mine, defender.kind, 'health')}
        <Wounds {defender} full={stat(mine, defender.kind, 'health')} />
      {/if}
    {/each}
    {#each view.generals as general (general.seat)}
      {@const aim = aims[general.seat]}
      {#if aim}
        <!-- A drag in progress: where the general will be sent if the finger is lifted here. -->
        <g class="aim" data-testid="general-aim-{general.seat}" style="--seat:{seatColour(general.seat)}">
          <line x1={general.x.toFixed(1)} y1={general.y.toFixed(1)} x2={aim.x} y2={aim.y} />
          <circle cx={aim.x} cy={aim.y} r="14" />
        </g>
      {/if}
      <General {general} ondrag={(at, done) => dragGeneral(general.seat, at, done)} chosen={isStaged(general.seat, 'order')} onchoose={live && general.outUntil === 0 && !isAi(general.seat) ? () => stage(general.seat, 'order') : null} />
    {/each}
    {#if view.phase === 'playing' && view.paused}
      <!-- The battle is stopped: the field is dimmed under a pause sign, which reads the same from every side. -->
      <g class="paused" data-testid="paused" role="img" aria-label="The battle is paused">
        <rect width={WORLD.width} height={WORLD.height} />
        <circle cx={HOLE.x} cy={HOLE.y} r="92" />
        <path d="M{HOLE.x - 28} {HOLE.y - 44}v88M{HOLE.x + 28} {HOLE.y - 44}v88" />
      </g>
    {/if}
    {#if view.phase === 'abandoned'}
      <!-- Given up: the field goes grey and still. -->
      <rect class="abandoned" data-testid="abandoned" width={WORLD.width} height={WORLD.height} role="img" aria-label="The battle was abandoned" />
    {/if}
    {#if view.phase === 'won'}
      <!-- Day breaks on a battle won: a golden frame around the field, which stays in full view. -->
      <rect class="victory" data-testid="victory" x="12" y="12" width={WORLD.width - 24} height={WORLD.height - 24} rx="40" role="img" aria-label="The battle is won" />
    {/if}
    {#if view.phase === 'lost'}
      <!-- Night falls on a lost battle; the fallen headquarters stays lit above it. -->
      <rect class="defeat" data-testid="defeat" width={WORLD.width} height={WORLD.height} role="img" aria-label="The battle is lost" />
      {#each view.hqs.filter((h) => h.health <= 0) as hq (hq.seat)}
        <Hq {hq} />
      {/each}
    {/if}
    {#if announcing(view)}
      <!-- A wave has just begun: its number and the zombie it brings for the first time, for every side of the table that has a player. -->
      <WaveBanner wave={view.wave} kinds={newcomers(view)} made={kindsOut(view)} edges={seats.filter((seat) => seat.id in view.purses).map((seat) => seat.edge).filter((edge, i, all) => all.indexOf(edge) === i)} />
    {/if}
  </svg>

  {#each seats as seat (seat.id)}
    <SeatRail
      {seat}
      state={seatState(seat)}
      purse={view.purses[seat.id] ?? null}
      tally={view.phase !== 'lobby' && seat.id in view.purses ? view.defeated : null}
      wave={view.phase !== 'lobby' && seat.id in view.purses ? { now: view.wave, of: view.waves } : null}
      recruits={live && seat.id in view.purses && !isAi(seat.id) ? DEFENDER_KINDS.filter((kind) => knows(view, seat.id, kind)).map((kind) => ({ kind, cost: price(view, seat.id, kind), blocked: recruitBlocked(view, seat.id, kind) })) : null}
      onrecruit={recruit}
      research={live && seat.id in view.purses && !view.researchOff && !isAi(seat.id) ? researching(seat) : null}
      onstart={view.phase === 'lobby' ? start : null}
      onpause={live && seat.id in view.purses ? pause : null}
      onresume={view.phase === 'playing' && view.paused && seat.id in view.purses ? resume : null}
      onabandon={view.phase === 'playing' && view.paused && seat.id in view.purses ? abandoning(seat) : null}
      onagain={view.phase === 'lost' || view.phase === 'won' || view.phase === 'abandoned' ? again : null}
      canjoin={!awaiting && (view.phase === 'lobby' || view.phase === 'playing')}
      onjoin={join}
      onswap={swapping(seat)}
      onai={seatAi}
    />
  {/each}

  {#if view.phase === 'lobby' && gameState.seats.length > 0 && !gameState.seats.some((s) => s.uid)}
    <!-- Before anyone sits down at a table laid for a fixed four, or for six: lay it for the other number. A table opened plainly has no such control: it becomes one of six when a long edge is sat at. -->
    <!-- And say how big this screen is, so that controls are the size of a fingertip on it. -->
    <button class="relay" class:screen={gameState.fixedSeats || six} data-testid="screen-size" data-diagonal={diagonal} data-target={target} aria-label={`This screen is ${diagonal} inches; tap if it is ${otherDiagonal(diagonal)}`} onclick={resize}>
      <Icon name={diagonal === 27 ? 'screen-small' : 'screen-large'} size="2.2em" />
    </button>
    {#if gameState.fixedSeats || six}
    <button class="relay" data-testid="seats-toggle" data-seats={seats.length} aria-label={six ? 'Lay the table for four seats' : 'Lay the table for six seats'} onclick={relay}>
      <Icon name={six ? 'seats4' : 'seats6'} size="2.2em" />
    </button>
    {/if}
  {/if}

  {#if awaiting}
    <!-- Here before the game: the member who makes it has not arrived. The sign reads the same from every side. -->
    <div class="awaiting" data-testid="awaiting-game" role="status" aria-label="Waiting for the game to be made">
      <Icon name="player" size="2.2em" /><Icon name="becomes" size="1.6em" /><Icon name="table" size="2.2em" />
    </div>
  {/if}

  {#if joinQr && !live}
    <!-- Another table scans this to join the battle. It is put away while the battle runs: the corner is part of the field. -->
    <div class="join-qr" data-testid="join-qr" data-url={joinQr.url} style="--qr:{qrSize}px" role="img" aria-label={`Scan to join this table: ${joinQr.url}`}>
      <img src={joinQr.image} alt="" />
    </div>
  {/if}

  <div class="corner">
    {#if game?.shared}
      <!-- The code another table joins this battle with. -->
      <span class="room" data-testid="room-code" aria-label={`Shared table ${game.shared}`}>{game.shared}</span>
    {/if}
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
    /* The table never scrolls or zooms under a finger: a touch is a tap or a drag of the game's own. */
    touch-action: none;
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
  .no-post {
    fill: none;
    stroke: #6b4a3a;
    stroke-width: 3;
    stroke-dasharray: 4 14;
    pointer-events: none;
  }
  .aim {
    pointer-events: none;
  }
  .aim line,
  .aim circle {
    fill: none;
    stroke: var(--seat);
    stroke-width: 4;
    stroke-dasharray: 6 5;
    opacity: 0.8;
  }
  .victory {
    fill: #f5d76e;
    fill-opacity: 0.08;
    stroke: #f5d76e;
    stroke-width: 14;
    pointer-events: none;
  }
  .paused {
    pointer-events: none;
  }
  .paused rect {
    fill: #000;
    opacity: 0.45;
  }
  .paused circle {
    fill: #141d1a;
    stroke: #e8d8b0;
    stroke-width: 8;
  }
  .paused path {
    stroke: #e8d8b0;
    stroke-width: 26;
    stroke-linecap: round;
  }
  .abandoned {
    fill: #5b6660;
    opacity: 0.6;
    pointer-events: none;
  }
  .defeat {
    fill: #000;
    opacity: 0.6;
    pointer-events: none;
  }
  .relay {
    position: absolute;
    left: 50%;
    top: 50%;
    translate: -50% -50%;
    width: calc(var(--target) * 1.5);
    height: calc(var(--target) * 1.5);
    border-radius: 50%;
    border: 3px solid var(--ink);
    background: var(--paper);
    color: var(--ink);
    display: grid;
    place-items: center;
    cursor: pointer;
  }
  /* Beneath the seats control, on the rim of the hole. */
  .relay.screen {
    top: calc(50% + var(--target) * 1.9);
  }
  .relay:active {
    background: var(--accent);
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
  .awaiting {
    position: absolute;
    left: 50%;
    top: calc(50% + var(--target) * 2.2);
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.5rem 0.9rem;
    border-radius: 2rem;
    background: rgba(232, 216, 176, 0.12);
    color: #e8d8b0;
    pointer-events: none;
  }
  .join-qr {
    position: absolute;
    right: 1.5rem;
    bottom: 3rem;
    width: var(--qr);
    height: var(--qr);
    border-radius: 0.4rem;
    overflow: hidden;
    pointer-events: none;
  }
  .join-qr img {
    display: block;
    width: 100%;
    height: 100%;
    image-rendering: pixelated;
  }
  .room {
    font-weight: 700;
    letter-spacing: 0.12em;
    color: #e8d8b0;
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
