import { redirect } from "react-router";
import type { Route } from "./+types/requests-redirect";

// The requests page became the tracker: /requests → /tracker, and
// /requests?request=<id> → that request's page.
export function loader({ request }: Route.LoaderArgs) {
  const id = Number(new URL(request.url).searchParams.get("request"));
  return redirect(Number.isInteger(id) && id > 0 ? `/tracker/${id}` : "/tracker", 301);
}

export default function RequestsRedirect() {
  return null;
}
