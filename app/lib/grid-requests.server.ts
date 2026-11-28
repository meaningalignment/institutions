// EXPLORATORY (branch explore/grid-from-tracker): the AGI grid's cells built
// from the tracker's requests instead of data/cells/*.md titles. A request
// sits in every cell of its rows × cols, so one request can fill several cells.

import { getRequests } from "./requests.server";
import { priority, requestStage } from "./requests";
import { COLS, ROWS, type GridRequest } from "./constants";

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
  // Number requests grid-wide in reading order of their home cells (first
  // row × first col), highest priority first within a cell, so a request's
  // number is the same everywhere it appears.
  const rowIdx = (id: string) => ROWS.findIndex((x) => x.id === id);
  const colIdx = (id: string) => COLS.findIndex((x) => x.id === id);
  const byPriority = (a: { scores: any; name: string }, b: { scores: any; name: string }) =>
    (priority(b.scores) ?? -1) - (priority(a.scores) ?? -1) || a.name.localeCompare(b.name);
  const ordered = [...all].sort(
    (a, b) =>
      rowIdx(a.rows[0]) - rowIdx(b.rows[0]) || colIdx(a.cols[0]) - colIdx(b.cols[0]) || byPriority(a, b)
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
    for (const row of r.rows)
      for (const col of r.cols)
        (cells[`${row}-${col}`] ??= []).push({ ...base, home: row === r.rows[0] && col === r.cols[0] });
  });
  // In a cell: its own (home) requests by number, then references from elsewhere by number.
  for (const list of Object.values(cells)) list.sort((a, b) => Number(b.home) - Number(a.home) || a.num - b.num);
  return cells;
}
