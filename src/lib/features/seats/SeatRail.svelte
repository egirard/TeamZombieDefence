<script lang="ts">
  import type { SeatState } from '$lib/game/state';
  import { rotationFor, type Seat } from '$lib/tabletop/seats';
  import { railAlong } from '$features/hq/placement';
  import Icon from '$lib/ui/Icon.svelte';
  import { seatColour } from './colours';
  import { isBuilder, type Blocked } from '$features/defenders/rules';
  import type { DefenderKind } from '$lib/game/state';
  import type { TappedKind, WorkBlocked } from '$features/works/rules';
  import ResearchPanel from '$features/research/ResearchPanel.svelte';
  import type { Kind } from '$features/research/rules';
  import type { ComponentProps } from 'svelte';

  interface Props {
    seat: Seat;
    state: SeatState;
    /** Set while this seat may start the battle. */
    onstart?: ((seat: Seat) => void) | null;
    /** This seat's coins, once it has a purse. */
    purse?: number | null;
    /** Zombies the team has defeated, once there is a battle to count them in. */
    tally?: number | null;
    /** The wave that is out and how many the battle has, once there is a battle. */
    wave?: { now: number; of: number } | null;
    /** Set during the battle: each kind of defender on offer, what it costs and, if it cannot be recruited now, what is missing. */
    recruits?: { kind: DefenderKind; cost: number; blocked: Blocked }[] | null;
    onrecruit?: (seat: Seat, kind: DefenderKind) => void;
    /** Set during the battle: each kind of work on offer, what it costs, what is missing if it cannot be started, and whether the seat has chosen it and is about to tap the field. */
    works?: { kind: TappedKind; cost: number; blocked: WorkBlocked; armed: boolean }[] | null;
    onwork?: (seat: Seat, kind: TappedKind) => void;
    /** Set during a battle with research: where this seat stands with every kind, how many it could learn now, and the kind it is reading about while its panel is open. */
    research?: { kinds: ComponentProps<typeof ResearchPanel>['kinds']; ready: number; chosen: Kind | null; shift: number; onsize: (depth: number) => void; toggle: () => void; choose: (kind: Kind) => void; learn: (kind: Kind) => void; improve: (id: string) => void } | null;
    /** Set while the battle runs: this seat may stop it for now. */
    onpause?: ((seat: Seat) => void) | null;
    /** Set while the battle is paused: this seat may let it run again, */
    onresume?: ((seat: Seat) => void) | null;
    /** or give it up, which takes two taps at the same seat: the flag (`ask`), then `yes`. `asking` while this seat has been asked and has not answered. */
    onabandon?: { asking: boolean; ask: () => void; yes: () => void; no: () => void } | null;
    /** Set once the battle is over: this seat may clear the table for a new game. */
    onagain?: (() => void) | null;
    /** False once the battle is over: nobody sits down at a lost battle. */
    canjoin?: boolean;
    onjoin: (seat: Seat) => void;
  }
  let { seat, state, onstart = null, purse = null, tally = null, wave = null, recruits = null, onrecruit, works = null, onwork, research = null, onpause = null, onresume = null, onabandon = null, onagain = null, canjoin = true, onjoin }: Props = $props();

  const taken = $derived(Boolean(state.uid));
  const rotation = $derived(rotationFor(seat.edge));
  // The rail sits in front of the seat's headquarters, and never so near a corner that it leaves the screen.
  const style = $derived.by(() => {
    const at = `clamp(var(--rail-length) / 2, ${(railAlong(seat) * 100).toFixed(3)}%, 100% - var(--rail-length) / 2)`;
    switch (seat.edge) {
      case 'bottom': return `left:${at}; bottom:0; translate:-50% 0;`;
      case 'top': return `left:${at}; top:0; translate:-50% 0;`;
      case 'left': return `left:0; top:${at}; translate:0 -50%;`;
      case 'right': return `right:0; top:${at}; translate:0 -50%;`;
    }
  });
</script>

<div
  class="rail"
  class:taken
  style="{style} --rotation:{rotation}deg; --seat:{seatColour(seat.id)}"
  data-testid="seat-rail-{seat.id}"
  data-seat={seat.id}
  data-edge={seat.edge}
  data-taken={taken}
  data-e2e-fit
