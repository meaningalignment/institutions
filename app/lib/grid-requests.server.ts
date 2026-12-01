// EXPLORATORY (branch explore/grid-from-tracker): the AGI grid's cells built
// from the tracker's requests instead of data/cells/*.md titles. A request
// sits in every cell of its rows × cols, so one request can fill several cells.

import { getSql } from "./db.server";
import { getRequests } from "./requests.server";
import { priority, requestStage, type InstitutionRequest } from "./requests";
import { COLS, ROWS, splitCellKey, type GridRequest } from "./constants";

// Where a request is clearly most needed, by request id (Joe's call, drafted
// by Claude). These requests are named there. Every other multi-cell request
// is named wherever spreads names out best. If this sticks, it belongs in the
// tracker as a per-request field.
const MOST_NEEDED_AT: Record<number, string> = {
  3: "dyadic-rights", // Small claims for agent disputes
  7: "dyadic-protocols", // Staged ratification for agent-negotiated deals
  8: "dyadic-incentives", // Fair bargaining when one side's AI is much smarter
  9: "dyadic-thick-commitments", // Negotiating over values, not positions
  11: "dyadic-thick-commitments", // Trust checks between agents
  19: "group-rights", // Appeals against an organization's agents
  30: "community-incentives", // Combinatorial risk-sharing auctions
  31: "group-thick-commitments", // Associational discovery
  38: "community-norms", // Discipline for agents' deployers
  45: "national-thick-commitments", // Public values maps for policy
  48: "global-thick-commitments", // Purpose review tribunal
  56: "global-rights", // Public authority over AI constitutions
  68: "global-protocols", // Agent identity and performance bonds
  69: "national-rights", // Liability for agents acting together
  70: "national-expertise", // Licensed private auditors for agents
  72: "global-expertise", // Watching for agent power clusters
  74: "dyadic-expertise", // Sharing ideas without losing them
  75: "group-thick-commitments", // Allocating resources by the mission
  79: "national-rights", // Court track with AI drafting
  81: "community-incentives", // Alignment compilers
  82: "group-incentives", // Task markets among agents
  83: "group-expertise", // Reporting channels with an empowered responder
};

// Everything the grid's request modal shows, once per request.
// Postgres "undefined_table": institutions_grid_featured before its migration runs.
function isMissingTable(error: unknown) {
  return (error as { code?: string } | null)?.code === "42P01" || /does not exist/.test(String((error as Error)?.message));
}

// Admins' picks of which request a cell spells out: cell key → request id,
// and when each was made (featuring a request also makes that cell its home;
// the latest pick wins when a request is featured in several cells).
async function getFeaturedOverrides(): Promise<Map<string, { id: number; at: number }>> {
  try {
    const rows = (await getSql()`SELECT cell_key, request_id, updated_at FROM institutions_grid_featured`) as {
      cell_key: string;
      request_id: number;
      updated_at: Date | string | null;
    }[];
    return new Map(rows.map((r) => [r.cell_key, { id: r.request_id, at: r.updated_at ? new Date(r.updated_at).getTime() : 0 }]));
  } catch (error) {
    if (isMissingTable(error)) return new Map();
    throw error;
  }
}

export async function setGridFeatured(cellKey: string, requestId: number) {
  const { row, col } = splitCellKey(cellKey);
  if (!ROWS.some((r) => r.id === row) || !COLS.some((c) => c.id === col)) throw new Error("Unknown cell.");
  await getSql()`
    INSERT INTO institutions_grid_featured (cell_key, request_id, updated_at)
    VALUES (${cellKey}, ${requestId}, now())
    ON CONFLICT (cell_key) DO UPDATE SET request_id = EXCLUDED.request_id, updated_at = now()
  `;
}

