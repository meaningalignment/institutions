# Institutions

Interactive grid for exploring institutional design across scales (dyadic to global) and mechanisms (protocols, preferences, rights, incentives, expertise, norms, thick commitments), with two tabs — AGI and Human — plus toggleable **visions** layered on the AGI grid. The grids share detail bodies from `data/cells/`, but their grid-level data is separate: AGI labels come from each cell H1, while the Human grid's dated institution records and timeline live in `data/human-institutions.json`. A **vision** (the first, id `fidelity`, is labelled "Telocracy") is an extensible overlay, not a separate tab: a cell opts in via `visions:` frontmatter (which supplies the grid chip label) and contributes `{vision: id}`-tagged design challenges. Visions are off by default and toggled from the AGI grid's vision selector or a detail page; the selection is shared across pages via a `?visions=` URL param + localStorage.

This file documents the schema mechanics (frontmatter, section headings, how content renders). The cell quality bar — the principles we hold cells to and the checklist for evaluating one — lives in [STANDARDS.md](STANDARDS.md). The execution plan for bringing cells into compliance is in [plans/cell-standards-compliance.md](plans/cell-standards-compliance.md).

## Build

```
npm install
npm run dev        # React Router (Vite) dev server at http://localhost:5173/
npm run build      # → build/ : client bundle + SSR server bundle
```

The site is a **React Router v8 framework-mode app (SSR)** in `app/`. Pages are server-rendered at request time — nothing is committed as static HTML. Deployed on Vercel with zero-config React Router detection (`vercel.json` → `{ "framework": "react-router" }`).

