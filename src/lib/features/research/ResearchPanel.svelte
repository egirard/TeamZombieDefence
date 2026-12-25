<script lang="ts">
  import Icon from '$lib/ui/Icon.svelte';
  import { INFO, type Kind, type ResearchBlocked } from './rules';

  const KIND_ICON = { swordsman: 'sword', archer: 'bow', netter: 'net', flamer: 'flame', ditch: 'ditch', wall: 'wall' } as const;

  interface Props {
    seat: string;
    /** Every kind there is, in the order they come on offer, and where this seat stands with each. */
    kinds: { kind: Kind; blocked: ResearchBlocked; cost: number; wave: number }[];
    /** The kind the seat is reading about. */
    chosen: Kind;
    onchoose: (kind: Kind) => void;
    onlearn: (kind: Kind) => void;
  }
  let { seat, kinds, chosen, onchoose, onlearn }: Props = $props();

  const shown = $derived(kinds.find((k) => k.kind === chosen) ?? kinds[0]);
  const info = $derived(INFO[shown.kind]);
</script>

<!-- What this seat knows and can learn. It lies on the field in front of the seat, facing its player, while the battle goes on beneath it. -->
<div class="panel" data-testid="research-panel-{seat}" role="group" aria-label="Research">
  <div class="tabs">
    {#each kinds as k (k.kind)}
      <button
        class="tab"
        data-testid="research-tab-{k.kind}-{seat}"
        data-state={k.blocked ?? 'ready'}
        aria-label={`${INFO[k.kind].name}: ${{ known: 'known', wave: `on offer from wave ${k.wave}`, coins: `can be learned for ${k.cost} coins`, ready: `can be learned for ${k.cost} coins` }[k.blocked ?? 'ready']}`}
        aria-pressed={k.kind === shown.kind}
        onclick={() => onchoose(k.kind)}
      >
        <Icon name={KIND_ICON[k.kind]} />
        {#if k.blocked === null}<span class="dot"></span>{/if}
      </button>
    {/each}
  </div>
  <div class="detail" data-testid="research-detail-{seat}" data-kind={shown.kind} data-state={shown.blocked ?? 'ready'}>
    <div class="text">
      <span class="name">{info.name}</span>
      <dl>
        {#each [['Each costs', `${info.price} coins`], ...info.properties] as [label, value] (label)}
          <dt>{label}</dt>
          <dd>{value}</dd>
        {/each}
      </dl>
    </div>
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
</div>

<style>
  .panel {
    position: absolute;
    left: 50%;
    bottom: calc(100% + var(--gap));
    translate: -50% 0;
    box-sizing: border-box;
    width: calc(var(--target) * 15);
    max-width: var(--rail-length);
    padding: var(--gap);
    display: flex;
    flex-direction: column;
    gap: var(--gap);
    border: 3px solid var(--seat);
    border-radius: calc(var(--target) * 0.4);
    background: rgb(20 29 26 / 0.92);
    color: var(--paper);
    font-size: calc(var(--target) * 0.5);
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
  /* It can be learned this moment. */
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
  .detail {
    display: flex;
    align-items: center;
    gap: var(--gap);
  }
  .text {
    flex: 1;
    min-width: 0;
  }
  .name {
    font-weight: 700;
    font-size: 1.2em;
    color: var(--seat);
  }
  dl {
    margin: 0.2em 0 0;
    display: grid;
    grid-template-columns: max-content 1fr;
    column-gap: 0.8em;
  }
  dt {
    opacity: 0.65;
  }
  dd {
    margin: 0;
    font-weight: 700;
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
    gap: 0.2em;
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
