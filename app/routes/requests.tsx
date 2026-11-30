import { redirect } from "react-router";
import type { Route } from "./+types/requests";
import { Tracker } from "../components/Tracker";
import { OG_IMAGE_META, SITE_NAME, SITE_ORIGIN } from "../lib/constants";
import { loadTracker, trackerAction } from "../lib/tracker.server";

// Live data, and admins see edit controls: never share a cached copy.
export function headers() {
  return { "Cache-Control": "private, no-cache" };
}

export async function loader({ request }: Route.LoaderArgs) {
  // Old links to a request's modal go to its own page.
  const id = Number(new URL(request.url).searchParams.get("request"));
  if (Number.isInteger(id) && id > 0) throw redirect(`/tracker/${id}`, 301);
  return loadTracker(request);
}

// The tracker's admin edits, and the AGI grid's featured-request pick, post here.
export async function action({ request }: Route.ActionArgs) {
  return trackerAction(request);
}

export function meta(_: Route.MetaArgs) {
  const title = `Institution tracker — ${SITE_NAME}`;
  const desc =
    "Requests for new institution designs: what each is for, where on the grid it sits, and the places that could adopt it.";
  return [
    { title },
    { name: "description", content: desc },
    { tagName: "link", rel: "canonical", href: `${SITE_ORIGIN}/tracker/` },
    { property: "og:title", content: title },
    { property: "og:description", content: desc },
    ...OG_IMAGE_META,
  ];
}

export default function Requests({ loaderData: { requests, lenses, canEdit } }: Route.ComponentProps) {
  return <Tracker requests={requests} lenses={lenses} canEdit={canEdit} />;
}
