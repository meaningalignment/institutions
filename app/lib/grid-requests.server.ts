// EXPLORATORY (branch explore/grid-from-tracker): the AGI grid's cells built
// from the tracker's requests instead of data/cells/*.md titles. A request
// sits in every cell of its rows × cols, so one request can fill several cells.

import { getRequests } from "./requests.server";
import { priority, requestStage } from "./requests";
import type { GridRequest } from "./constants";

// Cell key ("{row}-{col}") → its requests, ordered as routes/tracker-cell.ts
// orders them: highest priority (neglect × urgency × recognition) first.
// Null when the database can't be reached, so the grid falls back to topics.
export async function getGridRequests(): Promise<Record<string, GridRequest[]> | null> {
  let all;
  try {
    all = await getRequests();
  } catch (e) {
    console.error("grid: tracker unavailable", e);
    return null;
  }
  const cells: Record<string, GridRequest[]> = {};
  for (const r of all) {
    const item: GridRequest = {
      id: r.id,
      name: r.name,
      shortName: r.shortName,
      stage: requestStage(r.links, r.sites),
      priority: priority(r.scores),
      lenses: r.lenses,
      cellCount: r.rows.length * r.cols.length,
      sites: r.sites.length,
    };
    for (const row of r.rows) for (const col of r.cols) (cells[`${row}-${col}`] ??= []).push(item);
  }
  for (const list of Object.values(cells))
    list.sort((a, b) => (b.priority ?? -1) - (a.priority ?? -1) || a.name.localeCompare(b.name));
  return cells;
}
