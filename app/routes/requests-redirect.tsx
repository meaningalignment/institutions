import { redirect } from "react-router";
import type { Route } from "./+types/requests-redirect";

// The requests page became the tracker, which now lives under the home grid.
export function loader({ request }: Route.LoaderArgs) {
  const id = Number(new URL(request.url).searchParams.get("request"));
  return redirect(Number.isInteger(id) && id > 0 ? `/#request-${id}` : "/#tracker", 301);
}

export default function RequestsRedirect() {
  return null;
}
