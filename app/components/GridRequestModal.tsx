// EXPLORATORY: a read-only request modal for the AGI grid, laid out like the
// tracker's (routes/requests.tsx RequestModal) and reusing its styles. Editing
// stays on /tracker, which "Open in the tracker" links to.

import { Link } from "react-router";
import { StageMark } from "./StageMark";
import { LINK_KINDS, LINK_KIND_LABEL, STATUS_LABEL } from "../lib/requests";
import type { GridRequestDetail } from "../lib/grid-requests.server";

export const gridRequestModalId = (id: number) => `grid-req-${id}`;

const SITE_FIELDS = [
  { field: "instead", label: "Doing instead today" },
  { field: "pain", label: "Pain point" },
  { field: "success", label: "What success looks like" },
] as const;

export function GridRequestModal({ r }: { r: GridRequestDetail }) {
  const id = gridRequestModalId(r.id);
  const links = LINK_KINDS.flatMap((k) => r.links.filter((l) => l.kind === k));
  return (
    <div id={id} popover="auto" className="req-popover req-modal">
      <button type="button" className="req-popover-close req-modal-close" popoverTarget={id} popoverTargetAction="hide" aria-label="Close">
        ×
      </button>
      <h2 className="req-modal-title">{r.name}</h2>
      <div className="req-modal-meta">
        <StageMark stage={r.stage} />
        <Link to={`/tracker?request=${r.id}`} className="grid-req-tracker-link">
          Open in the tracker →
        </Link>
      </div>
      {r.description && <p className="req-modal-desc">{r.description}</p>}

      {links.length > 0 && (
        <section className="req-modal-section">
          <h3 className="req-modal-heading">Links</h3>
          <ul className="req-modal-links">
            {links.map((l, i) => (
              <li key={i}>
                <span className="req-modal-link-kind">{LINK_KIND_LABEL[l.kind]}</span>
                <a href={l.url} target="_blank" rel="noopener noreferrer">
                  {l.title} <span aria-hidden="true">↗</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="req-modal-section">
        <h3 className="req-modal-heading">
          Relevant for <span className="req-modal-heading-note">{r.cells.length} grid {r.cells.length === 1 ? "cell" : "cells"}</span>
        </h3>
        <ul className="req-modal-cells">
          {r.cells.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </section>

      <section className="req-modal-section">
        <h3 className="req-modal-heading">
          Pilot sites <span className="req-modal-heading-note">real places that could adopt it</span>
        </h3>
        {r.sites.length ? (
          r.sites.map((s) => (
            <div key={s.id} className="req-site-card">
              <div className="req-site-card-head">
                <span className="req-site-name">{s.name}</span>
                <span className={`req-status req-status-${s.status}`}>{STATUS_LABEL[s.status]}</span>
              </div>
              {SITE_FIELDS.some((f) => s[f.field]) && (
                <dl>
                  {SITE_FIELDS.filter((f) => s[f.field]).map((f) => (
                    <div key={f.field} className="req-site-field">
                      <dt>{f.label}</dt>
                      <dd>{s[f.field]}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          ))
        ) : (
          <p className="req-empty">None yet.</p>
        )}
      </section>
    </div>
  );
}
