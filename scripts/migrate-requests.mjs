// Creates the tables behind /requests (requests for new institution designs)
// and, if the requests table is empty, seeds it from scripts/requests-seed.yaml.
// Idempotent: safe to run again.
import "dotenv/config";
import fs from "node:fs";
import yaml from "js-yaml";
import { neon } from "@neondatabase/serverless";

const connectionString = process.env.POSTGRES_URL;
if (!connectionString) throw new Error("POSTGRES_URL is missing.");
const sql = neon(connectionString);

await sql`
  CREATE TABLE IF NOT EXISTS institutions_requests (
    id serial PRIMARY KEY,
    name text NOT NULL,
    vision text,
    row_id text NOT NULL,
    col_id text NOT NULL,
    site_hints text NOT NULL DEFAULT '',
    position integer NOT NULL DEFAULT 0,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )
`;
await sql`
  CREATE TABLE IF NOT EXISTS institutions_request_sites (
    id serial PRIMARY KEY,
    request_id integer NOT NULL REFERENCES institutions_requests(id) ON DELETE CASCADE,
    name text NOT NULL DEFAULT '',
    instead text NOT NULL DEFAULT '',
    pain text NOT NULL DEFAULT '',
    success text NOT NULL DEFAULT '',
    status text NOT NULL DEFAULT 'interested',
    position integer NOT NULL DEFAULT 0,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )
`;
await sql`
  CREATE INDEX IF NOT EXISTS institutions_request_sites_request_idx
  ON institutions_request_sites (request_id)
`;

// A short description of what needs to be built, and an optional link to read more.
await sql`ALTER TABLE institutions_requests ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT ''`;
await sql`ALTER TABLE institutions_requests ADD COLUMN IF NOT EXISTS read_more_url text NOT NULL DEFAULT ''`;


// Links per request: a "case" for wanting the institution, a "project" designing
// it now, a "design", or a "test" report. The request's stage (design wanted /
// in design / designed / tested)
// follows from them. read_more_url is superseded: existing links become case
// links once, then the column is no longer read.
// The table was first created as institutions_request_papers; rename it once.
await sql`
  DO $$ BEGIN
    IF to_regclass('institutions_request_papers') IS NOT NULL
       AND to_regclass('institutions_request_links') IS NULL THEN
      ALTER TABLE institutions_request_papers RENAME TO institutions_request_links;
      ALTER INDEX IF EXISTS institutions_request_papers_request_idx RENAME TO institutions_request_links_request_idx;
    END IF;
  END $$
`;
await sql`
  CREATE TABLE IF NOT EXISTS institutions_request_links (
    id serial PRIMARY KEY,
    request_id integer NOT NULL REFERENCES institutions_requests(id) ON DELETE CASCADE,
    kind text NOT NULL,
    title text NOT NULL,
    url text NOT NULL,
    position integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
  )
`;
await sql`
  CREATE INDEX IF NOT EXISTS institutions_request_links_request_idx
  ON institutions_request_links (request_id)
`;
const [{ links }] = await sql`SELECT count(*)::int AS links FROM institutions_request_links`;
if (links === 0) {
  const titleFor = (url) => {
    if (url.includes("paxmachina.ai/telocracy/appendices")) return "Telocracy (appendices)";
    if (url.includes("paxmachina.ai/telocracy")) return "Telocracy";
    if (url.includes("2512.16856")) return "Distributional AGI Safety";
    if (url.includes("2509.10147")) return "Virtual Agent Economies";
    if (url.includes("model-integrity")) return "Model Integrity";
    if (url.includes("market-intermediaries")) return "Market Intermediaries";
    return url;
  };
  const rows = await sql`SELECT id, read_more_url FROM institutions_requests WHERE read_more_url <> ''`;
  for (const r of rows) {
    await sql`
      INSERT INTO institutions_request_links (request_id, kind, title, url, position)
      VALUES (${r.id}, 'case', ${titleFor(r.read_more_url)}, ${r.read_more_url}, 0)
    `;
  }
  console.log(`Moved ${rows.length} read-more links into case links.`);
}

// Several rows (scales), columns and lenses per request, and three 1–5 ranking
// scores. row_id / col_id / vision stay as the first row, first column and (no
// longer read) old single vision; the arrays are backfilled from them once.
await sql`ALTER TABLE institutions_requests ADD COLUMN IF NOT EXISTS rows text[] NOT NULL DEFAULT '{}'`;
await sql`ALTER TABLE institutions_requests ADD COLUMN IF NOT EXISTS cols text[] NOT NULL DEFAULT '{}'`;
await sql`ALTER TABLE institutions_requests ADD COLUMN IF NOT EXISTS lenses text[] NOT NULL DEFAULT '{}'`;
// The third score was first "impact"; it became "leverage" (how much shaping
// it now changes the outcome, incl. lock-in). Rename once, before adding.
await sql`
  DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'institutions_requests' AND column_name = 'impact')
       AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'institutions_requests' AND column_name = 'leverage') THEN
      ALTER TABLE institutions_requests RENAME COLUMN impact TO leverage;
    END IF;
  END $$
`;
// The ranking scores: likely (neglectedness, stored reversed) and
// plausibility. Older scores soon (urgency), recognition and leverage are no
// longer read; see --drop-old-scores at the end.
for (const col of ["likely", "plausibility"]) {
  await sql.query(
    `ALTER TABLE institutions_requests ADD COLUMN IF NOT EXISTS ${col} smallint CHECK (${col} BETWEEN 1 AND 5)`
  );
}
await sql`UPDATE institutions_requests SET rows = ARRAY[row_id] WHERE rows = '{}'`;
await sql`UPDATE institutions_requests SET cols = ARRAY[col_id] WHERE cols = '{}'`;
await sql`
  UPDATE institutions_requests SET lenses = ARRAY[vision]
  WHERE lenses = '{}' AND vision IS NOT NULL AND vision <> ''
`;
await sql`UPDATE institutions_requests SET vision = NULL WHERE vision IS NOT NULL`;

