// EXPLORATORY (branch explore/grid-from-tracker): the AGI grid's cells built
// from the tracker's requests instead of data/cells/*.md titles. A request
// sits in every cell of its rows × cols, so one request can fill several cells.

import { getRequests } from "./requests.server";
import { priority, requestStage } from "./requests";
import { COLS, ROWS, splitCellKey, type GridRequest } from "./constants";

// Cell key ("{row}-{col}") → its requests: those whose home cell it is
// (named), then those homed elsewhere (shown as their number only).
// Null when the database can't be reached, so the grid falls back to topics.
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
    let best = "";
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
