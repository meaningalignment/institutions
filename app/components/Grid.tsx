import { Fragment, useState, type CSSProperties } from "react";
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
}

// Each cell spells out one request homed there (its "featured" one: an
// admin's pick, else its first home request) and counts the rest in a quiet
// "+N". A cell with no home request spells out no name, only its count, so
// no request ever shows in two cells. The name links to its request's page
// (/tracker/<id>), as does the whole cell when it holds only that request;
// a cell with several opens, from anywhere but the name, a small picker of
// them all (featured first, then home ones, then those that also belong
// here), each row a link to its request's page. Admins can
// pick which one the cell spells out from there, which also
// makes the cell that request's home, and see which requests no cell names. Hovering a visible name or
// a picker row (or focusing a cell's lone name) lights every cell its request belongs to.
type SetHovered = (id: number | null) => void;
const hoverProps = (id: number, setHovered: SetHovered) => ({
  onMouseEnter: () => setHovered(id),
  onMouseLeave: () => setHovered(null),
  onFocus: () => setHovered(id),
  onBlur: () => setHovered(null),
});

type PopoverEl = HTMLElement & { hidePopover?: () => void };

const requestHref = (id: number) => `/tracker/${id}`;

function CellRequestPicker({
  cellKey,
  requests,
  featuredId,
  canEdit,
  setHovered,
}: {
  cellKey: string;
  requests: GridRequest[];
  featuredId: number | undefined;
  canEdit: boolean;
  setHovered: SetHovered;
}) {
  const fetcher = useFetcher();
  // Show an admin's pick straight away, before the loader reruns.
  const pending = fetcher.formData?.get("requestId");
  const currentId = pending ? Number(pending) : featuredId;
  const featured = requests.find((r) => r.id === currentId);
  const more = requests.length - (featured ? 1 : 0);
  const id = `grid-pick-${cellKey}`;
  // One flat list: the featured request, then the cell's home ones, then the rest.
  const ordered = [
    ...(featured ? [featured] : []),
    ...requests.filter((r) => r !== featured && r.home),
    ...requests.filter((r) => r !== featured && !r.home),
  ];
  // Admins can tick any request to spell it out here, which also makes this cell its home.
  const showChecks = canEdit && (requests.length >= 2 || !featured);
  // Following a picker row closes the picker (a cmd-click leaves the page here).
  const close = () => {
    (document.getElementById(id) as PopoverEl | null)?.hidePopover?.();
    setHovered(null);
  };
  const row = (r: GridRequest) => (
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
          onClick={(e) => e.stopPropagation()}
        />
      )}
      <Link to={requestHref(r.id)} className="grid-also-item" title={r.name} {...hoverProps(r.id, setHovered)} onClick={close}>
        {r.shortName || r.name}
        {canEdit && !r.shown && r.id !== featured?.id && <span className="grid-pick-unshown"> not shown in grid</span>}
      </Link>
    </div>
  );
  const label = !featured
    ? `${more} ${more === 1 ? "request" : "requests"} named elsewhere: choose one`
    : more
      ? `${featured.shortName || featured.name} and ${more} more ${more === 1 ? "request" : "requests"}: choose one`
      : undefined;
  // A cell holding only its featured request is one link to that request's page.
  if (featured && !more) {
    return (
      <Link
        to={requestHref(featured.id)}
        className="grid-req-trigger cell-required-label"
        title={featured.name}
        onFocus={() => setHovered(featured.id)}
        onBlur={() => setHovered(null)}
      >
        {/* Only the name itself lights its request's cells, never the cell's padding. */}
        <span className="grid-req-name" onMouseEnter={() => setHovered(featured.id)} onMouseLeave={() => setHovered(null)}>
          {featured.shortName || featured.name}
        </span>
      </Link>
    );
  }
  return (
    <>
      {featured && (
        // The name links to its page and sits above the cell-wide picker button.
        <Link
          to={requestHref(featured.id)}
          className="grid-req-name grid-req-name-link"
          title={featured.name}
          onMouseEnter={() => setHovered(featured.id)}
          onMouseLeave={() => setHovered(null)}
        >
          {featured.shortName || featured.name}
        </Link>
      )}
      <button
        type="button"
        className={featured ? "grid-req-trigger grid-req-overlay" : "grid-req-trigger cell-required-label"}
        aria-label={label}
        popoverTarget={id}
        style={{ anchorName: `--${id}` } as CSSProperties}
      >
        <span className={featured ? "grid-req-more" : "grid-req-more grid-req-more-solo"}>+{more}</span>
      </button>
      {more > 0 && (
        <div id={id} popover="auto" className="req-menu grid-also-menu grid-pick-menu" style={{ positionAnchor: `--${id}` } as CSSProperties}>
          <div className="grid-pick-intro">
            Learn more about:
          </div>
          {ordered.map(row)}
        </div>
      )}
    </>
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

export function Grid({ tabId, cells, humanInstitutions, cellFields = {}, cellRequests, featured, canEdit = false }: GridProps) {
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
  const [hoveredReq, setHoveredReq] = useState<number | null>(null);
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
                    // No link to the cell page: the cell points into the tracker below instead.
                    const reqClasses = ["grid-req-cell"];
                    const m = fieldClass(key);
                    if (m) reqClasses.push(m);
                    const lit = hoveredReq === null ? undefined : requests.find((r) => r.id === hoveredReq);
                    if (lit) reqClasses.push(lit.home ? "grid-req-lit grid-req-lit-home" : "grid-req-lit");
                    return (
                      <td key={col.id} className={reqClasses.join(" ")}>
                        <div className="cell-content">
                          <CellRequestPicker
                            cellKey={key}
                            requests={requests}
                            featuredId={featured?.[key]}
                            canEdit={canEdit}
                            setHovered={setHoveredReq}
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
