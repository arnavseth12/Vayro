# Blumi / Vayro — daily task list

Owner: Arnav. Keeper: Buffy, the daily helper.
Last morning check: **15 Dec 2026** (labelled "Monday evening, 14 Dec" in the brief).
Repo: `C:\Users\sethu\Downloads\VAYRO` · branch `main` · remote `github.com/arnavseth12/vayro`.

Work order: fix the top item first. Items marked **independent** can start at once.
Items marked **needs X first** must wait.

---

## 1. Snapshot of the repo

| Thing | State |
| --- | --- |
| Branch | `main`, tracking `origin/main` |
| Ahead / behind GitHub | 0 / 0 — `git fetch` found no new commits on GitHub |
| Last GitHub commit | `a55a536 some updates` |
| Changed tracked files, not committed | 42 |
| New files, never added to git | 7 (`404.html`, `assets/icon.svg`, `cookies.html`, `css/site.css`, `js/site.js`, `refund.html`, `welcome.html`) |
| Stash | empty |
| Tests in the repo | none (no `package.json`, no test runner, no CI) |

**The big difference:** GitHub and this folder share the same commit, but the
folder holds a large amount of work that was never committed. Legal pages
(`cookies.html`, `refund.html`), `welcome.html`, `404.html`, the cookie notice,
site search, the dark theme work and the new sign-up flow exist only on this
computer. If this disk fails, that work is gone. GitHub also still shows the old
sign-up flow.

All 14 pages, `sw.js`, `manifest.webmanifest` and the font served fine from
`serve.cjs` on a local port.

---

## 2. Bugs found, worst first

### B1 — The app is locked, but the site says it is free. **Critical.**
`js/config.js` now has `paymentsOn: true` and
`stripePaymentLink: 'https://buy.stripe.com/preview_monthly'`. That link is a
placeholder, not a real Stripe link.

What happens now:
1. A new account goes to `billing.html` (`js/signin.js`, line 220).
2. `billing.html` shows "Start subscription", because the link is not empty
   (`js/billing.js`, `render()`).
3. A click sends the browser to a Stripe page that does not exist.
4. `app.html` checks `subscriptions`; with no row it sends the person back to
   `billing.html` (`js/today.js`, line 1905). So the app cannot be opened.

The same page also says "Blumi is free while we test it. No card is needed." and
"Blumi does not take card payments today." The landing page says "Free while we
test". So the site contradicts itself.

The commit before this work was `d27e766 made it free for now`. This looks like
a leftover from a payment test.

### B2 — An offline page is only half dressed. **Medium.**
`sw.js` keeps a list of files for offline use (`SHELL`). The list is missing
files that every page asks for: `css/app-extras.css`, `css/legal.css`,
`css/motion.css`, `css/numbers.css`, `css/pwa.css`, `css/signin.css`,
`css/share.css`, `css/a11y.css`, `js/a11y.js`, `js/glass-fx.js`, `js/focus.js`,
`js/palette.js`, `js/share.js`, `js/numbers.js`. In `css/site.css` the cookie
notice and search box also live, and that file is listed, so the gap is partial:
the page opens, some styles and buttons do not work.

### B3 — `js/config.js.bak` sits in the public folder. **Low, but public.**
It is a backup of the live config and git does not ignore it. GitHub Pages would
publish it. It holds the same public keys, so no secret leaks, but it is clutter
that should not be on the site.

### B4 — The old sync server is dead code. **Low.**
`server/server.js` answers `/api/state` and serves a file list that no longer
exists (`script.js`, `icons/*.png`, `assets/typewriter/*`). No page calls it.
`supabase/schema.sql` creates `vayro_workspaces`, also unused. Two readers will
waste time on both.

### B5 — README does not match the site. **Low.**
It says "The site has four pages" (there are 14), prices "$9 a month" only (the
page offers $9 monthly and $79 yearly), names `REDDIT-POSTS.md` (no such file)
and tells you to copy a `blumi/` folder (there is no `blumi/` folder). It also
does not explain the `paymentsOn` switch that caused B1.

