import { redirect } from "react-router";
import type { Route } from "./+types/requests";

// The tracker now renders under the AGI grid on the home page. Old links go
// there: /tracker → /#tracker, and /tracker?request=<id> → /#request-<id>.
export function loader({ request }: Route.LoaderArgs) {
  const id = Number(new URL(request.url).searchParams.get("request"));
  return redirect(Number.isInteger(id) && id > 0 ? `/#request-${id}` : "/#tracker", 301);
}

export default function TrackerRedirect() {
  return null;
}
