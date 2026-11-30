import { data } from "react-router";
import type { Route } from "./+types/request";
import { RequestDetail } from "../components/Tracker";
import { OG_IMAGE_META, SITE_ORIGIN } from "../lib/constants";
import { loadTracker, trackerAction } from "../lib/tracker.server";

// Live data, and admins see edit controls: never share a cached copy.
export function headers() {
  return { "Cache-Control": "private, no-cache" };
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const id = Number(params.id);
  const { requests, lenses, canEdit } = await loadTracker(request);
  const r = Number.isInteger(id) ? requests.find((x) => x.id === id) : undefined;
  if (!r) throw data("Request not found", { status: 404 });
  // Every request, named only, for the links between requests; every site
  // name in use, for the admin's site picker.
  const refs = requests.map(({ id, name, shortName }) => ({ id, name, shortName }));
  const allSites = canEdit
    ? [...new Map(requests.flatMap((x) => x.sites).map((s) => [s.name.toLowerCase(), s.name])).values()].sort((a, b) =>
        a.localeCompare(b)
      )
    : [];
  return { request: r, requests: refs, lenses, canEdit, allSites };
}

// Admin edits made on this page (the same ones the tracker's modal makes).
export async function action({ request }: Route.ActionArgs) {
  return trackerAction(request);
}

// The first sentence of the description (or all of it, if it has no full stop).
function firstSentence(text: string) {
  const t = text.replace(/\s+/g, " ").trim();
  const m = /^.*?[.!?](?=\s|$)/.exec(t);
  return m ? m[0] : t;
}

export function meta({ loaderData: d }: Route.MetaArgs) {
  if (!d) return [{ title: "Request not found" }];
  const r = d.request;
  const title = r.name;
  const desc = firstSentence(r.description);
  return [
    { title },
    ...(desc ? [{ name: "description", content: desc }, { property: "og:description", content: desc }] : []),
    { tagName: "link", rel: "canonical", href: `${SITE_ORIGIN}/tracker/${r.id}` },
    { property: "og:title", content: title },
    ...OG_IMAGE_META,
  ];
}

export default function RequestPage({ loaderData }: Route.ComponentProps) {
  const { request, requests, lenses, canEdit, allSites } = loaderData;
  return <RequestDetail key={request.id} r={request} requests={requests} lenses={lenses} canEdit={canEdit} allSites={allSites} />;
}