// Cell key ("{row}-{col}") → its requests (home ones first), and the one each
// cell names as its example (its "featured" request): one of its home
// requests, or, for a cell with none, one borrowed from another cell. Null when the database can't be
// reached, so the grid falls back to topics. Pass the requests when the
// caller already has them.
export async function getGridRequests(requests?: InstitutionRequest[]): Promise<{
  cells: Record<string, GridRequest[]>;
  featured: Record<string, number>;
} | null> {
  let all: InstitutionRequest[];
  let overrides: Map<string, { id: number; at: number }>;
  try {
    [all, overrides] = await Promise.all([requests ?? getRequests(), getFeaturedOverrides()]);
  } catch (e) {
    console.error("grid: tracker unavailable", e);
    return null;
  }
  // Each request's name shows in one "home" cell, chosen to spread names
  // out: requests with the fewest cells (fewest choices) go first, highest
  // priority first among those, and each takes whichever of its cells has the
  // fewest names so far (ties: earliest in reading order). Its other cells
  // show only its number.
  const rowIdx = (id: string) => ROWS.findIndex((x) => x.id === id);
  const colIdx = (id: string) => COLS.findIndex((x) => x.id === id);
  const cellOrder = (key: string) => {
    const { row, col } = splitCellKey(key);
    return rowIdx(row) * COLS.length + colIdx(col);
  };
  const cellsOf = (r: (typeof all)[number]) =>
    r.rows.flatMap((row) => r.cols.map((col) => `${row}-${col}`)).sort((a, b) => cellOrder(a) - cellOrder(b));
  const byPriority = (a: (typeof all)[number], b: (typeof all)[number]) =>
    (priority(b.scores) ?? -1) - (priority(a.scores) ?? -1) || a.name.localeCompare(b.name);
  const named = new Map<string, number>();
  const homeOf = new Map<number, string>();
  const place = (id: number, key: string) => {
    homeOf.set(id, key);
    named.set(key, (named.get(key) ?? 0) + 1);
  };
  // 0. A request an admin featured in a cell lives there (latest pick wins).
  const pickedHome = new Map<number, { key: string; at: number }>();
  for (const [key, o] of overrides) {
    const prev = pickedHome.get(o.id);
    if (!prev || o.at > prev.at) pickedHome.set(o.id, { key, at: o.at });
  }
  // 1. Admins' picks, clear calls and single-cell requests are fixed.
  let rest: typeof all = [];
  for (const r of all) {
    const cells = cellsOf(r);
    const picked = pickedHome.get(r.id)?.key;
    if (picked && cells.includes(picked)) place(r.id, picked);
    else if (cells.includes(MOST_NEEDED_AT[r.id])) place(r.id, MOST_NEEDED_AT[r.id]);
    else if (cells.length === 1) place(r.id, cells[0]);
    else rest.push(r);
  }
  // 2. Name as many still-unnamed cells as possible: a maximum matching
  //    between those cells and the remaining requests (augmenting paths), so
  //    one request isn't spent on a cell that another could have covered.
  const empty = [...new Set(all.flatMap(cellsOf))].filter((k) => !named.get(k)).sort((a, b) => cellOrder(a) - cellOrder(b));
  const holder = new Map<number, string>(); // request id → the empty cell it names
  const cellHolder = new Map<string, (typeof all)[number]>();
  const tryCell = (k: string, seen: Set<number>): boolean => {
    for (const r of rest.filter((x) => cellsOf(x).includes(k)).sort(byPriority)) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      const prev = holder.get(r.id);
      if (!prev || tryCell(prev, seen)) {
        holder.set(r.id, k);
        cellHolder.set(k, r);
        return true;
      }
    }
    return false;
  };
  for (const k of empty) tryCell(k, new Set());
  for (const [k, r] of cellHolder) if (holder.get(r.id) === k) place(r.id, k);
  rest = rest.filter((r) => !homeOf.has(r.id));
  // 3. The rest go wherever has the fewest names.
  for (const r of rest.sort((a, b) => cellsOf(a).length - cellsOf(b).length || byPriority(a, b))) {
    let best = "";
    for (const key of cellsOf(r)) if (!best || (named.get(key) ?? 0) < (named.get(best) ?? 0)) best = key;
    place(r.id, best);
  }
  // Each cell spells out one of its own (home) requests: an admin's pick if
  // that request still lives there (it wasn't featured somewhere else since),
  // else its highest-priority home request. A request has exactly one home,
  // so no request is ever spelled out in two cells.
  const allCells = [...new Set(all.flatMap(cellsOf))].sort((a, b) => cellOrder(a) - cellOrder(b));
  const featuredOf = new Map<string, number>();
  for (const key of allCells) {
    const homes = all.filter((r) => homeOf.get(r.id) === key).sort(byPriority);
    if (!homes.length) continue;
    const pick = overrides.get(key)?.id;
    featuredOf.set(key, homes.some((r) => r.id === pick) ? pick! : homes[0].id);
  }
  // 4. A cell with no home requests borrows one its home cell doesn't spell
  //    out (so it was shown nowhere): that request moves its home here. A
  //    maximum matching again, so as many cells as possible get a name;
  //    candidates with the fewest cells, then highest priority, first.
  const shownNow = new Set(featuredOf.values());
  const unshown = all
    .filter((r) => !shownNow.has(r.id))
    .sort((a, b) => cellsOf(a).length - cellsOf(b).length || byPriority(a, b));
  const borrowed = new Map<number, string>(); // request id → the nameless cell it names
  const borrowTry = (k: string, seen: Set<number>): boolean => {
    for (const r of unshown) {
      if (seen.has(r.id) || !cellsOf(r).includes(k)) continue;
      seen.add(r.id);
      const prev = borrowed.get(r.id);
      if (!prev || borrowTry(prev, seen)) {
        borrowed.set(r.id, k);
        return true;
      }
    }
    return false;
  };
  for (const k of allCells) if (!featuredOf.has(k)) borrowTry(k, new Set());
  for (const [id, k] of borrowed) {
    homeOf.set(id, k);
    featuredOf.set(k, id);
  }
  // 5. A cell still without a name borrows one as its example: its
  //    highest-priority request, preferring one no other such cell has
  //    borrowed. That request keeps its home, so its name shows in both cells.
  const lent = new Set<number>();
  for (const key of allCells) {
    if (featuredOf.has(key)) continue;
    const here = all.filter((r) => cellsOf(r).includes(key)).sort(byPriority);
    const pick = here.find((r) => !lent.has(r.id)) ?? here[0];
    if (!pick) continue;
    lent.add(pick.id);
    featuredOf.set(key, pick.id);
  }
  // Numbers run in reading order of home cells, highest priority first within a cell.
  const ordered = [...all].sort(
    (a, b) => cellOrder(homeOf.get(a.id)!) - cellOrder(homeOf.get(b.id)!) || byPriority(a, b)
  );
  const cells: Record<string, GridRequest[]> = {};
  ordered.forEach((r, i) => {
    const base = {
      id: r.id,
      name: r.name,
      shortName: r.shortName,
      stage: requestStage(r.links, r.sites),
      priority: priority(r.scores),
      lenses: r.lenses,
      cellCount: r.rows.length * r.cols.length,
      sites: r.sites.length,
      num: i + 1,
      shown: true,
    };
    for (const key of cellsOf(r)) (cells[key] ??= []).push({ ...base, home: key === homeOf.get(r.id) });
  });
  // In a cell: its own (home) requests by number, then references from elsewhere by number.
  for (const list of Object.values(cells)) list.sort((a, b) => Number(b.home) - Number(a.home) || a.num - b.num);
  const featured: Record<string, number> = Object.fromEntries(featuredOf);
  // A request whose name no cell spells out has been squeezed out of the grid.
  const shownIds = new Set(Object.values(featured));
  for (const list of Object.values(cells)) for (const r of list) r.shown = shownIds.has(r.id);
  return { cells, featured };
}
