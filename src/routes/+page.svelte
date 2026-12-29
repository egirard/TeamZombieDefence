<script lang="ts">
  import { onMount } from 'svelte';
  import { base } from '$app/paths';
  import { gameroomAsked } from '$lib/repository/lobby-open';
  import Icon from '$lib/ui/Icon.svelte';

  // A table shared through Lobby: a new room, or the room another table shows the code of.
  let code = $state('');
  const wanted = $derived(code.trim().toUpperCase());
  const valid = $derived(/^[A-Z0-9-]{3,32}$/.test(wanted));

  // A Gameroom opens the game at this address for each of its members: they go straight to the table, with everything it sent.
  onMount(() => {
    if (gameroomAsked(location.search)) location.replace(`${base}/table/${location.search}`);
  });
</script>

<svelte:head><title>Team Zombie Defence</title></svelte:head>

<main data-e2e-layout data-testid="lobby">
  <a class="enter" href="{base}/table/" data-testid="enter-table" aria-label="Open the table">
    <Icon name="table" size="6rem" />
  </a>
  <a class="fresh" href="{base}/table/?new=1" data-testid="new-table" aria-label="Start a new table">+</a>
  <section class="shared" aria-label="Tables that share a battle">
    <a class="share" href="{base}/table/?lobby=new" data-testid="share-table" aria-label="Start a table other tables can join">
      <Icon name="table" size="2rem" /><Icon name="table" size="2rem" />
    </a>
    <form class="join" onsubmit={(e) => { e.preventDefault(); if (valid) location.assign(`${base}/table/?lobby=${encodeURIComponent(wanted)}`); }}>
      <input bind:value={code} data-testid="join-code" aria-label="The code of the table to join" placeholder="CODE" maxlength="32" autocapitalize="characters" autocomplete="off" spellcheck="false" />
      <button type="submit" data-testid="join-table" aria-label="Join the table with this code" disabled={!valid}><Icon name="play" size="1.6rem" /></button>
    </form>
  </section>
  <p class="build" data-testid="build-marker">{__GIT_HASH__.slice(0, 7)}</p>
</main>

<style>
  :global(body) {
    margin: 0;
    background: #141d1a;
    color: #e8d8b0;
    font-family: 'Inter', sans-serif;
  }
  main {
    height: 100vh;
    display: grid;
    place-items: center;
    grid-template-rows: 1fr auto auto auto;
  }
  .enter {
    color: inherit;
    padding: 2rem;
    border: 3px solid currentColor;
    border-radius: 24px;
  }
  .fresh {
    color: inherit;
    font-size: 2rem;
    text-decoration: none;
    padding: 0.5rem 1.5rem;
  }
  .shared {
    display: flex;
    align-items: center;
    gap: 1.5rem;
    margin: 0.5rem 0 1rem;
  }
  .share {
    color: inherit;
    display: flex;
    gap: 0.4rem;
    padding: 0.6rem 1rem;
    border: 2px solid currentColor;
    border-radius: 14px;
  }
  .join {
    display: flex;
    gap: 0.5rem;
  }
  .join input {
    width: 8rem;
    font: inherit;
    font-size: 1.4rem;
    letter-spacing: 0.15em;
    text-align: center;
    text-transform: uppercase;
    color: inherit;
    background: transparent;
    border: 2px solid currentColor;
    border-radius: 14px;
    padding: 0.4rem 0.6rem;
  }
  .join button {
    color: inherit;
    background: transparent;
    border: 2px solid currentColor;
    border-radius: 14px;
    padding: 0.4rem 0.8rem;
  }
  .join button:disabled {
    opacity: 0.35;
  }
  .build {
    opacity: 0.5;
    font-size: 0.75rem;
    margin: 1rem;
  }
</style>
