import type { Route } from "./+types/home";
import { loadGridCells } from "../lib/content.server";
import { Grid } from "../components/Grid";
import { useBodyClass } from "../lib/useBodyClass";
import { OG_IMAGE_META, SITE_NAME, SITE_ORIGIN, TAB_META, TABS } from "../lib/constants";
import { getCellFieldMap } from "../lib/resources.server";
import { getGridRequests } from "../lib/grid-requests.server";
import { loadTracker } from "../lib/tracker.server";
import { STAGES, requestStage, type Stage } from "../lib/requests";

// No shared caching: the grid's cells are read live from the tracker, and
// admins see the picker's featured-request checkboxes, so a CDN copy could
// show one person's view to another.
export function headers() {
  return { "Cache-Control": "private, no-cache" };
}

let homeLoaderCache:
  | { cells: ReturnType<typeof loadGridCells>; cellFields: ReturnType<typeof getCellFieldMap> }
  | undefined;

export function meta(_: Route.MetaArgs) {
  const m = TAB_META.agi;
  const title = `${TABS.agi.title} — ${SITE_NAME}`;
  const canonical = `${SITE_ORIGIN}${m.canonicalPath}`;
  return [
    { title },
    { name: "description", content: m.description },
    { name: "keywords", content: m.keywords },
    { tagName: "link", rel: "canonical", href: canonical },
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: SITE_NAME },
    { property: "og:title", content: title },
    { property: "og:description", content: m.description },
    { property: "og:url", content: canonical },
    ...OG_IMAGE_META,
  ];
}

export async function loader({ request }: Route.LoaderArgs) {
  if (!homeLoaderCache) {
    // cellFields drives the research-fields row and the ?field= highlight.
    homeLoaderCache = { cells: loadGridCells(), cellFields: getCellFieldMap() };
  }
  // The tracker is live (read on every request). If the database can't be
  // reached, the grid falls back to cell titles.
  let tracker: Awaited<ReturnType<typeof loadTracker>> | null = null;
  try {
    tracker = await loadTracker(request);
  } catch (e) {
    console.error("home: tracker unavailable", e);
  }
  const grid = tracker ? await getGridRequests(tracker.requests) : null;
  // How many requests are at each stage, for the progress strip under the grid switch.
  let progress: Record<Stage, number> | null = null;
  if (tracker) {
    progress = Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<Stage, number>;
    for (const r of tracker.requests) progress[requestStage(r.links, r.sites)] += 1;
  }
  return {
    ...homeLoaderCache,
    progress,
    cellRequests: grid?.cells ?? null,
    featured: grid?.featured ?? null,
    canEdit: tracker?.canEdit ?? false,
  };
}

export default function Home({ loaderData }: Route.ComponentProps) {
  useBodyClass("tab-agi");
  return (
    <div id="grid-view">
      <Grid
        tabId="agi"
        cells={loaderData.cells}
        cellFields={loaderData.cellFields}
        cellRequests={loaderData.cellRequests}
        featured={loaderData.featured}
        canEdit={loaderData.canEdit}
        progress={loaderData.progress}
      />
    </div>
  );
}
