// Picking a request on the AGI grid scrolls the tracker below it to that
// request: the URL hash becomes #request-<id> and the tracker (which listens
// for this event) clears any search hiding it, scrolls to it and flashes it.
export const TRACKER_REVEAL_EVENT = "tracker:reveal";

export function showTrackerRequest(id: number) {
  const url = new URL(window.location.href);
  url.hash = `request-${id}`;
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  window.dispatchEvent(new CustomEvent<number>(TRACKER_REVEAL_EVENT, { detail: id }));
}
