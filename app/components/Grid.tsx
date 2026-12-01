import { Fragment, useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, useFetcher, useSearchParams } from "react-router";
import {
  ROWS,
  COLS,
  VISIONS,
  TABS,
  READY_STATUSES,
  SHOW_COMMUNITY_LINKS,
  type GridCell,
  type GridRequest,
  type HumanInstitution,
  type HumanInstitutionCell,
  type HumanInstitutionsData,
  type TabId,
} from "../lib/constants";
import { RESOURCE_FIELDS } from "../lib/research-fields";
import { STAGES, type Stage } from "../lib/requests";
import { RequestPanel } from "./Tracker";
import { StageMark } from "./StageMark";
import type { loader as requestLoader } from "../routes/request";

type RequestPageData = Awaited<ReturnType<typeof requestLoader>>;

interface GridProps {
  tabId: TabId;
  cells: Record<string, GridCell>;
  humanInstitutions?: HumanInstitutionsData;
  // AGI grid only: cell key → the research fields it draws on most. Drives
  // the ?field= highlight and the final research-fields row.
  cellFields?: Record<string, string[]>;
  // EXPLORATORY: AGI grid only. Cell key → its tracker requests (null when the
  // tracker couldn't be read). Drives the "Requests" view.
  cellRequests?: Record<string, GridRequest[]> | null;
  // EXPLORATORY: cell key → the request id the cell spells out.
  featured?: Record<string, number> | null;
  // Admins can change a cell's featured request.
  canEdit?: boolean;
  // AGI grid only: how many tracker requests are at each stage.
  progress?: Record<Stage, number> | null;
}

// Each cell names one request homed there as an example (its "featured" one:
// an admin's pick, else its first home request) and counts the rest under it
// ("+3 others"). A cell with no home request borrows its example from another
// cell, so that name shows in both. The whole cell is one button that opens
// a small menu, headed by the cell's name, of all its requests (featured
// first, then home ones, then those that also belong here), even when there
// is only one. Picking a request opens it in the grid's popup.
// Admins can tick which request the cell names from the menu, which also
// makes the cell that request's home, and see which requests no cell names.

type PopoverEl = HTMLElement & { hidePopover?: () => void; showPopover?: () => void };

