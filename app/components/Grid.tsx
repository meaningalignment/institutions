import { Fragment, useRef, useState, type CSSProperties } from "react";
import { Link, useSearchParams } from "react-router";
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
import type { GridRequestDetail } from "../lib/grid-requests.server";
import { GridRequestModal, gridRequestModalId } from "./GridRequestModal";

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
  // EXPLORATORY: each request's modal content, by id.
  requestDetails?: Record<number, GridRequestDetail> | null;
}

// A cell's requests run together, separated by bullets (like the Human
// grid's institutions). A request that spans several cells is named only in
// its home cell; its other cells count it in a faint "+N" whose tooltip lists
// the names. A name opens the request's modal.
// "+N": the requests named in other cells that also belong here. Clicking it
// opens a small menu under it; each name there opens its modal.
function AlsoHere({ cellKey, others, spaced }: { cellKey: string; others: GridRequest[]; spaced: boolean }) {
  const id = `grid-also-${cellKey}`;
  const label = `${others.length} more ${others.length === 1 ? "request" : "requests"} named in other cells`;
  // Opens on hover (and on click or Enter, for touch and keyboards). Leaving
  // the pill gives a moment to move onto the menu before it closes.
  const closeTimer = useRef<number | undefined>(undefined);
  const menu = () => document.getElementById(id) as (HTMLElement & { showPopover?: () => void; hidePopover?: () => void }) | null;
  const open = () => {
    window.clearTimeout(closeTimer.current);
    const el = menu();
    if (el && !el.matches(":popover-open")) el.showPopover?.();
  };
  const closeSoon = () => {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => {
      const el = menu();
      if (el?.matches(":popover-open")) el.hidePopover?.();
    }, 250);
  };
  return (
    <>
      {spaced && " "}
      <button
        type="button"
        className="grid-req-others"
        popoverTarget={id}
        aria-label={label}
        onMouseEnter={open}
        onMouseLeave={closeSoon}
        style={{ anchorName: `--${id}` } as CSSProperties}
      >
        +{others.length}
      </button>
      <div
        id={id}
        popover="auto"
        className="req-menu grid-also-menu"
        onMouseEnter={open}
        onMouseLeave={closeSoon}
        style={{ positionAnchor: `--${id}` } as CSSProperties}
      >
        <div className="grid-also-head">Also belongs here</div>
        {others.map((r) => (
          <button
            key={r.id}
            type="button"
            className="grid-also-item"
            title={r.name}
            onClick={() => {
              menu()?.hidePopover?.();
              openRequest(r.id);
            }}
          >
            {r.shortName || r.name}
          </button>
        ))}
      </div>
    </>
  );
}

// The mark between names in a cell (U+2726 black four-pointed star).
const SEP = "\u2726";

const openRequest = (id: number) =>
  (document.getElementById(gridRequestModalId(id)) as (HTMLElement & { showPopover?: () => void }) | null)?.showPopover?.();

function CellRequestList({ cellKey, requests }: { cellKey: string; requests: GridRequest[] }) {
  const own = requests.filter((r) => r.home);
  const others = requests.filter((r) => !r.home);
  return (
    <span className="cell-required-label grid-req-line">
      {/* With several names, separators also open and close the list: ✦ A ✦ B ✦ */}
      {own.length > 1 && <span className="grid-req-sep" aria-hidden="true">{SEP} </span>}
      {own.map((r, i) => (
        <Fragment key={r.id}>
          {i > 0 && <span className="grid-req-sep" aria-hidden="true"> {SEP} </span>}
          {/* A span, not a <button>: buttons can't wrap inline with the text around them. */}
          <span
            role="button"
            tabIndex={0}
            className="grid-req-name"
            title={r.name}
            onClick={() => openRequest(r.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                openRequest(r.id);
              }
            }}
          >
            {r.shortName || r.name}
          </span>
        </Fragment>
      ))}
      {own.length > 1 && <span className="grid-req-sep" aria-hidden="true"> {SEP}</span>}
      {others.length > 0 && <AlsoHere cellKey={cellKey} others={others} spaced={own.length > 0} />}
    </span>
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

export function Grid({ tabId, cells, humanInstitutions, cellFields = {}, cellRequests, requestDetails }: GridProps) {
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
  // EXPLORATORY: the AGI grid shows tracker requests by default when it has
  // them; ?view=topics shows the cell titles from data/cells/*.md instead.
  const requestsView = tabId === "agi" && !!cellRequests && searchParams.get("view") !== "topics";
  const setRequestsView = (on: boolean) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (on) next.delete("view");
        else next.set("view", "topics");
        return next;
      },
      { replace: true, preventScrollReset: true }
    );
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
          {tabId === "agi" && cellRequests && (
            <nav className="grid-view-switch grid-source-switch" aria-label="Cell contents">
              <button type="button" className={requestsView ? "active" : undefined} aria-pressed={requestsView} onClick={() => setRequestsView(true)}>
                Requests
              </button>
              <button type="button" className={!requestsView ? "active" : undefined} aria-pressed={!requestsView} onClick={() => setRequestsView(false)}>
                Topics
              </button>
            </nav>
          )}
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
                    // No link to the cell page: each request name opens its modal instead.
                    const reqClasses = ["grid-req-cell"];
                    const m = fieldClass(key);
                    if (m) reqClasses.push(m);
                    return (
                      <td key={col.id} className={reqClasses.join(" ")}>
                        <div className="cell-content">
                          <CellRequestList cellKey={key} requests={requests} />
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
      {requestsView &&
        requestDetails &&
        Object.values(requestDetails).map((r) => <GridRequestModal key={r.id} r={r} />)}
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
