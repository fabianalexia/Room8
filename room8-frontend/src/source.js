// Remembers the ?src= tag on the link that brought a visitor here (for example
// swiperoom8.com/?src=tiktok-v2) so we can tell which posts lead to signups.
// First tag wins and expires after 30 days. Nothing else about the visit is stored.
const KEY = "r8_src";
const TTL = 30 * 24 * 60 * 60 * 1000;
const VALID = /^[a-z0-9][a-z0-9_-]{0,59}$/;

export function getSource() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (saved && VALID.test(saved.src) && Date.now() - saved.at < TTL) return saved.src;
  } catch { /* storage blocked or corrupt */ }
  return null;
}

export function captureSource() {
  try {
    const src = (new URLSearchParams(window.location.search).get("src") || "").trim().toLowerCase();
    if (VALID.test(src) && !getSource()) localStorage.setItem(KEY, JSON.stringify({ src, at: Date.now() }));
  } catch { /* storage blocked */ }
}
