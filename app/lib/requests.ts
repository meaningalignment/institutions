// Shared (isomorphic) types for /requests. Queries live in requests.server.ts.

// A site's own progress: it wants the institution, has planned to build it, is designing its version,
// is piloting one, or has it in real use. (First "wanted | building | trialing".)
export const REQUEST_STATUSES = ["interested", "planned", "designing", "piloting", "inuse"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export const STATUS_LABEL: Record<RequestStatus, string> = {
  interested: "interested",
  planned: "planned",
  designing: "designing",
  piloting: "piloting",
  inuse: "in use",
};

export interface RequestSite {
  id: number;
  name: string;
  instead: string;
  pain: string;
  success: string;
  status: RequestStatus;
}

// A request can sit at several grid rows (scales) and columns, and be seen
// through several lenses. The first row and column are its home cell, used
// for the cell link.
export interface InstitutionRequest {
  id: number;
  name: string;
  // 3–5 plain words for the grid's cells; empty until an admin sets one.
  shortName: string;
  rows: string[];
  cols: string[];
  lenses: string[];
  description: string;
  siteHints: string;
  scores: RequestScores;
  links: RequestLink[];
  sites: RequestSite[];
  // Links to other requests, as their ids (institutions_request_relations).
  relations: RequestRelations;
}

// "A answers B": A is a proposed design for the need B states.
// "A builds_on B": A relies on B.
export const RELATION_KINDS = ["answers", "builds_on"] as const;
export type RelationKind = (typeof RELATION_KINDS)[number];
export const RELATION_KIND_LABEL: Record<RelationKind, string> = { answers: "Answers", builds_on: "Builds on" };

// Each relation seen from both ends: `answers` / `buildsOn` are this
// request's outgoing links, `designs` / `usedBy` the reverse ones.
export interface RequestRelations {
  answers: number[];
  designs: number[];
  buildsOn: number[];
  usedBy: number[];
}

// Three 1–5 judgments used for ranking (null = not scored yet).
//  neglect:  how neglected it is: how unlikely it gets built anyway, without
//            anyone pushing (5 = nobody else will)
//  urgency:  how soon it is needed, i.e. can find real application (5 = now)
//  recognition: how widely people agree it's needed, the way to go (5 =
//               everyone; safety is a 5, telocracy a 1)
// Importance to work on = neglectedness × urgency × recognition: an
// unrecognized need scores lower. An unscored recognition counts as 3. (A
// fourth score, leverage, was dropped; its `leverage` column is no longer
// read or written.)
// The database stores neglect reversed, as `likely` (6 − neglect), and
// urgency as `soon`; requests.server.ts converts at the boundary.
export interface RequestScores {
  neglect: number | null;
  urgency: number | null;
  recognition: number | null;
}
export const SCORE_KEYS = ["neglect", "urgency", "recognition"] as const;
export type ScoreKey = (typeof SCORE_KEYS)[number];
export const SCORE_LABEL: Record<ScoreKey, string> = {
  neglect: "Neglectedness",
  urgency: "Urgency",
  recognition: "Recognition",
};
export const SCORE_HELP: Record<ScoreKey, string> = {
  neglect: "How unlikely it is to get built anyway, without anyone pushing for it (5 = nobody else will)",
  urgency: "How soon it is needed: how soon it can find real application (5 = now)",
  recognition: "How widely people agree it's needed and the way to go (5 = everyone, as with safety; 1 = almost nobody yet)",
};
export const PRIORITY_HELP = "Neglectedness × urgency × recognition (an unscored recognition counts as 3)";

export function priority(s: RequestScores): number | null {
  if (s.neglect == null || s.urgency == null) return null;
  return s.neglect * s.urgency * (s.recognition ?? 3);
}

// Links attached to a request. A "case" argues the institution is needed
// (shown as "Why it's needed": the why, where a design is the how), a
// "project" is a group designing it now, a "design" proposes one, a "test"
// reports on trying one, and a "use" is a place where it is in real use. The
// request's stage follows from its links rather than being set by hand.
export const LINK_KINDS = ["case", "project", "design", "test", "use"] as const;
export type LinkKind = (typeof LINK_KINDS)[number];
export const LINK_KIND_LABEL: Record<LinkKind, string> = { case: "Why it's needed", project: "Project", design: "Design", test: "Test report", use: "In use" };

export interface RequestLink {
  kind: LinkKind;
  title: string;
  url: string;
}

export const STAGES = ["wanted", "designing", "designed", "tested", "inuse"] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_LABEL: Record<Stage, string> = { wanted: "Design wanted", designing: "In design", designed: "Designed", tested: "Tested", inuse: "In use" };

// The stage is the furthest point shown by either the links (a design, a test
// report, a deployment) or the sites (a site designing, piloting, or using it).
// A piloting site means a design exists (Designed) but not that it has been
// tested: Tested comes only from a test report.
const LINK_STAGE: Record<LinkKind, Stage> = { case: "wanted", project: "designing", design: "designed", test: "tested", use: "inuse" };
const SITE_STAGE: Record<RequestStatus, Stage> = { interested: "wanted", planned: "wanted", designing: "designing", piloting: "designed", inuse: "inuse" };

export function requestStage(links: RequestLink[], sites: { status: RequestStatus }[] = []): Stage {
  let best = 0;
  for (const l of links) best = Math.max(best, STAGES.indexOf(LINK_STAGE[l.kind]));
  for (const s of sites) best = Math.max(best, STAGES.indexOf(SITE_STAGE[s.status] ?? "wanted"));
  return STAGES[best];
}

export interface RequestLens {
  id: string;
  label: string;
  url: string;
}

// Where a request's links come from, shown as small logos on its row. Matched
// by the link's host; add an entry (and a file in public/logos/) for a new one.
export interface LinkSource {
  id: string;
  label: string;
  logo: string;
  mono?: boolean; // a black mark: inverted to white in dark mode
  plate?: boolean; // a black round mark: shown on a white disc in dark mode
}
const SOURCES: { host: RegExp; source: LinkSource }[] = [
  { host: /(^|\.)paxmachina\.ai$/, source: { id: "pax", label: "Pax Machina", logo: "/logos/paxmachina.svg", plate: true } },
  { host: /(^|\.)arxiv\.org$/, source: { id: "arxiv", label: "arXiv", logo: "/logos/arxiv.png" } },
  {
    host: /^meaningalignment\.substack\.com$|(^|\.)meaningalignment\.org$/,
    source: { id: "mai", label: "Meaning Alignment Institute", logo: "/logos/mai.png", mono: true },
  },
];

export function linkSources(links: RequestLink[]): LinkSource[] {
  const seen = new Map<string, LinkSource>();
  for (const l of links) {
    let host = "";
    try {
      host = new URL(l.url).hostname.replace(/^www\./, "");
    } catch {
      continue;
    }
    const hit = SOURCES.find((s) => s.host.test(host));
    if (hit && !seen.has(hit.source.id)) seen.set(hit.source.id, hit.source);
  }
  return [...seen.values()];
}