The Markdown/YAML/JSON under `data/` is **bundled into the build** by the `siteContent()` Vite plugin (`vite.config.ts`), exposed as the `virtual:site-content` module and read through `app/lib/content.server.ts`. Content therefore ships inside the server bundle and is never read from disk at runtime (required for Vercel serverless; `import.meta.glob` raw is avoided because rolldown's SSR pass mishandles it).

Grid loaders must use `loadGridCells()`, which returns only the H1 summary and grid-visible metadata; never return `loadCells()` from a grid route, because that serializes every Markdown body into the client data response. `content.server.ts` memoizes parsed cells, method tags, curriculum metadata, and human-institution JSON for the lifetime of a server instance. Routes that render Markdown to HTML (detail, methods, design challenges, curriculum, and theory of change) likewise cache their finished serializable result, so repeat requests do not reparse or rerender build-bundled content. Static content routes export the native `Cache-Control` policy from `app/lib/cache.server.ts`; do not apply it to DB-backed Community/Admin routes.

Routes (`app/routes.ts`): `/` (AGI grid), `/human` (Human grid), `/cell/:row/:col` + `/human/:row/:col` (cell detail — real, crawlable URLs), `/methods/:col`, `/design-challenges`, `/curriculum` (admin-only preview; unlinked from nav), `/resources`, `/theory-of-change`, `/tracker` (requests for new institution designs; DB-backed, public, admins edit in place; `/requests` redirects there) + `/tracker/:id` (one request's page; `/tracker?request=<id>` redirects there), `/researchers` + `/researchers/signal` (Signal group members only, alphabetical, no scout/community split; "Scouts for" is hidden there for now, so restore it once the scouts are bought in, see the TODO in `app/routes/researchers-signal.tsx`) + `/researchers/:handle` (Community, DB-backed; any signed-in researcher, signed-out visitors go to `/login` and back; currently unlinked from the grids), `/researchers/admin` + `/researchers/admin/people` + `/researchers/admin/papers` + `/researchers/admin/x-list` (internal, email-code authenticated; legacy `/admin/*` URLs redirect here) + `/researchers/admin/appreciations` (MAI team only) (internal routes require the admin flag), `/appreciate` (appreciation notes and gems; unlinked; no sign-in needed to send), `/login` + `/logout`, `/fidelity` → redirect to `/?visions=fidelity`.

### Curriculum page

The `/curriculum` route's HTML is built server-side by `buildCurriculum(cells)` in `app/lib/curriculum.server.ts` from `data/curriculum.md` (it uses the loaded cells so the institution picker can label tiles with cell H1s). The H1 is the page title; each `## N. Name` H2 becomes a collapsible `.curr-field` section. Its **stable id** keeps the leading number (`slugify(name)`, e.g. `## 1. The Big Picture` → `1-the-big-picture`) so links never move, but the **display title** strips the number — the visible number is a `.curr-field-num` badge re-derived dynamically so re-ranking can renumber it. A sidebar (each link carries a `.curr-sidebar-num` badge + `.curr-sidebar-label`) + scrollspy + a chip TOC are derived from the fields.

**Entry-axis pickers.** Under the intro the page renders two foldable `<details class="curr-picker">` blocks, both collapsed by default:

- **"Start from a problem you care about"** — one tile per problem theme.
- **"Start from an institution we need to build"** — one tile per live AGI cell that a theme lists as an exemplar (label = cell H1, sorted alphabetically). A cell that belongs to multiple themes **merges** their field rankings (first occurrence of a field wins its position + gain line).

Clicking any tile floats the relevant fields to the top (in ranking order — a theme lists however many fields are genuinely relevant, often 4–5, with `1-the-big-picture` appended last as orienting reading), injects a per-field `.curr-gain` block at the top of each relevant field's body (a "What you'll gain" label + the field's motivating relevance line), and dims + collapses the rest under an "Other fields" divider. **The sidebar reorders to mirror the main column, and both the field-heading numbers and the sidebar numbers renumber** (relevant fields 1..N; dimmed fields get a blank heading number and a `·` in the sidebar). A single shared "Show all fields" control (or re-clicking the active tile) restores the exact original DOM order, numbering, and removes injected nodes. With JS off all fields stay visible and the pickers are inert.

The active selection surfaces as a fixed top-right **`.curr-selection-chip`** ("Problem: …" / "Institution: …") with an **×** that clears back to the all-fields view. While a selection is active the two picker boxes **collapse** (`.curr-pickers.is-collapsed`) to a faint "Change selection" line — the chip is the live control; clicking "Change selection" re-expands the pickers (opening the one holding the active tile) without clearing the selection. Selection is mirrored to the **URL** as a mutually-exclusive `?problem=<theme-id>` or `?institution=<cell-id>` param (via `history.replaceState`), so a pre-selected state is deep-linkable; on load the page reads the param and applies it (clearing the param if it's stale/unknown). This reranking + scrollspy behavior lives in `app/lib/curriculum-init.ts` (`select(kind, id)` / `setChip` / `setUrl` / `collapsePickers`), run once from a `useEffect` on the client after hydration.

The taxonomy lives in its own file, **`data/curriculum-map.yaml`** (loaded by `loadCurriculumMap` in `app/lib/content.server.ts`); `curriculum.md` is pure prose. The YAML is a list of themes:

```yaml
themes:
  - id: theme-id                 # used in the ?problem=<id> URL param
    label: Theme label           # picker tile + chip label
    description: one line shown under the tile label
    cells: [cell-id, cell-id]    # live AGI cells; drives the institution picker
    fields:                      # ordered by relevance; BP appended last
      - id: 4-microeconomics     # must be a real field slug
        gain: >-                 # the field's "What you'll gain" block
          Motivating, capability-framed, nails why this field is relevant.
```

List as many or as few fields as are genuinely relevant (often 4–5), in relevance order, with `1-the-big-picture` appended last as orienting reading. The route emits the picker tiles, adds `data-field="<slug>"` to each `.curr-field`, and writes a `<script type="application/json" id="curr-theme-map">` blob of `{ themes: { themeId: { label, fields:[{id,bridge}] } }, cells: { cellId: { label, themes:[themeId,...] } } }` that the client reorders from (the `bridge` key carries each field's `gain` text). The build validates every referenced field `id` against the real field slugs and every `cells:` id against the loaded cells, and `console.warn`s on unknown fields, empty field lists, TODO/empty gain lines (scaffolds), or institutions that are missing/`hide_agi`.

### Resources page

`/resources` lists the research network's work by field, from the Markdown reading lists in `data/resources/` (see "Resources content" below). A left rail (a select on mobile) holds **Overview** and the visible fields (`?field=<research-field id>`): `RESOURCE_FIELDS`, i.e. every `RESEARCH_FIELDS` entry without `hidden: true`. A hidden field (currently Philosophy of AI, Political philosophy, and Economics of AI) keeps its file in `data/resources/` but is left out of `/resources`, the grid field views, and `getCellFieldMap()`. With no field, the page is an **overview**: an intro (what the directory is, and that it's a sister project to Pax Machina), a directory of the fields (blurb, corresponding researcher, work count), what a corresponding researcher does and that the lists are not exhaustive or canonical, what each of the three sections is for, "Write to a field" (the pilot email service: what it is for, the paid "switchboard operators" who read each address and route questions to someone with relevant expertise, example questions, and the field email addresses; field pages note under the address that an operator routes it to the right experts), and "Elsewhere" (external bibliographies, hardcoded in the route). With a field selected, the header becomes that field: the field name as H1, the blurb as lede (the same one the overview's directory shows), its corresponding researcher (labelled "Curated by"; shown as "TBD" on the overview directory and field pages unless the field file sets `curator_confirmed: true` — unconfirmed names stay in the field files), a "Relevant for" link to the AGI grid highlighting the institutions that draw on it (labelled "N grid cells", with the top cell named and linked underneath, "A and 6 others", cells where the field ranks highest first), and its email address; each of these three facts carries a one-line note under its value, and two labels link to the paragraph that explains them on the overview ("Curated by" → `#bib-curator`, "Write to" → `#bib-write`) (blurb, curator and email come from each field file; section names and descriptions are `SECTIONS` in `app/routes/resources.tsx`). Author and curator names link to the person's X account when `data/resources/people.md` lists them, and are plain text otherwise (names are matched on first + last name via `researcherKey`, so middle initials and hyphenation don't matter). Below come three collapsible sections, driven by each work's `section`: **Selected papers** (must-reads; title, byline, one-line summary), **Work in the field** (title and byline), and **Foundations** (enum value `background`: older work the field builds on). Within each section a field page lists works in the order of its file. Bylines end with venue and publication kind ("2022 · PNAS · Peer-reviewed"). Grid cells and fields are joined by one map, `getCellFieldMap()` in `app/lib/resources.server.ts`: each cell's top three fields by number of works on that field's list naming it in `Cells` (ties by field id). It drives the "Further reading" line on AGI cell pages, the "Relevant for" count on `/resources`, and the AGI grid's `?field=<id>` highlight (non-matching cells dimmed, a "← Back to {field}" link to `/resources?field=`, and the field carried into cell links so a cell's "Back to grid" returns to the highlighted grid) and its final **Most relevant fields** row (each column's top three fields, linking to `/resources?field=`).

The loader returns field details and list sizes for every view but works only for the field on screen, so a page doesn't carry the whole bibliography.

### Resources content

The reading lists live in `data/resources/` as Markdown that contributors edit through GitHub pull requests (the README walks them through it). The `siteContent()` Vite plugin parses them **at build time** with `parseResources()` in `app/lib/resources.ts`, so `virtual:site-content` carries the parsed result. Any problem (an unknown cell, Type, detail or section heading, a malformed line, a duplicate link, a missing field file) throws one error naming each file and line, which fails `npm run build` and the dev server. `app/lib/resources.ts` must stay free of server-only and virtual imports because `vite.config.ts` loads it.

- `data/resources/{field-id}.md` — one per `RESEARCH_FIELDS` entry (ids and labels in `app/lib/research-fields.ts`, which also sets rail order). Frontmatter `curator`, `curator_bio`, `curator_confirmed` (true shows the curator on the page), `email`; then `# {Field label}` (must match the label), the blurb paragraph, and the sections `## Selected papers` / `## Work in the field` / `## Foundations` (section ids `selected` / `field` / `background`).
- An entry is `- [Title](https://…)` followed by optional indented `  - Key: value` lines: `Authors` (comma-separated, may end in `et al.`), `Year`, `Venue`, `Type` (one of `WORK_TYPES`), `Cells` (comma-separated cell keys), `Summary` (shown only under Selected papers). Long values may wrap onto lines indented four or more spaces. A work on several fields is repeated in each file.
- HTML comments are ignored, so `<!-- … -->` hides an entry without deleting it.
- `elsewhere.md` — the overview's "Elsewhere" list: an intro paragraph (the section intro) and entries with `By` and `Note`.
- `people.md` — `- [Name](url)` lines; the X profile each author or curator name links to.

The content was migrated from the `canonical_works` table in the shared ecosystem Postgres. This app no longer reads that table.

This repo owns the shared Neon database's schema. Change it with an idempotent `scripts/migrate-*.mjs` script (`CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, seeds with `ON CONFLICT DO NOTHING`) wired up as an `npm run db:migrate:*` command, following `scripts/migrate-appreciations.mjs`. The `/resources` reading lists are not in the database (see "Resources content"); `canonical_works` is still read for researcher profiles and the Papers admin tab. The ecosystem app (`meaningalignment/ecosystem`, being retired) still uses the same database, but its Prisma schema is out of date and would drop this app's tables, so schema pushes from it are disabled: its `db:push` script refuses and its `prisma.config.ts` blocks `prisma db push`/`migrate`. There is no `db:push` here either. If ecosystem stays in use, take care that changes don't break the tables and columns it reads (`researchers`, `researcher_involvements`, `canonical_works`, and others).

### Dev workflow

`npm run dev` runs the React Router (Vite) dev server at `http://localhost:5173/` with HMR — editing anything under `data/` or `app/` reloads. `npm run typecheck` runs `react-router typegen && tsc`.

The **Kanban** editorial tool is separate and local-only: `npm run kanban` at `http://127.0.0.1:5174/`.

### Kanban

The Kanban is a local-only tool — not part of the app or the deploy. It renders nine status columns (`not_started` → `summary_draft` → `summary_needs_work` → `summary_ok` → `body_draft` → `body_needs_work` → `body_ok` → `expert_selected` → `expert_reviewed`) live from the markdown files, lets you drag cards between columns and click owner pills to reassign (`oliver` / `joe` / `ryan` / `none`), and writes the edits back into the YAML frontmatter. Dragging a card into an expert stage prompts for the reviewer's name, stored in the free-text `expert:` frontmatter field (also editable via the card's expert pill). Cards with inline editorial notes in their body display a `✎ N` badge. Everything kanban-specific lives in `scripts/kanban.js` and `scripts/kanban.css`; it reads/writes `data/` directly and is independent of the React Router app.

## Stack

- **React Router v8** (framework mode, SSR) + **React 19** + **TypeScript**, built with **Vite** + **Tailwind CSS v4**. All app code lives in `app/`.
- Content is Markdown/YAML/JSON under `data/`, bundled into the build via `virtual:site-content`. Cells are `{row}-{col}.md` (e.g. `dyadic-norms.md`).
- `marked` renders markdown and `js-yaml` parses frontmatter — both **server-side**, in route loaders / `app/lib/*.server.ts`. Cell bodies are rendered to HTML on the server and injected.
- The **ecosystem** Neon Postgres (researchers) is queried via `@neondatabase/serverless` (`app/lib/db.server.ts`, `POSTGRES_URL` env) for the Community page and `/researchers/admin`.
- Deployed on Vercel (`vercel.json` → `framework: react-router`).

## Data layout

- `data/cells/{row}-{col}.md` — canonical detail body. The H1 is the AGI-grid summary and AGI detail title; the body supplies the detail content for both tabs.
- `data/human-institutions.json` — canonical Human-grid timeline, Human detail titles, and dated institution records. A cell can accumulate multiple institutions over time; selecting a stop shows every record up to that era and highlights records whose `era` is the selected stop.
- `data/methods/{col}.md` — column-level reference (textbooks, tutorials, key concepts) shared across both tabs. Frontmatter declares which method tags appear in the grid's methods row and whether they're bolded per tab. Methods content shows as a right-side rail on each detail page.
- **Visions** have no data directory. They are declared by the `VISIONS` const in `app/lib/constants.ts` (each entry: `id`, `label`, `color`, `description`). A cell joins a vision through its `visions:` frontmatter and `{vision: id}`-tagged design challenges (see Cell schema). Fidelity content used to live in `data/fidelity/`; it now lives inside the relevant `data/cells/` files as fidelity-tagged design challenges.
- `data/resources/` — the `/resources` reading lists, one Markdown file per research field plus `elsewhere.md` and `people.md` (see "Resources content").
- The **ecosystem** researcher DB (Neon Postgres) is external to this repo — see the Stack section. It joins to cells on `cell_key = {row}-{col}`.

## Community & admin (ecosystem DB)

Two DB-backed areas, both server-rendered from the `ecosystem` Postgres via `app/lib/researchers.server.ts` / `admin.server.ts` (connection in `POSTGRES_URL`):

- **`/researchers` — Community page.** Shown only to signed-in researchers (`requireSignedIn` in `app/lib/auth.server.ts`; admin is not required, and profiles are gated the same way). Three groups (see `getCommunity`): **Scouts & Advisors** (the `advisors` table, shown with their `advises_about`), **Community members** (anyone with a Signal/Slack/Zoom/workshop `researcher_involvements` row), and **Friends** (`commitment` in `committed`/`warm`, not already grouped). Cards + `/researchers/:handle` profiles are styled in the shared wiki system (`app/components/ResearcherCard.tsx`). Researcher `photo_url`s are site-relative (`/photos/<name-slug>.<ext>`, slug as in `researcherNameSlug`) and served from `public/photos/`, through Vercel's image optimizer in production (`localPatterns` in `vercel.json`). The files were copied from the ecosystem app, which shares the database and still serves its own copy at the same paths; add new photos here. Public biographies are stored in `researchers.bio` with attribution in `bio_source_url`; run `npm run db:migrate:researcher-bios` once, then `npm run db:import:pax-bios` to refresh matching biographies from Pax Machina's public About page. The page is linked as an expandable **Research community** section in the wiki sidebar, with anchors to all three groups.
- **`/researchers/admin`, `/researchers/admin/people`, `/researchers/admin/papers`.** Internal dashboard implemented as a nested React Router layout with leaf routes and leaf-owned loaders/actions. The Community heading has an authenticated edit toggle that switches between `/researchers` and the admin; legacy `/admin/*` URLs redirect to the new location. The parent and every leaf loader/action require an admin session (see Admin authentication) so parallel React Router data requests cannot bypass the layout gate. **Scouts** (`/researchers/admin`) is an alphabetized list of current advisors with autosaving `advises_about` fields and a researcher-name combobox for adding people. **Papers** (`/researchers/admin/papers`) lists `canonical_works` alphabetically, autosaves title/URL, and manages alphabetized researcher associations through the same combobox. **People** (`/researchers/admin/people`) includes every researcher, including people with no involvement; closeness edits the `researchers.commitment` field inline, Signal membership is always visible, and a compact status summary such as “Slack · 2 Zooms · 1 workshop” expands to the underlying Slack/Zoom/workshop checkboxes. “Cold” is the product label for the compatibility storage key `not-on-slack`; Slack membership itself is an involvement, never a closeness level. Under name search, a gear row reading “Showing all people” or summarizing the active query opens a popover that combines multi-select closeness (OR) with scout/non-scout, Signal, Slack, X list, and other-involvement filters (AND). An **X list** checkbox beside Signal adds or removes the person on the X list straight away (see X list sync); it is disabled for people with no handle. **Copy Markdown** exports only the currently visible people as compact name/handle/closeness/involvement bullets. Membership checkboxes mutate one association at a time so concurrent autosaves do not replace the full set or overwrite existing evidence.

### Admin authentication

`/login` asks **who you are** (a researcher-name picker over the whole roster) rather than for an email. If the record has `researchers.email`, the page shows it **masked** (`maskEmail` in `app/lib/auth.server.ts`, e.g. `j••@m••••.org`; common webmail domains shown in full) so the owner recognizes it but the page can't be used to harvest addresses; full emails never reach the client. If the record has no email, the person types one; once its code is verified it is stored as **tentative** in `institutions_tentative_emails` (never written to `researchers.email`), and an admin can Confirm or Remove it from the People tab. A typed email that is another researcher's `researchers.email` is rejected. The six-digit code goes out through Mailgun, and the address it was sent to is kept on the code row (`institutions_admin_login_codes.email`). Verification creates a signed HttpOnly `SameSite=Lax` cookie. Codes are HMAC-hashed with `SESSION_SECRET`, expire after 10 minutes, allow at most five attempts, and are resend-throttled for 60 seconds. `getSignedInResearcher(request)` re-validates the cookie's email against the record's email or its tentative emails on every request and returns `emailConfirmed` and `isAdmin`.

**Admins.** Signing in no longer grants admin. `/researchers/admin/*` and the `/curriculum` preview require a row in `institutions_admins` **and** a confirmed (record) email, via `requireAdminSession`; anyone else signed in gets a 403. The flag is managed with the Admin checkbox in a person's expanded row on the People tab (you can't remove your own). `npm run db:migrate:researcher-login` creates `institutions_admins` (seeded once with the `@meaningalignment.org` accounts), `institutions_tentative_emails`, and the code-row `email` column; `npm run db:migrate:admin-auth` must have run first. Required production environment variables are `SESSION_SECRET` (at least 32 characters), `MAILGUN_API_KEY`, and `MAILGUN_DOMAIN`; `MAILGUN_FROM` is optional and `MAILGUN_REGION=eu` selects Mailgun's EU API. See `.env.example`. In `npm run dev` (Vite `DEV`), no email is sent: the code is printed to the dev-server terminal instead, so you can sign in as any roster member.

### X list sync

`/researchers/admin/x-list` (any admin) keeps the People tab and the X list in `X_LIST_ID` in step, both ways. The server holds OAuth 1.0a user tokens for the account that owns the list (`X_*` env vars, see `.env.example`), so every admin's change is made as that account; `app/lib/x.server.ts` signs the requests. The People tab's X list checkbox (`setOnXList` in `app/lib/x-list.server.ts`) writes to X immediately and saves only if X accepts it; without the env vars it just records `on_x_list`. **Check X list** reads the whole list, matches members to researchers by `x_user_id` then by handle (`researchers.handle` is always `@` plus an X username, or `''`), and shows a plan; **Apply** re-reads X and applies it. Conflicts use `x_list_seen`, what X said when we last looked or wrote: a side that differs from it is the side that changed, and when it is NULL (never synced) both sides are unioned. X members with no researcher become new `researchers` rows (`name`, `handle`, `virtues = '{}'`), or, when exactly one handle-less researcher has the same name, that person gets the handle. Handle renames on X are reported, not applied, because the handle is also the profile URL. Planning is pure and lives in `app/lib/x-list-plan.ts`. Run `npm run db:migrate:x-list` (adds `x_user_id`, `on_x_list`, `x_list_seen` and partial unique indexes on `lower(handle)` and `x_user_id`) before deploying, since the People loader reads `on_x_list`. The X API is pay-per-use: each check costs roughly $0.005 per list member, and Apply reads the list again.

### Signal group

The Signal group lives only in Signal Desktop on Joe's Mac, so nothing syncs automatically. `node scripts/signal-members.mjs` (read-only; needs `sqlcipher` from Homebrew and a Keychain prompt for "Signal Safe Storage") lists groups; with a group name it prints the members next to possible researcher matches, and with `--json` it prints each member's Signal service id (ACI) and names. Matches are confirmed by hand. `researchers.signal_name` (the member's Signal profile name, shown on `/researchers` cards and in print) and `researchers.signal_aci` (for exact matching next time; never a phone number) come from `npm run db:migrate:signal`; the Community page query reads `signal_name`, so run the migration before deploying. Signal membership itself is still the `signal` involvement.

### Appreciations & gems

`/appreciate` (unlinked, `noindex`) lets anyone send a researcher a note of appreciation with **gems** attached: named virtues whose names carry a leading "as" or "for" so they read on after "I appreciate them…" (e.g. "as Earnest", "for Taking It All On"; `slugify` ignores that word, so slugs stay `earnest`, `taking-it-all-on`). Each month the MAI team picks one appreciated researcher and sends flowers with the note and gems. A signed-in sender is identified by their session; a signed-out sender must pick their own name from the roster (a honeypot field drops bot posts). Each appreciation records `sender_verification`: `email` (signed in with the record's email), `tentative` (signed in with a tentative email), or `none` (self-identified). Only people shown on `/researchers` (which includes everyone on Signal) can be appreciated (`getAppreciableResearchers`, enforced in the action); the sender picker still covers the whole roster. Appreciations are **anonymous to the recipient** unless the sender ticks "Show {recipient} it's from you" (`signed`), which sits with the From field at the end of the form; the form says so and explains that the MAI team still likes to know who they come from. Visibility: gems are public (the "Recent appreciations" wall shows recipient, approved gems, and month, with no note or sender, and only once at least five appreciations exist; until then the loader sends none and the section says it will appear at five); the note is shown to its recipient (with the sender only if signed) and to the MAI team (always with sender and verification level); signed-in senders also see what they've sent. There is no visible gem dictionary: clicking an unattached gem in the send form opens a modal with its description and an "Attach to note" button (clicking an attached gem detaches it). Senders can **craft a new gem** in a modal ("+ Craft a new gem"); it is stored `pending`, attached to that note immediately, visible in the picker only to its creator, and joins the shared picker once approved.

`/researchers/admin/appreciations` is the MAI team view: a **Gems** panel that edits the shared picker (rename, rewrite the description, add a gem that is approved straight away, delete; a gem's slug follows its name, and deleting also removes it from the notes it was given with), pending gems (edit, approve, reject; rejecting deletes the gem and its attachments) and appreciations grouped by month, with a one-per-month **pick** (`picked_month`, unique) and a **Flowers sent** checkbox. Each row labels the sender "signed in", "signed in with unconfirmed email", or "self-identified, unverified", and whether it was signed. The MAI team is any admin whose confirmed email is `@meaningalignment.org` (`isMaiTeam` / `requireMaiTeam` in `app/lib/auth.server.ts`); the tab is hidden and the route 404s for other admins.

Tables (created by `npm run db:migrate:appreciations`; it creates tables only, and gems are managed from the admin): `institutions_gems` (`slug` unique, `name`, `description`, `status` approved|pending, `created_by`), `institutions_appreciations` (`sender_id`, `recipient_id`, `note`, `sender_verification`, `signed`, `created_at`, `picked_month`, `flowers_sent_at`), and `institutions_appreciation_gems` (join). Queries live in `app/lib/appreciations.server.ts`, with client-safe helpers (`slugify`, `monthKey`) in `app/lib/gems.ts`; gem chips in `app/components/Gem.tsx` (colour derived from the slug); the recipient field uses the controlled `ResearcherPicker` from `app/components/admin/AdminControls.tsx`, which `ResearcherCombobox` also wraps. The page sits on `FlowerBackdrop` (`app/components/FlowerBackdrop.tsx`, `.appr-*` in `wiki.css`): inline-SVG flowers swaying under an animated displacement filter, still under `prefers-reduced-motion`.

### Tracker page (requests)

`/tracker` (formerly `/requests`, which now 301-redirects) is the **Institution tracker**: requests for new institution designs, stored in the database and public. Each request's row carries `id="request-<id>"` (its first row, when grouped by column lists it twice); arriving with `#request-<id>` in the URL scrolls to that row and flashes it (a static tint instead under `prefers-reduced-motion`), clearing any search that hides it. Code: the route `app/routes/requests.tsx`, the `Tracker` component in `app/components/Tracker.tsx`, its loader and admin actions in `app/lib/tracker.server.ts` (`loadTracker`, `trackerAction`; the route's `action` calls `trackerAction`, and the page is sent `private, no-cache`), queries in `app/lib/requests.server.ts`, shared types and pure helpers in `app/lib/requests.ts`, styles `.req-*` in `wiki.css`; schema from `npm run db:migrate:requests` (idempotent).

**Data.** `institutions_requests`: `name`, `short_name` (3–5 plain words used in the AGI grid's cells, where full titles are too long; empty by default and for new requests, and the grid falls back to `name`), `description`, `rows` and `cols` (text arrays of grid row and column ids; a request can span several scales and columns, and the first of each is its home cell, mirrored into `row_id` / `col_id` and used for the cell link), `lenses` (text array of lens ids), `likely`, `plausibility` (1–5 or null; the retired score columns `soon`, `recognition` and `leverage` are no longer read and are dropped by `migrate-requests.mjs --drop-old-scores`, to run only after this branch merges, since main still reads `soon` and `recognition`), `site_hints`, `position`. The old `vision` and `read_more_url` columns are no longer read. **Lenses** (`institutions_request_lenses`: `id` slug, `label`, `url`; first called visions, the table was renamed) are tags like Telocracy and Distributional Safety, separate from the grid's `VISIONS` constant; a lens that matches a grid vision id keeps its colour and adds `?visions=` to the cell link. **Links** (`institutions_request_links`: `kind` case | project | design | test | use, `title`, `url`, `position`) and the sites drive the derived **stage** (`requestStage(links, sites)`), the furthest point either shows on Design wanted → In design → Designed → Tested → In use: a planned site leaves it at Design wanted (planned is a site status, not a stage); a project link or a designing site gives In design; a design link or a piloting site gives Designed (piloting is not tested); a test report gives Tested; a use link or an in-use site gives In use. Tested comes only from a test report. **Sites** (`institutions_request_sites`: `name`, `instead`, `pain`, `success`, `status` interested | planned | designing | piloting | inuse, first wanted | building | trialing and remapped by the migration) are real places that could adopt a request; the site hints help find them. **Relations** (`institutions_request_relations`: `from_id`, `to_id`, `kind` answers | builds_on, primary key on all three, no self-links, both ends cascade on delete) link requests to each other: "A answers B" means A is a proposed design for the need B states, "A builds_on B" that A relies on B. `getRequests` attaches them to each request as `relations` with four id lists, `answers` and `buildsOn` (outgoing) and `designs` and `usedBy` (the reverse ones); it returns none if the table doesn't exist yet, so the page works before the migration.

**Ranking.** Two 1–5 scores: **Neglectedness** (`neglect`: how unlikely it gets built anyway; stored reversed in the `likely` column as 6 − neglect, converted in `requests.server.ts`) and **Plausibility** (`plausibility`: how plausible the vision behind it is, e.g. Telocracy or safety, and how accessible the thing is to build or adopt; 5 = clearly both). Priority to work on = neglectedness × plausibility (`priority`; an unscored plausibility counts as 3, an unscored neglectedness leaves it unscored), labelled **Neglected × Plausible** (`PRIORITY_LABEL`, in the Sort menu and as the last Review scores column) and the default sort; it also orders requests in the grid's cells (`grid-requests.server.ts`, `tracker-cell.ts`). The `plausibility` column is added by `scripts/migrate-requests.mjs` (live since 2026-11-30); a database without it still loads (Postgres 42703 → plausibility null) and saving a plausibility there returns a clear error. Score saves write only the keys sent. Earlier scores, **Urgency** (`soon`), **Recognition** and **Leverage**, are retired: no longer read or written, and their columns are dropped by the opt-in `--drop-old-scores` step after the merge. The Sort menu also offers "Grouped by type" (by grid column; a request appears under each of its columns, with "Also in" tags for the others) and flat lists by neglectedness or plausibility (an old `?sort=urgency` link falls back to the default). Admins get a **Review scores** button beside Sort: a modal table of every request matching the current filters (name, stage, the two scores as five clickable dots, Neglected × Plausible) that saves each click straight away (`update-request-many` with `{scores}`); clicking the current dot clears it, every column heading sorts the table (again to reverse; unscored rows stay last), and the order holds until you sort again or reopen, so rows don't jump while you score. In flat lists the column tags sit in the title line with the scale and lens tags; unscored requests sort last.

**Toolbar and stages.** The toolbar is the search bar and the Sort menu; admins get a small centered **+ New request** button under the list. Under it one summary line gives the request count, the stages that have requests as dot-and-name filters with counts (`StageMark`; clicking one toggles that stage pill), and a **Show pipeline** toggle. Each stage has one colour (`--stage`, set by `.req-strip-*`), used by the pipeline and by the stage mark, a single dot of that colour beside the stage name (`.req-stage-dot`); otherwise the tracker uses no colour: lens tags are filled grey pills (columns and scales are outlined), links are ink or muted. The summary line lists every stage, with empty ones faint. **Pipeline Sankey.** Hidden until **Show pipeline** is clicked; then `app/components/RequestSankey.tsx` draws, in a bordered panel, an inline-SVG pipeline of the requests matching every filter except stage pills: all requests on the left flow right along an unlabelled trunk (requests at that stage or further), and at each step the ones that stopped at the previous stage peel off into a node in that stage's colour. Small counts get a minimum height so they stay visible. Clicking a node sets the stage pills to the stages it stands for (a trunk node selects that stage and every later one). **Request modal.** A request opens exactly one thing: a modal (`RequestModal`, native popover `req-detail-<uid>`) opened from its title, its links summary or its sites count. It shows the title, the short name just under it (admins only, who edit it in place there as "Short name (for the grid)", via `update-request` → `updateRequestField`; visitors never see it there; list rows never show it), the stage, the description, the links to other requests under it (non-empty groups **A design for**, **Proposed designs**, **Builds on**, **Used by**, each entry the other request's full name; each a link to that request's page, `/tracker/<id>`; admins get **+ Link request**, a kind select (A design for / Builds on) and a searchable request picker, via `add-relation`, and an × on each link, via `remove-relation`; visitors see them read-only), the links as rows in the same label-and-items layout as the links between requests, each kind ("Why it's needed", "Design", …) named once on the left, and a **Sites** section (hidden from visitors when the request has no sites) with each site as a card (`SiteCard`: name, status, and the three details; admins edit them in place there, where editable text looks plain until hovered, and get the site picker and the site hints). Admins see the same read-only view as visitors until they click the small **Edit** button beside the stage; only then do the short name, the request picker and ×'s, the site editing, the site picker and an empty Pilot sites section appear, and the button reads **Done** to go back. Edit mode also adds a **Details** block under the description (`RequestDetailsEditor`) with every field the tracker row editor has: Columns and Scales (at least one each), Lenses (with "New lens…"), the two scores, Links, and **Delete request** (an inline "Delete this request…? Delete / Cancel" confirm; on `/tracker/<id>` the action then redirects to `/tracker` (`then=tracker`), in the modal the modal closes). Columns, scales, lenses and scores each save as soon as they change (`update-request-many` with just that field); links stay a draft until **Save links** (with Revert), since a half-typed link would fail validation. In edit mode the editor replaces the read-only Links section. Edit mode belongs to that view: closing the modal (which remounts its body) or reloading the page ends it. **Display.** Each row has two columns. The main one has the name, then a line of clickable tags for its columns, scales and lenses (a lens with a URL also gets a small ↗; in the grouped-by-column view the other columns follow as "Also in"), the description, and the description, ending in small **source logos** for where the links point (`linkSources` in `app/lib/requests.ts` maps link hosts to a label, a file in `public/logos/` `mono` for black marks that are inverted to white in dark mode, and `plate` for round black marks (Pax Machina) shown on a white disc in dark mode: Pax Machina, arXiv, Meaning Alignment Institute; add an entry and a file for a new source; the logos open the request modal). A request that other requests answer shows a muted "N designs" tag after its name. Rows don't show the scores (they drive the sort and live in Review scores) or a links summary (the modal lists the links); a muted line names only a standout score: "Neglected" (neglectedness 5) (`Standouts`). The right column is a labelled pair: **Stage** (clicking it filters to that stage) and **Sites** (the first site's name and "+N more", or "None yet"; opens the modal). The **site hints** (`site_hints`, one kind of organization, industry or field per line, kept short so they read like a prospect list) stay hidden behind a discreet "Looking for more sites?" link in the modal and show as compact chips (admins get an "Edit this list" link under them). The Sort menu also has "Grouped by stage" (most advanced stage first, by importance within each). Clicking any scale, lens or column tag (or a column heading) adds a search pill. The search bar takes pills: typing suggests columns, scales, lenses, stages, site statuses and site names (or "contains" free text); pills of different kinds AND, of the same kind OR, and text pills plus typed words must each appear. The search and sort are mirrored into the URL (`history.replaceState`, no loader rerun), so a filtered view can be linked: each pill kind is a repeatable param (`column`, `scale`, `lens`, `stage`, `status`, `site`, `text`, all by id, sites by lowercased name), typed words are `q`, and `sort` is left out when it is the default; e.g. `/tracker?stage=wanted&lens=fidelity&q=agents&sort=plausibility`. Unknown values are dropped on load.

**Editing (admins only, `requireAdminSession` on the action).** Each row has a hover **Edit** link. Row edits are a local draft: name and description are click-to-edit text (`InlineText`), columns and scales are tag lists with × and "+ add" selects (at least one each), lenses likewise plus "New lens…" (a lens is created immediately because lenses are shared, but added to the row only on Save; clicking a lens chip opens a popover to rename, relink or delete it everywhere), links are an editable list, and the three scores are small 1–5 selects. **Cancel** discards; **Save** appears once something changed and writes all changed fields in one transaction (`update-request-many` → `updateRequestFields`, which validates first). A ⋯ menu holds Delete. Sites are edited directly in the request modal (autosave), which also has a picker that suggests site names used on other requests (copying the name; details stay per request). **+ New request** under the list opens the new row in edit mode.

**Wording and cells.** In the interface a `case` link is labelled **Why it's needed** (the why, where a design is the how; the stored kind is still `case`) and sites are **Pilot sites**. Rows don't show column and scale tags, and neither rows nor the modal list the request's grid cells (the AGI grid shows where each request sits). Lens tags still sit under the name; column and scale filters are reached through the search bar. Modal section labels use the site's small uppercase label style, with 15px body text and 13px secondary text.

**On cell pages.** Every AGI cell page lists the requests that sit in that cell (any of the request's rows × any of its columns) under "Institutions wanted here", above the fellowship line: name, stage, site count and description, each linking to the request's page, `/tracker/<id>`. Cell pages stay static and cached, so `app/components/CellRequests.tsx` fetches the list after load from the JSON resource route `/tracker/cell/:row/:col` (`app/routes/tracker-cell.ts`) and renders nothing when the cell has no requests. `StageMark` lives in `app/components/StageMark.tsx`.

**Request pages.** `/tracker/<id>` (`app/routes/request.tsx`; 404 for an unknown id) shows one request as a page: exactly what its modal shows, through the same component (`RequestBody` in `Tracker.tsx`, wrapped by the exported `RequestDetail`), so admins edit the short name, links between requests and sites there too; the route's `action` calls `trackerAction`, like `/tracker`'s. Above the title, "← Grid" links to `/` and "Show in tracker" to `/tracker#request-<id>`. The loader sends the request, every other request only as `{id, name, shortName}` (for the links between requests and the admin's request picker), and, for admins, every site name in use (for the site picker). `<title>` is the request's name and the meta description the first sentence of its description. Sent `private, no-cache`.

**History.** Seeded once from `scripts/requests-seed.yaml` (65 requests drafted from the grid's design challenges and Joe's Telocracy essay), cut to the substantial ones, then extended with requests from Franklin et al.'s *Distributional AGI Safety* and *Virtual Agent Economies*. The scores were first drafted by Claude for Joe to revise.

**On the AGI grid (exploratory, branch `explore/grid-from-tracker`).** The AGI grid's cells come from the tracker (`getGridRequests` in `app/lib/grid-requests.server.ts`): a request sits in every cell of its rows × cols and has one **home** cell, chosen to spread requests out. Each cell names exactly one request's short name as an example, its **featured** request, with a muted "+N others" under it for the rest (home and also-belonging); a cell with no home request borrows its highest-priority request as its example, so that name also shows in the request's home cell. The featured one is an admin's pick from `institutions_grid_featured` (`cell_key` → `request_id`, created by `npm run db:migrate:requests`; ignored when that request has left the cell, and no picks at all before the migration runs), else the cell's highest-priority home request, else the borrowed one. The whole cell is one button (`CellRequestPicker` in `app/components/Grid.tsx`). Every cell, even one with a single request, opens a small menu (a native popover anchored to the cell): one flat list (featured, then home requests, then the rest) under a muted line naming the cell ("Proposed institutions for rights at national level:"). Picking a request opens it in the grid's single popup (`CellModal`, styled as the tracker's request modal), read-only (`RequestPanel` in `Tracker.tsx`, the request page's `RequestBody`; its data comes from a fetcher load of `/tracker/<id>`), with a "Show in tracker" link at the bottom right. A link to another request inside the popup ("A design for", "Builds on", …) opens that request in the same popup (`onOpen` on `RequestPanel`); cmd-click still goes to its page. The menu rows are real links to `/tracker/<id>`, so cmd-click opens the request's page. Admins also see a checkbox at the left of each row (checked on the featured one; checking another makes it featured via the `set-featured` intent, posted to `/tracker`). Under the Existing/AGI switch, `TrackerProgress` links to `/tracker`: the tracker's stage marks (dot, name, count) for every stage, empty ones faint, and "Show tracker"; where the header is narrower than 1000px (a container query on `.grid-page-header`) only "Show tracker" shows (the counts are `progress` from the home loader). The home page reads the tracker live for this and shows admins those checkboxes, so it is sent `private, no-cache`, not CDN-cached; it has no action of its own.

**Print.** A named `@page requests` (so the Community footer doesn't apply), light palette on white, controls, the summary line, popovers and site counts hidden (the stage stays), links print their URLs.

## Cell schema

Every file in `data/cells/` follows this structure. The app doesn't enforce it, but `extractProblemSets` (in `app/lib/markdown.ts`) keys off `## Design Challenges` and the per-problem `###` heading, so deviating from those names breaks the design-challenges aggregator. The grid and Kanban use frontmatter `status` to choose a marker variant and workflow column.

```markdown
---
hide_agi: true                         # optional; hide this cell from the AGI grid (renders empty). Use when no AGI story yet.
hide_human: true                       # optional; symmetric flag for the Human grid.
status: body_ok                        # not_started | summary_draft | summary_needs_work | summary_ok | body_draft | body_needs_work | body_ok | expert_selected | expert_reviewed. Drives grid marker and Kanban column.
owner: oliver                          # oliver | joe | ryan | none. Drives Kanban filter.
expert: Dr. Jane Doe                   # optional free text; the named expert reviewer. Required (and prompted in the Kanban) once status reaches an expert_* stage.
related: [group-norms]                 # optional; reserved for future cross-linking.
visions:                               # optional; opt this cell into one or more visions overlaid on the AGI grid.
  fidelity: "Lay review panels…"       #   <vision-id>: "<grid chip label>". Vision ids come from the VISIONS const in app/lib/constants.ts.
---

# {Cell title — the gap statement. Shown as the AGI-tab detail-view title.}

## At a glance

### Coordination challenge

{One-line statement of the coordination challenge for this row × col. Rendered as the "Coordination challenge" row in the summary box at the top of the detail page on both AGI and Human tabs.}

### Examples

- {3–5 short example-institution names for this row × col.}
- ...

### How AGI breaks them

- {3–5 very short bullets on how AGI breaks the human institutions in Examples.}
- ...

## Theory of change

{Optional, investor-facing, AGI tab only. Standalone intro paragraph that reads on its own without the body: the problem in one line, then that early prototypes exist (name them, with [links](url)), then a lead-in to the path. Markdown links work here.}

1. {Ladder step — research trial / bounded pilot with a named adopter-kind / scale. Plain, hedged, no em dashes.}
2. ...

**Scores**

- Urgency: 3/5 — {one short sentence}
- Tractability: 3/5 — {one short sentence}
- Neglectedness: 2/5 — {one short sentence}
- Maturity: 3/5 — {one short sentence}

## How humans solve this today

{1–3 paragraphs naming the actual existing institution(s) — not generic theory.
End with a vivid micro-scenario, introduced by "A vivid case:".}

## Where AGI breaks it

{Paragraph versions of the bullets under `### How AGI breaks them`, in the same order. Start each paragraph with the matching bullet text in bold, then derive why the human mechanism no longer transmits, binds, represents, restrains, revises, allocates, or resolves in the same way. Name relevant structural agent properties inside the derivation. Avoid anthropomorphism. No scenario lives here.}

## Design Challenges

### {Problem title — names the institutional gap, not the topic} {vision: id}

(The trailing `{vision: id}` is optional — include it only to attach the design challenge to a vision overlay; omit it for required briefs.)

**Scenario.** {A high-stakes example of the target coordination mechanism or institution working, failing, or needing to be rebuilt. Fold necessary context and stakes into this paragraph. Use plain language even when the scenario is domain-grounded.}

**Challenge:** {Design a procedure by which... One or two sentences naming the design task and what the team should produce in roughly one hour. Keep this tight; the rubric goes in Evaluation below.}

**Evaluation.** {Optional. One or two sentences describing what separates strong proposals from weak ones — the rubric, not the forks. Skip when the Challenge already makes the standard obvious.}

**Design choices the team must take a position on.**
1. **{Fork name}.** {Question phrased as a fork, not a topic.}
2. **{Fork}.** ...
3. **{Fork}.** ...
4. **{(optional) Fork}.** ...
5. **{(optional) Fork}.** ...

```

## Human institutions timeline schema

`data/human-institutions.json` is independent of cell frontmatter. Its `timeline` array defines ordered slider stops; every institution record refers to one stop by `era` while `since` carries the more specific visible date. `id` is stable within its cell. Each cell also carries a short `label` — the Human grid opens in a **simple view** that shows only that label per cell; a "See institutions throughout history" toggle (state in `app/components/Grid.tsx`) reveals **history mode**: the timeline slider plus the full dated records.

```json
{
  "timeline": [
    {
      "id": "postwar",
      "date": "c. 1975",
      "label": "Postwar order",
      "description": "Global institutions, social safety nets, civil and human rights, and modern regulation"
    }
  ],
  "cells": {
    "national-rights": {
      "title": "National rights and courts",
      "label": "Constitutions, courts & judiciary",
      "institutions": [
        {
          "id": "civil-human-rights",
          "name": "Civil-rights and human-rights enforcement",
          "since": "1948–1960s",
          "era": "postwar"
        }
      ]
    }
  }
}
```

The loader rejects unknown era ids, missing fields (including a missing cell `label`), and duplicate institution ids. The dataset should contain all 35 row × column keys even if an early timeline stop leaves some cells empty.

Multiple `###` design challenges under one cell are supported; each becomes its own entry on the design-challenges aggregate page.

**Per-cell "Theory of change" (investor framing).** An optional `## Theory of change` markdown section renders as a standalone collapsible box under the At-a-glance summary box (AGI tab only; suppressed on the Human tab). It's for funders, not researchers, so it's collapsed by default. The section has three parts: an **intro paragraph** (the speculative-path prose, with markdown links), a **numbered ladder** (a markdown ordered list), and a **`**Scores**` block** — four `- Label: N/5 — note` bullets (Urgency, Tractability, Neglectedness, Maturity). Scores render as `●●●○○` dot rows with the note shown to the right and the dimension meaning on hover; Maturity = how far along the work is (5 = working prototypes/pilots). The section is parsed out of the body by `extractTheoryOfChange` in `app/lib/markdown.ts` (mirroring `extractAtGlance`), so it doesn't render twice; `renderTheoryOfChange` / `impactFields` / `scoreDots` draw the box, composed for the route in `app/lib/detail.server.ts`. The quality bar is in [STANDARDS.md](STANDARDS.md) §4 (worked exemplars: `national-preferences`, `global-incentives`).

**"What is this?" link.** Every grid page (AGI + Human) has a `What is this?` link in the `.controls` row (`app/components/Controls.tsx`) to the standalone `/theory-of-change` route, which explains what the project is, why it's needed, and the staged theory of change (research/design → pairing the right people → prototypes/pilots → uptake → diffusion). Its content comes from `data/theory-of-change.md`.

**Vision-tagged design challenges.** Append `{vision: <id>}` to a design challenge's `###` heading (e.g. `### Lay review panels on the jury-duty model {vision: fidelity}`) to attach it to a vision. Tagged design challenges are hidden by default and revealed only when that vision is toggled on — on the cell detail page and in the design-challenges aggregate (where they're grouped under the vision's label). Untagged design challenges are the cell's required briefs and always show. The tag is parsed in `app/lib/markdown.ts` (`parseVisionTag` / `extractProblemSets` / `wrapProblemSets`) — the single source of truth.

On a cell detail page the vision toggle bar sits at the top of the `## Design Challenges` section (the only content a vision changes on that page), and lists only the visions this cell's design challenges actually use — a cell with no vision-tagged briefs shows no bar. `renderVisionToggleBar(onlyIds)` / `visionTagsInBody` in `app/lib/markdown.ts` compute and place it; the toggle client wiring lives in `app/root.tsx` + `app/lib/visions.ts`, threaded through the shared `?visions=` URL param + localStorage state, so flipping it here also updates the grid selector and the design-challenges aggregate.

### Why these particular sections

- **At a glance** is the cell's elevator pitch — three H3 subsections (`Coordination challenge`, `Examples`, `How AGI breaks them`). Pulled out of the body at render time and shown as the styled summary box at the top of the detail page; the section itself is stripped from the inline body so it doesn't render twice. Keeps everything in markdown so inline `{>> ... <<}` editorial notes work here too.
- **Human-grid history** lives only in `data/human-institutions.json`. Add a new record rather than rewriting an accumulated label when a later institution enters a cell. Choose the timeline `era` that controls when it appears and supply a more specific `since` date for display.
- **How humans solve this today** anchors readers in something familiar before the AGI-specific design problem hits. Always concrete (named institutions, named mechanisms), never generic ("humans cooperate by…").
- **Where AGI breaks it** is the load-bearing section: it states the specific ways the existing mechanism fails when one party is autonomous. It should be paragraph versions of the At a Glance `How AGI breaks them` bullets, in the same order, with no intro paragraph and no scenario prose. Resist anthropomorphism — agents are different institutional actors, not defective humans; don't write that they "fail to feel," "lack shame," or "miss the felt sense of." When a mechanism could apply to agents but with different objects (e.g. contractualist reasoning over agent counterparties whose training/principals/constraints are what's being modeled, not their reactions), name that explicitly rather than declaring the mechanism broken.
- **Design Challenges** turn selected mechanisms into design work. Each design challenge contains its own `**Scenario.**`, `**Challenge:**`, optional `**Evaluation.**`, and `**Design choices the team must take a position on.**` Scenarios are high-stakes test objects, not a detached section. Challenge is the design task in one or two sentences; Evaluation (when present) names what separates strong from weak proposals. Strong design challenges can target formation, transmission, application, enforcement, appeal, revision, ratification, accountability, allocation, or evidence.
- **Design choices** force the team to take positions on 3–5 specific forks any answer must address. If you can't list them, the brief is still a topic, not a problem.

### Voice

Rigorous, not bombastic. Don't claim "load-bearing" without showing why. Don't reach for rhetorical flourish ("the trader's chill," "the silhouette of disaster," "felt cost"). Don't anthropomorphize agents — when you find yourself writing about what an agent "feels," "lacks the sense of," or is "embarrassed by," stop and instead name the structural property of the human institution that doesn't apply to agents. The reader is a serious institutional designer; the prose should read as sober analysis, not as advocacy.

### Status field

`status:` tracks where each cell sits in the writing pipeline. Nine values, in order:

- `not_started` — placeholder; no frontmatter content yet. Faint gray corner marker.
- `summary_draft` — the `## At a glance` section (Coordination challenge / Examples / How AGI breaks them) is drafted, ready for review.
- `summary_needs_work` — reviewer has flagged the summary; specifics live in inline editorial notes (`{>> ... <<}`) in the body. Orange marker.
- `summary_ok` — summary box reviewed and OK.
- `body_draft` — body sections (`## How humans solve this today`, `## Where AGI breaks it`, `## Design Challenges`) are drafted, ready for review.
- `body_needs_work` — reviewer has flagged the body; specifics live in inline editorial notes (`{>> ... <<}`). Red marker.
- `body_ok` — body reviewed and stable. Solid green marker.
- `expert_selected` — body is done and an expert reviewer has been named (`expert:` frontmatter). Blue marker. The Kanban requires an expert name to enter this stage.
- `expert_reviewed` — the named expert has reviewed the cell. Dark-green marker.

`body_ok` and the two `expert_*` stages all count as "published" — the deployed site shows their bodies and the AGI grid marks them done.

The corresponding CSS classes use hyphens (`status-not-started`, `status-summary-draft`, `status-summary-needs-work`, `status-expert-selected`, `status-expert-reviewed`, etc.).

### Inline editorial notes

Reviewers leave feedback inline using `{>> note text <<}` markers anywhere in the body. The app transforms them into `<span class="editorial">…</span>` (`processEditorial` in `app/lib/markdown.ts`). They are hidden on the deployed site by default and revealed on `localhost` / `127.0.0.1` or when `?editorial` is in the URL (an inline early script in `app/root.tsx` sets the `show-editorial` flag). The Kanban counts the markers per cell and shows a `✎ N` badge on the card when a cell has any. Multi-line notes are supported (the regex is `\{>>[\s\S]*?<<\}`). To address a note, edit the prose and delete the marker.

### Owner field

`owner:` is one of `oliver`, `joe`, `ryan`, or `none` (unassigned). Used by the Kanban page filter and the per-card "Assign to" popup. New cells start as `none`.

### Expert field

`expert:` is free text naming the expert reviewer. It is optional in general, but **required once `status` reaches `expert_selected` or `expert_reviewed`** — the Kanban prompts for it when you drag a card into an expert column, and the PATCH endpoint rejects an expert stage with no expert. It renders as a `👤` pill on the card (click to edit) and is cleared from frontmatter when set empty.

## Skills

Repo-local skills live in `skills/`. The current project skill is `skills/institution-cell-dialogue`, a conversational workflow for revising one institution cell and codifying reusable lessons. To make slash or dollar skill invocation discover it in Codex, install or symlink it into `$CODEX_HOME/skills/institution-cell-dialogue` (usually `/Users/joe/.codex/skills/institution-cell-dialogue`) and start a new Codex thread so the skill registry refreshes.

## Repo layout

- `app/` — the React Router v8 app
  - `app/root.tsx`, `app/routes.ts`, `app/routes/*` — document shell + route modules (loaders / actions / components)
  - `app/lib/*` — shared logic: `constants.ts`, `markdown.ts` (pure parse/extraction + HTML builders), `render.server.ts` (marked), `content.server.ts` (bundled-content access), `detail.server.ts`, `resources.ts` (reading-list parser, run at build time) + `resources.server.ts`, `research-fields.ts`, `curriculum.server.ts` + `curriculum-init.ts`, `visions.ts`, and the DB layer `db.server.ts` / `researchers.server.ts` / `admin.server.ts`, plus the X list sync in `x.server.ts` / `x-list.server.ts` / `x-list-plan.ts`
  - `app/components/*` — `Grid`, `CellDetail`, `Controls`, `ResearcherCard`
  - `app/styles/` — `legacy.css` (the ported stylesheet, a shrinking bridge) + `overrides.css`; `app/app.css` wires Tailwind + the cascade layers (legacy sits below Tailwind's utilities)
- `data/` — content (cells, methods, resources, `curriculum.md`, `theory-of-change.md`, `curriculum-map.yaml`, `human-institutions.json`), bundled into the build
- `public/` — static assets (favicons, `robots.txt`, `sitemap.xml`, `llms.txt`)
- `scripts/kanban.js` + `scripts/kanban.css` — local editorial Kanban (not deployed)
- `vite.config.ts`, `react-router.config.ts`, `tsconfig.json`, `vercel.json` — build / deploy config
- `skills/` — repo-local Codex skills for this project
- `AGENTS.md` / `CLAUDE.md` — kept in sync for tools that look at either file
