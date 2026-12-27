<script lang="ts">
  import Icon from '$lib/ui/Icon.svelte';
  import type { Kind, KindInfo, ResearchBlocked } from './rules';

  const KIND_ICON = { trooper: 'spear', sentry: 'sword', archer: 'bow', netter: 'net', flamer: 'flame', ditcher: 'ditch', waller: 'wall' } as const;

  interface Props {
    seat: string;
    /** Every kind there is, in the order they come on offer: where this seat stands with it, what it is told about it, and the improvements to it with what each changes. */
    kinds: {
      kind: Kind;
      blocked: ResearchBlocked;
      cost: number;
      wave: number;
      info: KindInfo;
      improvements: { id: string; name: string; cost: number; effect: { label: string; from: string; to: string }; blocked: ResearchBlocked }[];
    }[];
    /** How far the panel is moved along the rail, in pixels to the reader's right, to keep it off the neighbours' zones of play. */
    shift?: number;
    /** Told how deep the panel is, in pixels, whenever that changes. */
    onsize?: (depth: number) => void;
    /** The kind the seat is reading about. */
    chosen: Kind;
    onchoose: (kind: Kind) => void;
    onlearn: (kind: Kind) => void;
    onimprove: (id: string) => void;
  }
  let { seat, kinds, chosen, onchoose, onlearn, onimprove , shift = 0, onsize }: Props = $props();

  let depth = $state(0);
  $effect(() => {
    if (depth > 0) onsize?.(depth);
  });

  const shown = $derived(kinds.find((k) => k.kind === chosen) ?? kinds[0]);
  const info = $derived(shown.info);
  /** Something about this kind can be had this moment: the kind itself, or an improvement to it. */
  const ready = (k: Props['kinds'][number]) => k.blocked === null || k.improvements.some((i) => i.blocked === null);
</script>

