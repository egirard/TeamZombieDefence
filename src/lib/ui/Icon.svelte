<script lang="ts">
  // Inline SVG icons. Every icon is direction-agnostic and carries no text.
  interface Props { name: 'sit' | 'player' | 'robot' | 'careless' | 'careful' | 'table' | 'play' | 'again' | 'coin' | 'sword' | 'spear' | 'skull' | 'hole' | 'bow' | 'wave' | 'ditch' | 'wall' | 'net' | 'flame' | 'pause' | 'flag' | 'yes' | 'no' | 'seats4' | 'seats6' | 'screen-small' | 'screen-large' | 'research' | 'lock' | 'up' | 'becomes' | 'swap'; size?: string }
  let { name, size = '1.6em' }: Props = $props();
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  {#if name === 'sit'}
    <circle cx="12" cy="7" r="3" /><path d="M6 21v-5a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v5" />
  {:else if name === 'player'}
    <circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" />
  {:else if name === 'robot'}
    <!-- A head with an aerial and two square eyes: an AI player. -->
    <rect x="5" y="8" width="14" height="11" rx="2" /><path d="M12 8V4" /><circle cx="12" cy="3.5" r="1" fill="currentColor" /><path d="M9 12.5v1.5M15 12.5v1.5" stroke-width="2.5" /><path d="M9.5 16.5h5" />
  {:else if name === 'careless'}
    <!-- The careless AI player: the robot with its eyes shut and its aerial askew. -->
    <rect x="4" y="8" width="16" height="12" rx="2.5" /><path d="M12 8l2.5-3.5" /><circle cx="15" cy="3.8" r="1" fill="currentColor" /><path d="M7.5 13h3M13.5 13h3" /><path d="M9.5 17h5" />
  {:else if name === 'careful'}
    <!-- The careful AI player: the robot with its eyes wide open and its aerial up. -->
    <rect x="4" y="8" width="16" height="12" rx="2.5" /><path d="M12 8V4" /><circle cx="12" cy="3.2" r="1" fill="currentColor" /><circle cx="8.8" cy="13" r="1.7" /><circle cx="15.2" cy="13" r="1.7" /><path d="M9.5 17.3h5" />
  {:else if name === 'table'}
    <rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="12" cy="12" r="4" />
  {:else if name === 'swap'}
    <!-- Two arrows passing each other: change places along the edge. -->
    <path d="M4 8h15" /><path d="M15 4l4 4-4 4" /><path d="M20 16H5" /><path d="M9 12l-4 4 4 4" />
  {:else if name === 'play'}
    <path d="M7 4l13 8-13 8z" fill="currentColor" />
  {:else if name === 'again'}
    <path d="M20 12a8 8 0 1 1-2.6-5.9" /><path d="M20 3v5h-5" />
  {:else if name === 'coin'}
    <circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" />
  {:else if name === 'sword'}
    <path d="M12 2v14" /><path d="M7 16h10" /><path d="M12 16v6" />
  {:else if name === 'spear'}
    <!-- A spear levelled at the enemy: the one who goes out to meet them. -->
    <path d="M4 20L19 5" /><path d="M12 5h7v7" />
  {:else if name === 'skull'}
    <path d="M5 11a7 7 0 0 1 14 0c0 3-1 4-2 5v3H7v-3c-1-1-2-2-2-5z" /><circle cx="9.5" cy="11" r="1.2" fill="currentColor" /><circle cx="14.5" cy="11" r="1.2" fill="currentColor" /><path d="M10.5 19v-2M13.5 19v-2" />
  {:else if name === 'wave'}
    <path d="M2 9c3-4 6-4 9 0s6 4 9 0" /><path d="M2 16c3-4 6-4 9 0s6 4 9 0" />
  {:else if name === 'bow'}
    <path d="M7 3a11 11 0 0 1 0 18" /><path d="M7 3v18" /><path d="M3 12h16" /><path d="M16 9l3 3-3 3" />
  {:else if name === 'ditch'}
    <!-- A trench seen from the side: level ground, a dip, level ground. -->
    <path d="M2 8h5l2.5 9h5l2.5-9h5" />
  {:else if name === 'wall'}
    <!-- Two courses of stone. -->
    <rect x="3" y="6" width="18" height="12" /><path d="M3 12h18M9 6v6M15 6v6M12 12v6" />
  {:else if name === 'net'}
    <!-- A round net: a ring crossed both ways. -->
    <circle cx="12" cy="12" r="9" /><path d="M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4M12 3v18M3 12h18" />
  {:else if name === 'flame'}
    <!-- A flame: a drop with a smaller one inside. Upright from the player's side, like the other tools. -->
    <path d="M12 2c1 4 6 7 6 12a6 6 0 0 1-12 0c0-2 1-3.5 2-5c1 1 1.5 2 2 2c1-3 1-6 2-9z" /><path d="M12 21a2.5 2.5 0 0 1-2.5-2.5c0-1.5 1.5-2.5 2.5-4.5c1 2 2.5 3 2.5 4.5A2.5 2.5 0 0 1 12 21z" fill="currentColor" stroke="none" />
  {:else if name === 'becomes'}
    <!-- An arrow from what a property is to what it becomes. Drawn, because the bundled font has no arrow and a system font differs between machines (G-20). -->
    <path d="M3 12h17" /><path d="M14 6l6 6-6 6" />
  {:else if name === 'pause'}
    <path d="M8 5v14M16 5v14" stroke-width="4" />
  {:else if name === 'flag'}
    <!-- A flag on its staff: giving up. -->
    <path d="M6 3v18" /><path d="M6 4h12l-3 4 3 4H6" />
  {:else if name === 'yes'}
    <path d="M4 13l5 5 11-12" stroke-width="3" />
  {:else if name === 'no'}
    <path d="M5 5l14 14M19 5L5 19" stroke-width="3" />
  {:else if name === 'seats4'}
    <!-- A table with a seat at each edge. -->
    <rect x="6" y="8" width="12" height="8" rx="1.5" /><g fill="currentColor" stroke="none"><circle cx="12" cy="4.5" r="1.8" /><circle cx="12" cy="19.5" r="1.8" /><circle cx="2.5" cy="12" r="1.8" /><circle cx="21.5" cy="12" r="1.8" /></g>
  {:else if name === 'seats6'}
    <!-- The same table with two seats at each long edge. -->
    <rect x="6" y="8" width="12" height="8" rx="1.5" /><g fill="currentColor" stroke="none"><circle cx="8.5" cy="4.5" r="1.8" /><circle cx="15.5" cy="4.5" r="1.8" /><circle cx="8.5" cy="19.5" r="1.8" /><circle cx="15.5" cy="19.5" r="1.8" /><circle cx="2.5" cy="12" r="1.8" /><circle cx="21.5" cy="12" r="1.8" /></g>
  {:else if name === 'screen-large'}
    <!-- A big screen, with the small one it is not marked inside it. -->
    <rect x="2" y="5" width="20" height="14" rx="1.5" stroke-width="2.5" /><rect x="8" y="9.5" width="8" height="5" rx="1" stroke-width="1" stroke-dasharray="1.5 1.5" />
  {:else if name === 'screen-small'}
    <!-- A small screen, inside the big one it is not. -->
    <rect x="2" y="5" width="20" height="14" rx="1.5" stroke-width="1" stroke-dasharray="1.5 1.5" /><rect x="8" y="9.5" width="8" height="5" rx="1" stroke-width="2.5" />
  {:else if name === 'research'}
    <!-- An open book: something to learn. -->
    <path d="M12 6c-2-1.5-5-2-9-2v14c4 0 7 .5 9 2c2-1.5 5-2 9-2V4c-4 0-7 .5-9 2z" /><path d="M12 6v14" />
  {:else if name === 'up'}
    <!-- Two chevrons pointing up: better. -->
    <path d="M6 12l6-6 6 6" /><path d="M6 19l6-6 6 6" />
  {:else if name === 'lock'}
    <rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" />
  {:else if name === 'hole'}
    <!-- The zombie hole inside its dotted no-post ring. -->
    <circle cx="12" cy="12" r="9.5" stroke-dasharray="0.5 3.5" /><circle cx="12" cy="12" r="4" fill="currentColor" />
  {/if}
</svg>
