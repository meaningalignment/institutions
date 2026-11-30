import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"), // AGI grid
  route("human", "routes/human.tsx"), // Human grid
  route("cell/:row/:col", "routes/cell.tsx"), // AGI cell detail
  route("human/:row/:col", "routes/human-cell.tsx"), // Human cell detail
  route("methods/:col", "routes/methods.tsx"), // Method column detail
  route("design-challenges", "routes/problem-sets.tsx"),
  route("problem-sets", "routes/problem-sets-redirect.tsx"), // Legacy URL
  route("curriculum", "routes/curriculum.tsx"),
  route("resources", "routes/resources.tsx"), // Canonical reading per field
  route("theory-of-change", "routes/theory-of-change.tsx"),
  route("tracker", "routes/requests.tsx"), // Requests for new institution designs
  route("tracker/cell/:row/:col", "routes/tracker-cell.ts"), // A cell's requests, as JSON for cell pages
  route("tracker/:id", "routes/request.tsx"), // One request's page
  route("requests", "routes/requests-redirect.tsx"), // Old URL → /tracker
  route("project-updates", "routes/project-updates.tsx"),
  route("researchers", "routes/researchers.tsx"), // Community page (DB)
  route("researchers/signal", "routes/researchers-signal.tsx"), // Signal group members, A–Z (DB)
  route("researchers/admin", "routes/admin.tsx", [
    index("routes/admin-scouts.tsx"),
    route("people", "routes/admin-people.tsx"),
    route("papers", "routes/admin-papers.tsx"),
    route("x-list", "routes/admin-x-list.tsx"),
    route("appreciations", "routes/admin-appreciations.tsx"), // MAI team only
  ]), // Internal community admin (email-code authenticated)
  route("researchers/:handle", "routes/researcher-profile.tsx"), // Researcher profile (DB)
  route("appreciate", "routes/appreciate.tsx"), // Appreciation notes + gems (unlinked)
  route("login", "routes/login.tsx"),
  route("logout", "routes/logout.tsx"),
  route("admin/*", "routes/admin-redirect.tsx"), // Legacy admin URLs
  route("fidelity", "routes/fidelity.tsx"), // → /?visions=fidelity
] satisfies RouteConfig;
