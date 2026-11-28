// EXPLORATORY (branch explore/grid-from-tracker): the AGI grid's cells built
// from the tracker's requests instead of data/cells/*.md titles. A request
// sits in every cell of its rows × cols, so one request can fill several cells.

import { getRequests } from "./requests.server";
import { priority, requestStage, type RequestLink, type RequestSite } from "./requests";
import { COLS, ROWS, colName, rowName, splitCellKey, type GridRequest } from "./constants";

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
  56: "global-thick-commitments", // Public authority over AI constitutions
  68: "dyadic-incentives", // Agent identity and performance bonds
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
export interface GridRequestDetail {
  id: number;
  name: string;
  shortName: string;
  description: string;
  stage: GridRequest["stage"];
  links: RequestLink[];
  sites: RequestSite[];
  cells: string[]; // "Community × Rights", in grid order
}

// Cell key ("{row}-{col}") → its requests (those named there first), plus
// each request's modal details. Null when the database can't be reached, so
// the grid falls back to topics.
export async function getGridRequests(): Promise<{
  cells: Record<string, GridRequest[]>;
  details: Record<number, GridRequestDetail>;
} | null> {
  let all;
  try {
    all = await getRequests();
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
  // 1. Clear calls and single-cell requests are fixed.
  let rest: typeof all = [];
  for (const r of all) {
    const cells = cellsOf(r);
    if (cells.includes(MOST_NEEDED_AT[r.id])) place(r.id, MOST_NEEDED_AT[r.id]);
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
    };
    for (const key of cellsOf(r)) (cells[key] ??= []).push({ ...base, home: key === homeOf.get(r.id) });
  });
  // In a cell: its own (home) requests by number, then references from elsewhere by number.
  for (const list of Object.values(cells)) list.sort((a, b) => Number(b.home) - Number(a.home) || a.num - b.num);
  const cellTitle = (key: string) => {
    const { row, col } = splitCellKey(key);
    return `${rowName(row)} × ${colName(col)}`;
  };
  const details: Record<number, GridRequestDetail> = {};
  for (const r of all)
    details[r.id] = {
      id: r.id,
      name: r.name,
      shortName: r.shortName,
      description: r.description,
      stage: requestStage(r.links, r.sites),
      links: r.links,
      sites: r.sites,
      cells: cellsOf(r).map(cellTitle),
    };
  return { cells, details };
}