const CELL_MODAL_ID = "grid-cell-modal";
const requestHref = (id: number) => `/tracker/${id}`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function CellRequestPicker({
  cellKey,
  where,
  menuTitle,
  requests,
  featuredId,
  canEdit,
  onPick,
}: {
  cellKey: string;
  where: string;
  /** The menu's first line, e.g. "Proposed institutions for rights at national level:". */
  menuTitle: string;
  requests: GridRequest[];
  featuredId: number | undefined;
  canEdit: boolean;
  onPick: (r: GridRequest) => void;
}) {
  const fetcher = useFetcher();
  // Show an admin's pick straight away, before the loader reruns.
  const pending = fetcher.formData?.get("requestId");
  const currentId = pending ? Number(pending) : featuredId;
  const featured = requests.find((r) => r.id === currentId);
  const more = requests.length - (featured ? 1 : 0);
  const name = featured ? featured.shortName || featured.name : "";
  const id = `grid-pick-${cellKey}`;
  // One flat list: the featured request, then the cell's home ones, then the rest.
  const ordered = [
    ...(featured ? [featured] : []),
    ...requests.filter((r) => r !== featured && r.home),
    ...requests.filter((r) => r !== featured && !r.home),
  ];
  // Admins can tick any request to name it here, which also makes this cell its home.
  const showChecks = canEdit && (requests.length >= 2 || !featured);
  const close = () => (document.getElementById(id) as PopoverEl | null)?.hidePopover?.();
  const label = featured
    ? `${where}: ${name}${more ? ` and ${plural(more, "other", "others")}` : ""}`
    : `${where}: ${plural(more, "institution", "institutions")}`;
  const body = (
    <>
      {featured && (
        <span className="grid-req-name" title={featured.name}>
          {name}
        </span>
      )}
      {more > 0 && (
        <span className={featured ? "grid-req-more" : "grid-req-more grid-req-more-solo"}>
          {featured ? `+${plural(more, "other", "others")}` : plural(more, "institution", "institutions")}
        </span>
      )}
    </>
  );
  return (
    <>
      <button
        type="button"
        className="grid-req-trigger cell-required-label"
        aria-label={label}
        popoverTarget={id}
        style={{ anchorName: `--${id}` } as CSSProperties}
      >
        {body}
      </button>
      <div id={id} popover="auto" className="req-menu grid-also-menu grid-pick-menu" style={{ positionAnchor: `--${id}` } as CSSProperties}>
        <div className="grid-pick-intro">{menuTitle}</div>
        {ordered.map((r) => (
          <div key={r.id} className="grid-pick-row">
            {showChecks && (
              <input
                type="checkbox"
                className="grid-pick-check"
                aria-label="Show this name in the grid"
                title="Show this name in the grid"
                checked={r.id === featured?.id}
                onChange={() => {
                  if (r.id !== featured?.id)
                    fetcher.submit({ intent: "set-featured", cellKey, requestId: String(r.id) }, { method: "post", action: "/tracker" });
                }}
              />
            )}
            {/* A plain click opens it in the popup; cmd-click opens its page. */}
            <Link
              to={requestHref(r.id)}
              className="grid-also-item"
              title={r.name}
              onClick={(e) => {
                close();
                if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                onPick(r);
              }}
            >
              {r.shortName || r.name}
              {canEdit && !r.shown && r.id !== featured?.id && <span className="grid-pick-unshown"> not shown in grid</span>}
            </Link>
          </div>
        ))}
      </div>
    </>
  );
}

// The grid's one popup: the request picked from a cell, read-only.
function CellModal({ request }: { request: GridRequest | null }) {
  const detail = useFetcher<RequestPageData>();
  const ref = useRef<HTMLDivElement>(null);
  // A request reached by a link inside the popup ("Answers", "Builds on", …).
  const [jump, setJump] = useState<{ id: number; name: string } | null>(null);
  useEffect(() => setJump(null), [request]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onToggle = (e: Event) => {
      if ((e as ToggleEvent).newState === "closed") setJump(null);
    };
    el.addEventListener("toggle", onToggle);
    return () => el.removeEventListener("toggle", onToggle);
  }, []);
  const openId = jump?.id ?? request?.id ?? null;
  useEffect(() => {
    if (openId != null) detail.load(requestHref(openId));
    ref.current?.scrollTo?.(0, 0);
  }, [openId]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => ref.current?.hidePopover?.();
  const loaded = detail.data && detail.data.request.id === openId ? detail.data : null;
  const openOther = (id: number) =>
    setJump({ id, name: detail.data?.requests.find((x) => x.id === id)?.name ?? "" });
  const trackerLink = openId != null && (
    <Link className="grid-cell-tracker" to={`/tracker#request-${openId}`} onClick={close}>
      Show in tracker →
    </Link>
  );
  return (
    <div ref={ref} id={CELL_MODAL_ID} popover="auto" className="req-popover req-modal grid-cell-modal">
      <button
        type="button"
        className="req-popover-close req-modal-close"
        popoverTarget={CELL_MODAL_ID}
        popoverTargetAction="hide"
        aria-label="Close"
      >
        ×
      </button>
      {request &&
        (loaded ? (
          <RequestPanel r={loaded.request} requests={loaded.requests} lenses={loaded.lenses} foot={trackerLink} onOpen={openOther} />
        ) : (
          <>
            <h2 className="req-modal-title">{jump ? jump.name : request.name}</h2>
            {!jump && (
              <div className="req-modal-meta">
                <StageMark stage={request.stage} />
              </div>
            )}
            <p className="req-empty" aria-live="polite">
              Loading…
            </p>
            <div className="req-modal-foot">
              <span />
              {trackerLink}
            </div>
          </>
        ))}
    </div>
  );
}

