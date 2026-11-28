import type { Route } from "./+types/home";
import { loadGridCells } from "../lib/content.server";
import { Grid } from "../components/Grid";
import { useBodyClass } from "../lib/useBodyClass";
import { OG_IMAGE_META, SITE_NAME, SITE_ORIGIN, TAB_META, TABS } from "../lib/constants";
import { staticContentHeaders } from "../lib/cache.server";
import { getCellFieldMap } from "../lib/resources.server";
import { getGridRequests } from "../lib/grid-requests.server";

export const headers = staticContentHeaders;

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

export async function loader(_: Route.LoaderArgs) {
  if (!homeLoaderCache) {
    // cellFields drives the research-fields row and the ?field= highlight.
    homeLoaderCache = { cells: loadGridCells(), cellFields: getCellFieldMap() };
  }
  // Tracker requests are live (not cached in-module); the route's
  // s-maxage=300 lets the CDN absorb repeat hits.
  const tracker = await getGridRequests();
  return { ...homeLoaderCache, cellRequests: tracker?.cells ?? null, requestDetails: tracker?.details ?? null };
}

export default function Home({ loaderData }: Route.ComponentProps) {
  useBodyClass("tab-agi");
  return (
    <>
      <div id="grid-view">
        <Grid
          tabId="agi"
          cells={loaderData.cells}
          cellFields={loaderData.cellFields}
          cellRequests={loaderData.cellRequests}
          requestDetails={loaderData.requestDetails}
        />
      </div>
    </>
  );
}