// Lens tags for requests (first called visions), each with a link to where the
// lens is written up. Separate from the grid's VISIONS constant so admins can
// add them on /requests. Rename the old table once.
await sql`
  DO $$ BEGIN
    IF to_regclass('institutions_request_visions') IS NOT NULL
       AND to_regclass('institutions_request_lenses') IS NULL THEN
      ALTER TABLE institutions_request_visions RENAME TO institutions_request_lenses;
    END IF;
  END $$
`;
await sql`
  CREATE TABLE IF NOT EXISTS institutions_request_lenses (
    id text PRIMARY KEY,
    label text NOT NULL,
    url text NOT NULL DEFAULT '',
    position integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
  )
`;
await sql`
  INSERT INTO institutions_request_lenses (id, label, url, position)
  VALUES ('fidelity', 'Telocracy', 'https://paxmachina.ai/telocracy', 0)
  ON CONFLICT (id) DO NOTHING
`;

// Link kinds grew "use" (where it's in real use). Replace the kind check,
// whose name dates from when the table was institutions_request_papers.
await sql`ALTER TABLE institutions_request_links DROP CONSTRAINT IF EXISTS institutions_request_papers_kind_check`;
await sql`ALTER TABLE institutions_request_links DROP CONSTRAINT IF EXISTS institutions_request_links_kind_check`;
await sql`
  ALTER TABLE institutions_request_links ADD CONSTRAINT institutions_request_links_kind_check
  CHECK (kind IN ('case', 'project', 'design', 'test', 'use'))
`;

// Site statuses now mirror the stages: interested | planned | designing |
// piloting | inuse (first wanted | building | trialing). Replace the check and
// map old values.
await sql`ALTER TABLE institutions_request_sites DROP CONSTRAINT IF EXISTS institutions_request_sites_status_check`;
await sql`UPDATE institutions_request_sites SET status = 'interested' WHERE status = 'wanted'`;
await sql`UPDATE institutions_request_sites SET status = 'designing' WHERE status = 'building'`;
await sql`UPDATE institutions_request_sites SET status = 'piloting' WHERE status = 'trialing'`;
await sql`ALTER TABLE institutions_request_sites ALTER COLUMN status SET DEFAULT 'interested'`;
await sql`
  ALTER TABLE institutions_request_sites ADD CONSTRAINT institutions_request_sites_status_check
  CHECK (status IN ('interested', 'planned', 'designing', 'piloting', 'inuse'))
`;

// A short name (3–5 plain words) for each request, shown in the grid's cells
// where the full title is too long. Empty until an admin sets one.
await sql`ALTER TABLE institutions_requests ADD COLUMN IF NOT EXISTS short_name text NOT NULL DEFAULT ''`;

// Links between requests. "from answers to": from is a proposed design for
// the need that to states. "from builds_on to": from relies on to.
await sql`
  CREATE TABLE IF NOT EXISTS institutions_request_relations (
    from_id integer NOT NULL REFERENCES institutions_requests(id) ON DELETE CASCADE,
    to_id integer NOT NULL REFERENCES institutions_requests(id) ON DELETE CASCADE,
    kind text NOT NULL CHECK (kind IN ('answers', 'builds_on')),
    created_at timestamptz DEFAULT now(),
    PRIMARY KEY (from_id, to_id, kind),
    CHECK (from_id <> to_id)
  )
`;

// The AGI grid spells out one request per cell; an admin can pick which.
// Cells without a row here show their first request.
await sql`
  CREATE TABLE IF NOT EXISTS institutions_grid_featured (
    cell_key text PRIMARY KEY,
    request_id integer NOT NULL REFERENCES institutions_requests(id) ON DELETE CASCADE,
    updated_at timestamptz DEFAULT now()
  )
`;

const [{ count }] = await sql`SELECT count(*)::int AS count FROM institutions_requests`;
if (count === 0) {
  const seed = yaml.load(fs.readFileSync(new URL("./requests-seed.yaml", import.meta.url), "utf8"));
  const requests = seed?.requests ?? [];
  for (const [i, r] of requests.entries()) {
    await sql`
      INSERT INTO institutions_requests (name, vision, row_id, col_id, site_hints, position)
      VALUES (${r.name}, ${r.vision ?? null}, ${r.row}, ${r.column}, ${r.site_hints ?? ""}, ${i})
    `;
  }
  console.log(`Seeded ${requests.length} requests.`);
} else {
  console.log(`institutions_requests already has ${count} rows; not seeding.`);
}

// ── After the merge only ────────────────────────────────────────────
// Drop the retired score columns: soon (urgency), recognition, leverage.
// Opt-in (`node scripts/migrate-requests.mjs --drop-old-scores`) and only
// once every deployed version stops reading them: before the grid branch
// merges, main still SELECTs soon and recognition, so dropping them would
// break the live tracker. Irreversible: the values are gone.
if (process.argv.includes("--drop-old-scores")) {
  for (const col of ["soon", "recognition", "leverage"]) {
    await sql.query(`ALTER TABLE institutions_requests DROP COLUMN IF EXISTS ${col}`);
  }
  console.log("Dropped the old score columns (soon, recognition, leverage).");
}
console.log("Requests tables are ready.");
