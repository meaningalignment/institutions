// EXPLORATORY (branch explore/grid-from-tracker): the AGI grid's cells built
// from the tracker's requests instead of data/cells/*.md titles. A request
// sits in every cell of its rows × cols, so one request can fill several cells.

import { getRequests } from "./requests.server";
import { priority, requestStage } from "./requests";
import { COLS, ROWS, splitCellKey, type GridRequest } from "./constants";

// Cell key ("{row}-{col}") → its requests: those whose home cell it is
// (named), then those homed elsewhere (shown as their number only).
// Null when the database can't be reached, so the grid falls back to topics.
// DRAFT, for Joe to review: the cell where each multi-cell request is most
// needed, by request id. These override the spread-out pick below. If the
// idea sticks, this belongs in the tracker as a per-request field.
const MOST_NEEDED_AT: Record<number, string> = {
  3: "dyadic-rights", // Small claims for agent disputes
  9: "dyadic-preferences", // Negotiating over values, not positions
  11: "dyadic-thick-commitments", // Trust checks between agents
  19: "community-rights", // Appeals against an organization's agents
  27: "community-thick-commitments", // Written mandates and revision rules
  30: "community-preferences", // Group buying of shared outcomes
  31: "community-preferences", // Matching people with shared purposes
  34: "community-rights", // Property licenses tied to purpose
  35: "community-incentives", // Rules for shared agent resources
  38: "community-norms", // Discipline for agents' deployers
  45: "national-preferences", // Public values maps for policy
  48: "community-rights", // Tribunal for betrayed purposes
  53: "community-expertise", // Practitioner bodies that interpret mandates
  56: "global-thick-commitments", // Public authority over AI constitutions
  66: "national-incentives", // Sandbox economies for agents
  67: "global-protocols", // Circuit breakers for agent markets
  68: "dyadic-protocols", // Agent IDs backed by bonds
  69: "national-rights", // Liability for agents acting together
  70: "national-expertise", // Licensed private auditors for agents
  72: "global-expertise", // Watching for agent power clusters
  73: "dyadic-preferences", // Switchable perspectives in AI answers
  74: "dyadic-incentives", // Sharing ideas without losing them
  75: "community-incentives", // Allocating resources by the mission
  76: "community-thick-commitments", // Linking individual work to mission
  79: "national-rights", // Court track with AI drafting
  81: "community-protocols", // Systemwide alignment of agent incentives
  82: "group-incentives", // Task markets among agents
  83: "group-rights", // Whistleblowing channels for agents
};

export async function getGridRequests(): Promise<Record<string, GridRequest[]> | null> {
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
  for (const r of [...all].sort((a, b) => cellsOf(a).length - cellsOf(b).length || byPriority(a, b))) {
    let best = cellsOf(r).includes(MOST_NEEDED_AT[r.id]) ? MOST_NEEDED_AT[r.id] : "";
    if (!best)
      for (const key of cellsOf(r)) if (!best || (named.get(key) ?? 0) < (named.get(best) ?? 0)) best = key;
    homeOf.set(r.id, best);
    named.set(best, (named.get(best) ?? 0) + 1);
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
  return cells;
}