### B6 — No tests, no CI. **Code quality, high impact on this daily routine.**
There is no `package.json`, so there is nothing to run after a change. I ran what
exists (see section 4). Every future change is checked by hand until this exists.

---

## 3. Code quality notes

- Good: the JavaScript reads well, each file starts with a short comment that
  says what it owns, and `js/today.js` fails open on a membership check error so
  a database outage does not lock out paying users.
- Good: no duplicate element ids, no broken internal anchors, and every local
  `href`, `src` and module import resolves to a real file.
- Wanted: 15 pages load up to 18 separate stylesheets. One small build step, or
  one combined file per page, would cut the requests. Not urgent.
- Wanted: `.gitattributes` plus Windows line endings cause a "LF will be replaced
  by CRLF" warning on almost every file. A one-time normalise stops whole-file
  diffs later.
- Wanted: the cookie notice shows inside the app too. Decide if that is intended.
- Contact details are plain in the pages (`arnavseth26@gmail.com`,
  `+1 (571) 604-2910`). Fine for a public site; check you want the phone number.

---

## 4. What I ran (morning check only, no code changes)

| Check | Result |
| --- | --- |
| `git fetch`, compare with `origin/main` | 0 ahead, 0 behind. No new commits on GitHub. |
| Parse every script in `js/`, `server/`, `supabase/` | Pass. 0 syntax errors. |
| Check every local `href`, `src`, `url()`, module import in 14 pages | Pass. 0 missing files. |
| Check internal anchors and duplicate ids | Pass. 0 problems. |
| Start `serve.cjs` and request all 14 pages + `sw.js` + manifest | Pass. All 200. |

Not checked: anything that needs a browser (look of the pages, the sign flow, a
real Stripe payment), the deployed `plan-day` function, and the GitHub issue
list — the GitHub connection returned `401 Bad credentials`, so I could not read
issues. The local repo is the only source of truth in this report.

---

## 5. Prioritised task list

| # | Task | What it changes | Needs | Time |
| --- | --- | --- | --- | --- |
| 1 | **Turn payments off again** | `js/config.js`: `paymentsOn: false`, `stripePaymentLink: ''`. Puts the site back to the free beta the pages describe. Fixes B1. | nothing (independent) | 10 min |
| 2 | **Commit today's work on a branch** | `git switch -c audit-dec15`, commit the 42 changed files and add the 7 new ones. A safety copy, no push. | Arnav's OK to commit | 15 min |
| 3 | **Guard against a placeholder payment link** | `js/today.js` and `js/billing.js`: treat a link that does not start with `https://buy.stripe.com/` as "no link", so the app stays open. Stops B1 from coming back. | 1 first | 30 min |
| 4 | **Complete the offline file list** | `sw.js`: add the 14 missing css/js files, raise `VERSION` to `blumi-v8`. Fixes B2. | independent | 20 min |
| 5 | **Add a test command** | New `package.json` and `scripts/check.cjs`: script parse check, local link check, page serve check, all in `npm test`. No new packages. Fixes B6. | independent | 90 min |
| 6 | **Update the README** | Page count, both prices, the `paymentsOn` switch, remove `REDDIT-POSTS.md`, remove the `blumi/` copy step. Fixes B5. | independent | 40 min |
| 7 | **Remove dead files** | Delete `server/` and `supabase/schema.sql`, and `js/config.js.bak`. Fixes B3 and B4. Git keeps the history. | Arnav's OK to delete | 20 min |
| 8 | **Normalise line endings** | `.gitattributes` and `git add --renormalize .`, so later diffs are small. | 2 first | 20 min |
| 9 | **Decide on the cookie notice in the app** | `js/site.js`: skip the notice on `app.html`, or keep it. | independent | 10 min |
| 10 | **Fewer stylesheets per page** | Combine the CSS per page, or add a small build step. | 4 first | 3 h |

Suggested first pass: **1, then 2, then 4 and 6** (four small, safe items), then
**5**. Items 3, 7 and 8 need your decision or a green light.

---

## 6. Log

| Date | Work | Result |
| --- | --- | --- |
| 15 Dec 2026 | Morning check only. No code changes. | Baseline checks pass. B1 found. Task list written. |