<!-- What this seat knows and can learn. It lies on the field in front of the seat, facing its player, while the battle goes on beneath it. -->
<div class="panel" data-testid="research-panel-{seat}" data-shift={shift} style="--shift:{shift}px" bind:offsetHeight={depth} role="group" aria-label="Research">
  <div class="tabs">
    {#each kinds as k (k.kind)}
      <button
        class="tab"
        data-testid="research-tab-{k.kind}-{seat}"
        data-state={k.blocked ?? 'ready'}
        data-ready={ready(k)}
        aria-label={`${k.info.name}: ${{ known: 'known', wave: `on offer from wave ${k.wave}`, coins: `can be learned for ${k.cost} coins`, ready: `can be learned for ${k.cost} coins`, kind: '' }[k.blocked ?? 'ready']}`}
        aria-pressed={k.kind === shown.kind}
        onclick={() => onchoose(k.kind)}
      >
        <Icon name={KIND_ICON[k.kind]} />
        {#if ready(k)}<span class="dot"></span>{/if}
      </button>
    {/each}
  </div>
  <div class="detail" data-testid="research-detail-{seat}" data-kind={shown.kind} data-state={shown.blocked ?? 'ready'}>
    <div class="head">
      <span class="name">{info.name}</span>
      {#if shown.blocked === 'known'}
        <span class="known" data-testid="research-known-{seat}" role="img" aria-label="Known"><Icon name="yes" /></span>
      {:else if shown.blocked === 'wave'}
        <!-- Not on offer yet: the wave that brings it. -->
        <span class="locked" data-testid="research-wave-{seat}" role="img" aria-label={`On offer from wave ${shown.wave}`}><Icon name="lock" /><Icon name="wave" /><span>{shown.wave}</span></span>
      {:else}
        <button
          class="learn"
          data-testid="research-learn-{seat}"
          data-blocked={shown.blocked ?? ''}
          aria-label={`Learn the ${info.name.toLowerCase()} for ${shown.cost} coins`}
          aria-disabled={shown.blocked !== null}
          onclick={() => shown.blocked === null && onlearn(shown.kind)}
        >
          <Icon name="research" />
          <span class="cost">{shown.cost}</span>
        </button>
      {/if}
    </div>
    <div class="body">
      <dl>
        <!-- A defender's price rises with each one recruited (unless prices are flat): the panel gives what the next will cost. -->
        {#each [[info.rising ? 'Next costs' : 'Each costs', `${info.price} coins`], ...info.properties] as [label, value] (label)}
          <dt>{label}</dt>
          <dd>{value}</dd>
        {/each}
      </dl>
      {#if shown.blocked === 'known' && shown.improvements.length > 0}
        <!-- What can be bought to make a kind the seat knows better, each with the property it changes. -->
        <ul class="improvements">
          {#each shown.improvements as i (i.id)}
            <li data-testid="improvement-{i.id}-{seat}" data-state={i.blocked ?? 'ready'}>
              <span class="what"><span class="iname">{i.name}</span> <span class="effect">{i.effect.label} <span class="change">{i.effect.from} <span class="becomes"><Icon name="becomes" size="0.9em" /></span> <b>{i.effect.to}</b></span></span></span>
              {#if i.blocked === 'known'}
                <span class="known" role="img" aria-label="Bought"><Icon name="yes" /></span>
              {:else}
                <button
                  class="learn"
                  data-testid="improvement-buy-{i.id}-{seat}"
                  data-blocked={i.blocked ?? ''}
                  aria-label={`Buy ${i.name.toLowerCase()} for ${i.cost} coins: ${i.effect.label.toLowerCase()} ${i.effect.from} to ${i.effect.to}`}
                  aria-disabled={i.blocked !== null}
                  onclick={() => i.blocked === null && onimprove(i.id)}
                >
                  <Icon name="up" />
                  <span class="cost">{i.cost}</span>
                </button>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  </div>
</div>

<style>
  .panel {
    position: absolute;
    left: 50%;
    bottom: calc(100% + var(--gap));
    translate: calc(-50% + var(--shift, 0px)) 0;
    box-sizing: border-box;
    /* As wide as the rail it belongs to: never over a neighbour's. Text is sized for the screen, like the controls. */
    width: var(--rail-length);
    padding: var(--gap);
    display: flex;
    flex-direction: column;
    gap: calc(var(--gap) * 0.7);
    border: 3px solid var(--seat);
    border-radius: calc(var(--target) * 0.4);
    background: rgb(20 29 26 / 0.92);
    color: var(--paper);
    font-size: var(--text);
    line-height: 1.25;
  }
  button {
    font: inherit;
  }
  .tabs {
    display: flex;
    justify-content: center;
    gap: var(--gap);
  }
  .tab,
  .learn {
    position: relative;
    width: var(--target);
    height: var(--target);
    border-radius: 50%;
    border: 3px solid var(--ink);
    background: var(--seat);
    color: var(--ink);
    display: grid;
    place-items: center;
    cursor: pointer;
    flex: none;
  }
  /* Not known yet: the tab is hollow; one whose wave is still to come is faint as well. */
  .tab:not([data-state='known']) {
    background: transparent;
    border-color: var(--seat);
    color: var(--seat);
  }
  .tab[data-state='wave'] {
    opacity: 0.45;
  }
  .tab[aria-pressed='true'] {
    box-shadow: 0 0 0 3px var(--paper);
  }
  /* Something here can be had this moment. */
  .dot {
    position: absolute;
    right: -0.25em;
    top: -0.25em;
    width: 0.7em;
    height: 0.7em;
    border-radius: 50%;
    background: #f5d76e;
    border: 2px solid var(--ink);
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: var(--target);
  }
  .name {
    font-weight: 700;
    font-size: 1.3em;
    color: var(--seat);
  }
  /* What the kind is, and beside it what would make it better. */
  .body {
    display: flex;
    align-items: flex-start;
    gap: calc(var(--gap) * 1.5);
  }
  dl {
    flex: 1;
    margin: 0;
    display: grid;
    grid-template-columns: max-content 1fr;
    column-gap: 0.7em;
  }
  dt {
    opacity: 0.65;
  }
  dd {
    margin: 0;
    font-weight: 700;
  }
  .improvements {
    flex: 1.4;
    list-style: none;
    margin: 0;
    padding: 0 0 0 calc(var(--gap) * 1.5);
    border-left: 2px solid rgb(232 216 176 / 0.25);
    display: flex;
    flex-direction: column;
    gap: calc(var(--gap) * 0.6);
  }
  .improvements li {
    display: flex;
    align-items: center;
    gap: var(--gap);
    min-height: var(--target);
  }
  .what {
    flex: 1;
    min-width: 0;
  }
  .iname {
    font-weight: 700;
    color: var(--seat);
  }
  .effect {
    display: block;
    opacity: 0.9;
  }
  .change {
    white-space: nowrap;
  }
  .becomes {
    display: inline-flex;
    vertical-align: -0.1em;
  }
  .learn[aria-disabled='true'] {
    opacity: 0.35;
    cursor: default;
  }
  .learn:active,
  .tab:active {
    background: var(--paper);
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
  .learn[data-blocked='coins'] .cost {
    background: #e23b3b;
  }
  .known,
  .locked {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.2em;
    min-width: var(--target);
    font-size: calc(var(--target) * 0.55);
    font-weight: 700;
    flex: none;
  }
  .known {
    color: #9fc27a;
  }
  .locked {
    color: #8fb7d9;
  }
</style>