// How far along the tracker's requests are: the tracker's own summary of
// stages (dot, name, count; every stage, empty ones faint) beside "Show
// tracker". Where the header is too narrow for the stages on one line, only
// "Show tracker" shows. The whole strip links to the tracker.
function TrackerProgress({ progress }: { progress: Record<Stage, number> }) {
  if (!STAGES.some((s) => progress[s] > 0)) return null;
  return (
    <Link to="/tracker" className="grid-progress" prefetch="intent">
      <span className="grid-progress-stages">
        {STAGES.map((s) => (
          <span key={s} className={progress[s] ? undefined : "req-stage-none"}>
            <StageMark stage={s} count={progress[s]} />
          </span>
        ))}
      </span>
      <span className="grid-progress-cta">
        Show tracker <span aria-hidden="true">→</span>
      </span>
    </Link>
  );
}

const FIELDS_PER_COLUMN = 3;

// A column's fields: those its cells draw on, most cells first.
function columnFields(cellFields: Record<string, string[]>, colId: string) {
  const counts = new Map<string, number>();
  for (const row of ROWS) {
    for (const id of cellFields[`${row.id}-${colId}`] ?? []) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, FIELDS_PER_COLUMN)
    .flatMap(([id]) => RESOURCE_FIELDS.filter((f) => f.id === id));
}

function institutionEraIndex(data: HumanInstitutionsData, institution: HumanInstitution): number {
  return data.timeline.findIndex((point) => point.id === institution.era);
}

function visibleHumanInstitutions(
  data: HumanInstitutionsData,
  cell: HumanInstitutionCell | undefined,
  timelineIndex: number
): HumanInstitution[] {
  return (cell?.institutions || []).filter(
    (institution) => institutionEraIndex(data, institution) <= timelineIndex
  );
}

function HumanInstitutionText({
  records,
  data,
}: {
  records: HumanInstitution[];
  data: HumanInstitutionsData;
}) {
  return (
    <>
      {records.map((institution, index) => {
        const eraLabel = data.timeline.find((point) => point.id === institution.era)?.label;
        return (
          <Fragment key={institution.id}>
            {index > 0 && "; "}
            <span className="human-institution-entry" title={`${institution.since} — ${eraLabel}`}>
              {institution.name}
            </span>
          </Fragment>
        );
      })}
    </>
  );
}

function HumanTimeline({
  data,
  timelineIndex,
  onChange,
}: {
  data: HumanInstitutionsData;
  timelineIndex: number;
  onChange: (index: number) => void;
}) {
  const point = data.timeline[timelineIndex];
  const allInstitutions = Object.values(data.cells).flatMap((cell) => cell.institutions);
  const visibleInstitutionCount = allInstitutions.filter(
    (institution) => institutionEraIndex(data, institution) <= timelineIndex
  ).length;
  const visibleCellCount = Object.values(data.cells).filter(
    (cell) => visibleHumanInstitutions(data, cell, timelineIndex).length > 0
  ).length;
  const enteringCount = allInstitutions.filter((institution) => institution.era === point.id).length;
  const isBaseline = timelineIndex === 0;
  const progress = (timelineIndex / (data.timeline.length - 1)) * 100;

  return (
    <section className="human-timeline" aria-labelledby="human-timeline-title">
      <div className="human-timeline-readout" aria-live="polite">
        <div className="human-timeline-period" id="human-timeline-title">
          <strong>{point.date}</strong>
          <span>{point.label}</span>
        </div>
      </div>
      <input
        className="human-timeline-range"
        type="range"
        min="0"
        max={data.timeline.length - 1}
        step="1"
        value={timelineIndex}
        onInput={(event) => onChange(Number(event.currentTarget.value))}
        aria-label="Point in institutional history"
        aria-valuetext={`${point.date}, ${visibleInstitutionCount} institutions across ${visibleCellCount} cells, ${isBaseline ? "baseline view" : `${enteringCount} added in this era`}`}
        style={{ "--timeline-progress": `${progress}%` } as CSSProperties}
      />
      <div className="human-timeline-stops" aria-hidden="true">
        {data.timeline.map((timelinePoint, index) => (
          <span key={timelinePoint.id} className={index === timelineIndex ? "is-current" : ""}>
            {timelinePoint.date}
          </span>
        ))}
      </div>
    </section>
  );
}

