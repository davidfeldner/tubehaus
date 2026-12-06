// TV remote navigation, shared by the app's TV mode (tv.js) and the pages outside the app
// (sign in / sign up). A TV remote has no Tab key, and inside a text field the arrow keys only
// move the caret, so the focus has to be moved by hand.

const TV_UA = /TubeHausTV|HomeTubeTV|Android TV|GoogleTV|Google TV|AFT[A-Z]|BRAVIA|SMART-TV|SmartTV|HbbTV|VIDAA|Hisense|Tizen|Web0S|webOS|TV Bro|Puffin.*TV|CrKey|AndroidTV|; wv\)/i;

/** the TV setting of the app (same origin, so the sign-in page can read it): "on" / "off" / "auto" */
function tvSetting() {
  try { return JSON.parse(localStorage.getItem("yt.settings") || "{}").tv; } catch { return undefined; }
}

/** a TV browser: the app's TV setting, a known TV user agent, or a big screen with no pointer at all */
export function isTVBrowser() {
  const s = tvSetting();
  if (s === "on") return true;
  if (s === "off") return false;
  if (TV_UA.test(navigator.userAgent)) return true;
  try { return screen.width >= 960 && matchMedia("(pointer: none)").matches; } catch { return false; }
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([type=hidden]), select, textarea, [tabindex]:not([tabindex="-1"])';

/** on screen and big enough to aim at */
export function visible(el) {
  const r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return false;
  const cs = getComputedStyle(el);
  return cs.visibility !== "hidden" && cs.display !== "none" && cs.opacity !== "0";
}

export function focusables(root = document) {
  return [...root.querySelectorAll(FOCUSABLE)].filter((el) => el.tabIndex >= 0 && !el.disabled && visible(el));
}

const mid = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

/**
 * The nearest element in `dir` ("up" | "down" | "left" | "right") among `list`, starting from `from`
 * (the focused element by default). With nothing focused it is the first one on screen.
 * Returns null when there is nothing in that direction; the caller decides how to focus it.
 */
export function nearest(dir, from = document.activeElement, list = focusables()) {
  if (!list.length) return null;
  const cur = from && list.includes(from) ? from : null;
  if (!cur) {
    return list.find((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }) || list[0];
  }
  const a = cur.getBoundingClientRect(), ac = mid(a);
  let best = null, bestScore = Infinity;
  for (const el of list) {
    if (el === cur) continue;
    const b = el.getBoundingClientRect(), bc = mid(b);
    let along, across;
    if (dir === "right") { if (b.left < a.right - 8) continue; along = b.left - a.right; across = Math.abs(bc.y - ac.y); }
    else if (dir === "left") { if (b.right > a.left + 8) continue; along = a.left - b.right; across = Math.abs(bc.y - ac.y); }
    else if (dir === "down") { if (b.top < a.bottom - 8) continue; along = b.top - a.bottom; across = Math.abs(bc.x - ac.x); }
    else { if (b.bottom > a.top + 8) continue; along = a.top - b.bottom; across = Math.abs(bc.x - ac.x); }
    // strongly prefer items in the same row / column
    const score = Math.max(0, along) + across * (dir === "left" || dir === "right" ? 3 : 1.2);
    if (score < bestScore) { bestScore = score; best = el; }
  }
  return best;
}

/**
 * Arrows move the focus, like the remote's arrows in the app. Inside a text field up/down leave it
 * (left/right keep moving the caret, so editing still works). Returns a function that removes it.
 */
export function initTVNav(root = document) {
  const onKey = (e) => {
    const dir = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" }[e.key];
    if (!dir) return;
    const t = e.target;
    const typing = t && t.closest && t.closest("input, textarea, select");
    if (typing && (dir === "left" || dir === "right")) {
      // the caret moves inside the text; at either edge the arrows leave the field instead, so the
      // show-password button beside the field can be reached with the remote
      if (t.selectionStart == null) return;
      const s = t.selectionStart, en = t.selectionEnd, n = t.value.length;
      const edge = dir === "left" ? s === 0 && en === 0 : s === n && en === n;
      if (!edge) return;
    }
    const el = nearest(dir);
    if (!el) return;
    // focus() blurs the field (and closes the on-screen keyboard) by itself; blurring first would
    // lose the starting point and send the focus to the first item on the page
    el.focus({ preventScroll: true });
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > innerHeight) el.scrollIntoView({ block: "nearest" });
    e.preventDefault();
    e.stopPropagation();
  };
  root.addEventListener("keydown", onKey, true);
  return () => root.removeEventListener("keydown", onKey, true);
}
