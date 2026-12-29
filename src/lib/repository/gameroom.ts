// A launch by a Gameroom (github.com/anicolao/gameroom). It opens the game for every member of its room at the same address with the
// same `table` code: `launch=create` for the member who makes the game, `launch=join` for the others, and each member's `name`.
export interface GameroomLaunch {
  table: string;
  launch: 'create' | 'join';
  name: string | null;
}

export function gameroomAsked(search: string): GameroomLaunch | null {
  const query = new URLSearchParams(search);
  const table = query.get('table')?.trim() ?? '';
  const launch = query.get('launch');
  if (!/^[A-Za-z0-9]{4,24}$/.test(table) || (launch !== 'create' && launch !== 'join')) return null;
  return { table: table.toUpperCase(), launch, name: query.get('name')?.trim() || null };
}

/** The game of a Gameroom's table: one game for one table code, whoever asks and however often. */
export const gameroomGame = (table: string) => `GR-${table}`;
