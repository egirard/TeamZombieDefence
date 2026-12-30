<script lang="ts">
  import { onMount } from 'svelte';
  import { base } from '$app/paths';
  import { gameroomAsked } from '$lib/repository/gameroom';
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

<main data-e2e-layout data-testid="lobby" style:background-image="url({base}/splash.jpg)">
  <a class="enter" href="{base}/table/" data-testid="enter-table" aria-label="Open the table">
    <Icon name="table" size="4rem" />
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
    /* The splash picture fills the page whatever its shape; its title is at the top and in the middle, so that is what is kept. */
    background-color: #141d1a;
    background-size: cover;
    background-position: center 15%;
  }
  /* The picture is busy: everything laid over it has the table's dark green behind it. */
  .enter,
  .fresh,
  .share,
  .join input,
  .join button,
  .build {
    background: rgba(20, 29, 26, 0.86);
  }
  .enter {
    color: inherit;
    padding: 1.2rem;
    border: 3px solid currentColor;
    border-radius: 24px;
    align-self: end;
    margin-bottom: 0.5rem;
  }
  .fresh {
    color: inherit;
    font-size: 2rem;
    text-decoration: none;
    padding: 0.2rem 1.5rem;
    border-radius: 14px;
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
    border: 2px solid currentColor;
    border-radius: 14px;
    padding: 0.4rem 0.6rem;
  }
  .join button {
    color: inherit;
    border: 2px solid currentColor;
    border-radius: 14px;
    padding: 0.4rem 0.8rem;
  }
  .join button:disabled :global(svg) {
    opacity: 0.35;
  }
  .build {
    color: rgba(232, 216, 176, 0.6);
    font-size: 0.75rem;
    margin: 1rem;
    padding: 0.15rem 0.5rem;
    border-radius: 8px;
  }
</style>
