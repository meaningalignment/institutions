// The tracker's data and admin actions, used by /tracker and by each
// request's page (/tracker/<id>); the home route reads the requests for the
// grid. The action also handles the grid's featured-request choice per cell,
// which the grid posts to /tracker.
import { redirect } from "react-router";
import { getSignedInResearcher, requireAdminSession } from "./auth.server";
import {
  addRelation,
  removeRelation,
  createRequest,
  createSite,
  deleteRequest,
  deleteSite,
  getRequests,
  getLenses,
  createLens,
  updateLensField,
  deleteLens,
  updateRequestField,
  updateRequestFields,
  updateSiteField,
} from "./requests.server";
import { setGridFeatured } from "./grid-requests.server";
import { ROWS } from "./constants";
import type { InstitutionRequest } from "./requests";

export type ActionResult = { ok: boolean; error?: string; createdId?: number; createdLensId?: string };

const rowOrder = ROWS.map((r) => r.id);
const firstRowIndex = (r: InstitutionRequest) => Math.min(...r.rows.map((x) => rowOrder.indexOf(x)));

export async function loadTracker(request: Request) {
  const [session, requests, lenses] = await Promise.all([
    getSignedInResearcher(request),
    getRequests(),
    getLenses(),
  ]);
  requests.sort((a, b) => firstRowIndex(a) - firstRowIndex(b) || a.name.localeCompare(b.name));
  return { requests, lenses, canEdit: !!session?.isAdmin };
}

function positiveInteger(value: FormDataEntryValue | null) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function trackerAction(request: Request): Promise<ActionResult | Response> {
  await requireAdminSession(request);
  const fd = await request.formData();
  const intent = String(fd.get("intent") || "");
  const id = positiveInteger(fd.get("id"));
  const field = String(fd.get("field") || "");
  const value = String(fd.get("value") ?? "");
  try {
    if (intent === "set-featured") {
      // The grid: which of a cell's requests it spells out.
      const requestId = positiveInteger(fd.get("requestId"));
      if (!requestId) return { ok: false, error: "Missing request." };
      await setGridFeatured(String(fd.get("cellKey") || ""), requestId);
    } else if (intent === "create-lens") {
      const createdLensId = await createLens(String(fd.get("label") || ""), String(fd.get("url") || ""));
      return { ok: true, createdLensId };
    } else if (intent === "update-lens") {
      await updateLensField(String(fd.get("lensId") || ""), field, value);
    } else if (intent === "delete-lens") {
      await deleteLens(String(fd.get("lensId") || ""));
    } else if (intent === "create-request") {
      const createdId = await createRequest(String(fd.get("row") || ""), String(fd.get("column") || ""));
      return { ok: true, createdId };
    } else if (!id) {
      return { ok: false, error: "Missing id." };
    } else if (intent === "update-request") await updateRequestField(id, field, value);
    else if (intent === "update-request-many") await updateRequestFields(id, JSON.parse(value));
    else if (intent === "delete-request") {
      await deleteRequest(id);
      // From the request's own page, which no longer exists.
      if (fd.get("then") === "tracker") return redirect("/tracker");
    }
    else if (intent === "create-site") await createSite(id, value);
    else if (intent === "update-site") await updateSiteField(id, field, value);
    else if (intent === "delete-site") await deleteSite(id);
    else if (intent === "add-relation" || intent === "remove-relation") {
      // id is the "from" request; toId the other end.
      const toId = positiveInteger(fd.get("toId"));
      if (!toId) return { ok: false, error: "Choose a request to link." };
      const kind = String(fd.get("kind") || "");
      if (intent === "add-relation") await addRelation(id, toId, kind);
      else await removeRelation(id, toId, kind);
    }
    else return { ok: false, error: "Unknown action." };
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "The change could not be saved." };
  }
}