>
  <div class="face">
    {#if taken}
      <div class="row">
      <span class="who" data-testid="seat-name-{seat.id}" aria-label={`Seat ${seat.id} taken by ${state.name ?? 'a player'}`}>
        <Icon name="player" />
        {#if state.name}<span class="name">{state.name}</span>{/if}
      </span>
      {#if purse !== null}
        <span class="purse" class:short={recruits?.[0]?.blocked === 'coins'} data-testid="seat-purse-{seat.id}" aria-label={`${purse} coins`}>
          <Icon name="coin" /><span class="count">{purse}</span>
        </span>
      {/if}
      {#if tally !== null}
        <span class="tally" data-testid="seat-tally-{seat.id}" aria-label={`${tally} zombies defeated`}>
          <Icon name="skull" /><span class="count">{tally}</span>
        </span>
      {/if}
      {#if wave}
        <span class="wave" data-testid="seat-wave-{seat.id}" aria-label={`Wave ${wave.now} of ${wave.of}`}>
          <Icon name="wave" /><span class="count">{wave.now}/{wave.of}</span>
        </span>
      {/if}
      </div>
      {#if research?.chosen}
        <ResearchPanel seat={seat.id} kinds={research.kinds} chosen={research.chosen} shift={seat.edge === 'bottom' || seat.edge === 'left' ? research.shift : -research.shift} onsize={research.onsize} onchoose={research.choose} onlearn={research.learn} onimprove={research.improve} />
      {/if}
      {#if recruits || works || onstart || onagain || onpause || onresume || onabandon}
      <div class="row actions">
      {#if recruits}
        {#snippet control(recruit: NonNullable<Props['recruits']>[number])}
          <button
            class="action recruit"
            data-testid="seat-recruit-{recruit.kind}-{seat.id}"
            data-blocked={recruit.blocked ?? ''}
            aria-label={`Recruit ${{ trooper: 'a trooper', sentry: 'a sentry', archer: 'an archer', netter: 'a net-thrower', flamer: 'a flamethrower', ditcher: 'a ditch digger' }[recruit.kind]} for ${recruit.cost} coins`}
            aria-disabled={recruit.blocked !== null}
            onclick={() => recruit.blocked === null && onrecruit?.(seat, recruit.kind)}
          >
            <Icon name={({ trooper: 'spear', sentry: 'sword', archer: 'bow', netter: 'net', flamer: 'flame', ditcher: 'ditch' } as const)[recruit.kind]} />
            <span class="cost">{recruit.cost}</span>
          </button>
        {/snippet}
        {#each recruits.filter((r) => !isBuilder(r.kind)) as recruit (recruit.kind)}
          {@render control(recruit)}
        {/each}
        {#if recruits.some((r) => r.blocked === 'hole')}
          <!-- The coins are there: it is the general, standing inside the ring around the hole, who is in the way. -->
          <span class="barred" data-testid="seat-recruit-barred-{seat.id}" role="img" aria-label="Your general is too close to the hole to post anyone">
            <Icon name="hole" />
          </span>
        {/if}
        <!-- The builders come after the fighters, where the works they build were started from. -->
        {#each recruits.filter((r) => isBuilder(r.kind)) as recruit (recruit.kind)}
          {@render control(recruit)}
        {/each}
      {/if}
      {#if works}
        {#each works as work (work.kind)}
          <button
            class="action work"
            data-testid="seat-work-{work.kind}-{seat.id}"
            data-blocked={work.blocked ?? ''}
            data-armed={work.armed}
            aria-label={`Start a ${work.kind} for ${work.cost} coins, from your general to where you tap next`}
            aria-disabled={work.blocked !== null}
            aria-pressed={work.armed}
            onclick={() => work.blocked === null && onwork?.(seat, work.kind)}
          >
            <Icon name={work.kind} />
            <span class="cost">{work.cost}</span>
          </button>
        {/each}
      {/if}
      {#if research}
        <button class="action research" data-testid="seat-research-{seat.id}" data-ready={research.ready} aria-label={`Research: ${research.ready} to learn now`} aria-pressed={research.chosen !== null} onclick={research.toggle}>
          <Icon name="research" />
          {#if research.ready > 0}<span class="cost ready">{research.ready}</span>{/if}
        </button>
      {/if}
      {#if onstart}
        <button class="action" data-testid="seat-start-{seat.id}" aria-label="Start the battle" onclick={() => onstart(seat)}>
          <Icon name="play" />
        </button>
      {/if}
      {#if onpause}
        <button class="action" data-testid="seat-pause-{seat.id}" aria-label="Pause the battle" onclick={() => onpause(seat)}>
          <Icon name="pause" />
        </button>
      {/if}
      {#if onresume && !onabandon?.asking}
        <button class="action" data-testid="seat-resume-{seat.id}" aria-label="Carry on with the battle" onclick={() => onresume(seat)}>
          <Icon name="play" />
        </button>
      {/if}
      {#if onabandon}
        {#if onabandon.asking}
          <!-- Asked at this seat only: really give the battle up? -->
          <span class="asking" data-testid="seat-abandon-asking-{seat.id}" role="img" aria-label="Give the battle up?"><Icon name="flag" /></span>
          <button class="action grave" data-testid="seat-abandon-yes-{seat.id}" aria-label="Yes, give the battle up" onclick={onabandon.yes}>
            <Icon name="yes" />
          </button>
          <button class="action" data-testid="seat-abandon-no-{seat.id}" aria-label="No, keep the battle" onclick={onabandon.no}>
            <Icon name="no" />
          </button>
        {:else}
          <button class="action" data-testid="seat-abandon-{seat.id}" aria-label="Give the battle up" onclick={onabandon.ask}>
            <Icon name="flag" />
          </button>
        {/if}
      {/if}
      {#if onagain}
        <button class="action" data-testid="seat-again-{seat.id}" aria-label="Start a new game" onclick={onagain}>
          <Icon name="again" />
        </button>
      {/if}
      </div>
      {/if}
    {:else}
      <button class="join" data-testid="seat-join-{seat.id}" aria-label={`Take seat ${seat.id}`} disabled={!canjoin} onclick={() => onjoin(seat)}>
        <Icon name="sit" />
      </button>
    {/if}
  </div>
</div>

<style>
  .rail {
    position: absolute;
    width: var(--rail-length);
    height: var(--rail-depth);
    pointer-events: none;
  }
  .rail[data-edge='left'],
  .rail[data-edge='right'] {
    width: var(--rail-depth);
    height: var(--rail-length);
  }
  .face {
    /* Centre the unrotated box on the rail, then rotate it about its own centre. */
    position: absolute;
    left: 50%;
    top: 50%;
    translate: -50% -50%;
    rotate: var(--rotation);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: calc(var(--gap) * 0.5);
    pointer-events: auto;
  }
  /* What the seat has, and beneath it (nearer the player) what the seat can do. */
  .row {
    display: flex;
    align-items: center;
    gap: var(--gap);
  }
  /* Seven kinds to recruit, research and the pause are nine controls: set a little closer, they stay within the rail. */
  .row.actions {
    gap: calc(var(--gap) * 0.75);
  }
  /* Buttons do not inherit the page font; without this their text falls back to a system font,
     which is not the same on every machine. */
  button {
    font: inherit;
  }
  .join {
    width: var(--target);
    height: var(--target);
    border-radius: 50%;
    border: 3px solid var(--ink);
    background: var(--paper);
    color: var(--ink);
    display: grid;
    place-items: center;
    cursor: pointer;
  }
  .join:disabled {
    opacity: 0.3;
    cursor: default;
  }
  .join:active:not(:disabled) {
    background: var(--accent);
  }
  .action {
    width: var(--target);
    height: var(--target);
    border-radius: 50%;
    border: 3px solid var(--ink);
    background: var(--seat);
    color: var(--ink);
    display: grid;
    place-items: center;
    cursor: pointer;
  }
  .action[aria-disabled='true'] {
    opacity: 0.35;
    cursor: default;
  }
  .recruit,
  .research,
  .work {
    position: relative;
  }
  /* The question, and the answer that cannot be taken back. */
  .asking {
    display: flex;
    align-items: center;
    color: #e23b3b;
    font-size: calc(var(--target) * 0.55);
  }
  .action.grave {
    background: #e23b3b;
  }
  /* Chosen, and waiting for a tap on the field. */
  .work[data-armed='true'] {
    background: var(--paper);
    box-shadow: 0 0 0 4px var(--seat);
  }
  /* Open: its panel lies on the field above. */
  .research[aria-pressed='true'] {
    background: var(--paper);
  }
  /* Something can be learned this moment. */
  .cost.ready {
    background: #f5d76e;
    color: var(--ink);
  }
  .cost {
    position: absolute;
    right: -0.5em;
    top: -0.5em;
    min-width: 1.5em;
    line-height: 1.5em;
    border-radius: 0.75em;
    background: var(--ink);
    color: var(--paper);
    font-size: calc(var(--target) * 0.3);
    font-weight: 700;
    text-align: center;
  }
  .purse {
    display: flex;
    align-items: center;
    gap: 0.25em;
    color: var(--accent);
    font-size: calc(var(--target) * 0.55);
    font-weight: 700;
  }
  .wave {
    display: flex;
    align-items: center;
    gap: 0.25em;
    color: #8fb7d9;
    font-size: calc(var(--target) * 0.55);
    font-weight: 700;
  }
  .tally {
    display: flex;
    align-items: center;
    gap: 0.25em;
    color: #9fc27a;
    font-size: calc(var(--target) * 0.55);
    font-weight: 700;
  }
  /* Nobody can be posted where the general stands: the hole and its ring, in the same red as an empty purse. */
  .barred {
    display: flex;
    align-items: center;
    color: #e23b3b;
    font-size: calc(var(--target) * 0.55);
  }
  /* Not enough coins for what is on offer: the purse itself says so. */
  .purse.short {
    color: #e23b3b;
  }
  .action:active {
    background: var(--paper);
  }
  .who {
    display: flex;
    align-items: center;
    gap: 0.5em;
    color: var(--seat);
    font-size: calc(var(--target) * 0.55);
  }
</style>