export function Grid({ tabId, cells, humanInstitutions, cellFields = {}, cellRequests, featured, canEdit = false, progress }: GridProps) {
  // The request the popup is showing.
  const [openRequest, setOpenRequest] = useState<GridRequest | null>(null);
  const showRequest = (r: GridRequest) => {
    setOpenRequest(r);
    (document.getElementById(CELL_MODAL_ID) as PopoverEl | null)?.showPopover?.();
  };
  const [searchParams, setSearchParams] = useSearchParams();
  const focusedRow = searchParams.get("row");
  const showFields = tabId === "agi" && Object.keys(cellFields).length > 0;
  const highlightField = showFields
    ? RESOURCE_FIELDS.find((f) => f.id === searchParams.get("field"))
    : undefined;
  // With a field highlighted, cells that draw on it stand out and the rest recede.
  const fieldClass = (key: string) =>
    highlightField ? (cellFields[key]?.includes(highlightField.id) ? "field-match" : "field-dim") : undefined;
  const [timelineIndex, setTimelineIndex] = useState(
    humanInstitutions ? humanInstitutions.timeline.length - 1 : 0
  );
  // The Human grid defaults to a simple one-label-per-cell view; the timeline
  // slider and full dated records are revealed by the history toggle. The
  // toggle lives in the URL (`?history=true`) so history mode can be linked to.
  const historyMode = tabId === "human" && searchParams.get("history") === "true";
  const setHistoryMode = (on: boolean) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (on) next.set("history", "true");
        else next.delete("history");
        return next;
      },
      { replace: true, preventScrollReset: true }
    );
  // EXPLORATORY: the AGI grid shows tracker requests. It falls back to the
  // cell titles from data/cells/*.md only when the tracker couldn't be read.
  const requestsView = tabId === "agi" && !!cellRequests;
  const tab = TABS[tabId];
  // Cells carry the highlighted field along, so their "Back to grid" returns here.
  const cellHref = (row: string, col: string) =>
    tabId === "human"
      ? `/human/${row}/${col}`
      : `/cell/${row}/${col}${highlightField ? `?field=${highlightField.id}` : ""}`;
  const openHistory = () => {
    if (humanInstitutions) setTimelineIndex(humanInstitutions.timeline.length - 1);
    setHistoryMode(true);
  };
  const closeHistory = () => {
    setHistoryMode(false);
  };

  return (
    <>
      {highlightField && (
        <Link className="grid-field-back" to={`/resources?field=${highlightField.id}`}>
          ← Back to {highlightField.label}
        </Link>
      )}
      <header className="grid-page-header">
        <div className="grid-page-heading">
          <div className="pane-title">{tab.title}</div>
          <div className="pane-subtitle">
            {tabId === "human" && historyMode
              ? "How human coordination infrastructure accumulated over time"
              : tab.subtitle}
          </div>
        </div>
        <div className="grid-view-controls">
          <nav className="grid-view-switch" aria-label="Institution grid">
            <Link
              to="/human"
              className={tabId === "human" ? "active" : undefined}
              aria-current={tabId === "human" ? "page" : undefined}
            >
              Existing institutions
            </Link>
            <Link
              to="/"
              className={tabId === "agi" ? "active" : undefined}
              aria-current={tabId === "agi" ? "page" : undefined}
            >
              AGI institutions
            </Link>
          </nav>
          {tabId === "human" && humanInstitutions && (
            <button
              type="button"
              className="human-history-toggle"
              onClick={historyMode ? closeHistory : openHistory}
              aria-pressed={historyMode}
              aria-expanded={historyMode}
            >
              <span>{historyMode ? "Hide history" : "Explore history"}</span>
              <span className="human-history-chevron" aria-hidden="true" />
            </button>
          )}
          {requestsView && progress && <TrackerProgress progress={progress} />}
        </div>
      </header>
      {tabId === "human" &&
        humanInstitutions &&
        historyMode && (
          <HumanTimeline
            data={humanInstitutions}
            timelineIndex={timelineIndex}
            onChange={setTimelineIndex}
          />
        )}
      {highlightField && (
        <p className="grid-field-note">
          Highlighting cells that draw on {highlightField.label}.{" "}
          <Link to="/" preventScrollReset>Show all</Link>
        </p>
      )}
      <div className="table-wrapper">
        <table>
          <thead>
            <tr>
              <th className="corner-cell axis-label-col">
                <span className="axis-corner-y">
                  Scale <span className="axis-arrow">↓</span>
                </span>
                <span className="axis-corner-x">
                  <span className="axis-arrow">→</span> Basis
                </span>
              </th>
              {COLS.map((col) => (
                <th key={col.id} className="col-header">
                  <span className="col-name">{col.name}</span>
                  <span className="col-desc">{col.desc}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr
                key={row.id}
                id={`row-${row.id}`}
                className={focusedRow === row.id ? "grid-row-focused" : undefined}
              >
                <th className="row-header">
                  <span className="row-name">{row.name}</span>
                  <span className="row-desc">{row.desc}</span>
                </th>
                {COLS.map((col) => {
                  const key = `${row.id}-${col.id}`;
                  const cell = cells[key];
                  const humanCell = humanInstitutions?.cells[key];
                  const humanRecords = humanInstitutions
                    ? visibleHumanInstitutions(humanInstitutions, humanCell, timelineIndex)
                    : [];
                  const hideOnTab =
                    cell &&
                    ((tabId === "agi" && cell.hiddenOnAgi) ||
                      (tabId === "human" && cell.hiddenOnHuman));
                  const summary =
                    cell && !hideOnTab
                      ? tabId === "agi"
                        ? cell.summary
                        : humanCell?.title || ""
                      : "";
                  const visionEntries =
                    tabId === "agi" && cell?.visions
                      ? VISIONS.filter((v) => cell.visions?.[v.id]).map((v) => ({
                          id: v.id,
                          label: cell.visions?.[v.id] as string,
                        }))
                      : [];

                  const requests = requestsView ? cellRequests?.[key] ?? [] : [];
                  if (requestsView) {
                    if (!requests.length) {
                      return (
                        <td key={col.id} className={`grid-req-empty${highlightField ? " field-dim" : ""}`}>
                          <div className="cell-content">
                            <span className="grid-req-none">No requests yet</span>
                          </div>
                        </td>
                      );
                    }
                    // No link to the cell page: the whole cell opens its menu or popup.
                    const reqClasses = ["grid-req-cell"];
                    const m = fieldClass(key);
                    if (m) reqClasses.push(m);
                    return (
                      <td key={col.id} className={reqClasses.join(" ")}>
                        <div className="cell-content">
                          <CellRequestPicker
                            cellKey={key}
                            where={`${row.name} × ${col.name}`}
                            menuTitle={`Proposed institutions for ${col.name.toLowerCase()} at ${row.name.toLowerCase()} level:`}
                            requests={requests}
                            featuredId={featured?.[key]}
                            canEdit={canEdit}
                            onPick={showRequest}
                          />
                        </div>
                      </td>
                    );
                  }

                  const outsideTimeline =
                    tabId === "human" && historyMode && !hideOnTab && humanRecords.length === 0;

                  if (!cell || (tabId === "agi" && !summary && !visionEntries.length) || (tabId === "human" && !humanCell)) {
                    return (
                      <td key={col.id} className={highlightField ? "field-dim" : undefined}>
                        <div className="cell-empty" />
                      </td>
                    );
                  }

                  if (outsideTimeline) {
                    return (
                      <td key={col.id} className="human-timeline-outside">
                        <span className="human-timeline-placeholder" aria-hidden="true" />
                        <span className="sr-only">
                          No institutions in this cell are in view at {humanInstitutions?.timeline[timelineIndex].date}
                        </span>
                      </td>
                    );
                  }

                  const classes = ["clickable"];
                  const status = cell.status;
                  if (tabId === "agi" && status && READY_STATUSES.has(status)) classes.push("status-body-ok");
                  if (tabId === "agi" && cell.hasTheory) classes.push("has-theory");
                  if (tabId === "human" && historyMode) classes.push("human-institution-tile");
                  // Only titled cells can match; a vision-only cell has nothing to outline.
                  const match = summary ? fieldClass(key) : highlightField ? "field-dim" : undefined;
                  if (match) classes.push(match);

                  return (
                    <td key={col.id} className={classes.join(" ")}>
                      <Link className="cell-link" to={cellHref(row.id, col.id)}>
                        {tabId === "human" && humanInstitutions && !historyMode ? (
                          <div key="simple" className="cell-content">
                            <span className="cell-required-label">{humanCell?.label}</span>
                          </div>
                        ) : tabId === "human" && humanInstitutions ? (
                          <div
                            key="history"
                            className="cell-content human-institution-list"
                          >
                            {(() => {
                              const currentEraId = timelineIndex === 0
                                ? null
                                : humanInstitutions.timeline[timelineIndex].id;
                              const inherited = humanRecords.filter((record) => record.era !== currentEraId);
                              const arrivals = currentEraId
                                ? humanRecords.filter((record) => record.era === currentEraId)
                                : [];
                              return (
                                <>
                                  {inherited.length > 0 && (
                                    <span className="human-institution-inherited">
                                      <HumanInstitutionText records={inherited} data={humanInstitutions} />
                                    </span>
                                  )}
                                  {arrivals.length > 0 && (
                                    <span className="human-institution-new-line">
                                      <span className="human-institution-new-label" aria-hidden="true">New!</span>
                                      <span className="sr-only">Added in this era: </span>
                                      <HumanInstitutionText records={arrivals} data={humanInstitutions} />
                                    </span>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                        ) : (
                          <div className="cell-content">
                            {summary && <span className="cell-required-label">{summary}</span>}
                            {visionEntries.map((ve) => (
                              <span key={ve.id} className="vision-chip" data-vision={ve.id}>
                                {ve.label}
                              </span>
                            ))}
                          </div>
                        )}
                      </Link>
                    </td>
                  );
                })}
              </tr>
            ))}
            {showFields && (
              <tr className="methods-row fields-row">
                <th className="row-header">
                  <span className="row-name">Most relevant fields</span>
                </th>
                {COLS.map((col) => (
                  <td key={col.id}>
                    <div className="cell-content">
                      {columnFields(cellFields, col.id).map((field) => (
                        <Link
                          key={field.id}
                          to={`/resources?field=${field.id}`}
                          className={`field-tag${highlightField?.id === field.id ? " is-active" : ""}`}
                        >
                          {field.label}
                        </Link>
                      ))}
                    </div>
                  </td>
                ))}
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {requestsView && (
        <CellModal request={openRequest} />
      )}
      <footer className="grid-page-footer">
        <Link to="/theory-of-change">What is this?</Link>
        {SHOW_COMMUNITY_LINKS && (
          <>
            <span aria-hidden="true">·</span>
            <Link to="/researchers" prefetch="intent">
              Who is working on this?
            </Link>
          </>
        )}
      </footer>
    </>
  );
}
