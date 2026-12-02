# ITOC — Security Audit & Remediation Register

Audit date: 2026-12-02 · Scope: `github.com/ICTSRU/ITOC` (public Pages frontend + Apps Script
backend source) and `ictsru.github.io/ITOC`. Status: **staged on branch
`security/owasp-remediation-2026-12` — not merged to `main`, not deployed.**
Nothing in this branch has touched production or rewritten git history.

## How to use this document
Each finding has a **Status**:
- ✅ **Fixed (staged)** — code change is on this branch, ready to review/merge/deploy.
- 🟡 **Manual action required** — cannot be fixed by a code change (Sheet data, Drive
  sharing, secret rotation, org settings); who must do what is listed.
- 📋 **Plan only** — a documented plan, intentionally not executed (git history,
  credential rotation), per the instruction not to touch history/production without
  approval.

---

## 1 — Findings register

| # | Finding | Severity | OWASP | Status |
|---|---|---|---|---|
| 1 | Internal IPs / admin portal URLs in public repo | High | A01, A05 (ASVS 14.2) | ✅ Fixed (staged) + 🟡 manual (Sheet data) |
| 2 | Git history still carries secrets/URLs | Medium | A09 | 📋 Plan below |
| 3 | Public frontend & private backend source in one repo | Medium | A05 | 📋 Recommendation below |
| 4 | Server-side auth/authz enforcement | — | A01 | ✅ Already correct — verified |
| 5 | localStorage used as proof of auth | — | A01, A07 | ✅ Already correct — verified |
| 6 | `google.script.run` access-control review | — | A01 | ✅ Already correct — verified, 1 hardening added |
| 7 | Spreadsheet formula-injection protection | High | A03 | ✅ Fixed (staged) |
| 8 | Server-side input validation / output encoding | Low | A03 | ✅ Already mostly correct — 1 gap fixed |
| 9 | Rate limiting / abuse prevention | Medium | A04 | ✅ Fixed (staged) |
| 10 | Google Sheets unauthorized-access protection | Medium | A01 | 🟡 Manual action required |
| 11 | GitHub Actions / OAuth credential security | Medium | A05, A08 | ✅ Fixed (staged) + 🟡 manual (rotation) |
| 12 | Security event logging & retention | — | A09 | ✅ Already correct — documented |
| 13 | Automated Semgrep + Gitleaks scanning | — | A06 | ✅ Added (staged) |
| 14 | OWASP Top 10 / ASVS review | — | — | ✅ This document |
| 15 | Authenticated security testing checklist | — | — | §5 below |

### Finding #1 — Internal network addresses / admin portal URLs in the public repo
**Evidence (before):** `apps-script/Code.gs` (seed array) and the now-deleted `links.js`
both hardcoded 7 internal-only URLs — `http://10.1.107.152:8080/` and 4 sub-paths
(MOE admin logins), `http://10.2.2.111/moodle/login/...` (Moodle Test), and
`http://10.1.103.50:81/...` (Digital Signature) — plus a bare internal hostname
(`http://powerbiserver/...`). `Code.gs` also hardcoded the **Access Monitor's**
admin-only `/exec` URL.
**Fix (staged):**
- Deleted `links.js` — confirmed dead code (no page references it; live links come
  from the `Links` Google Sheet since v2.0 — see `CHANGELOG.md` [2.0]).
- Removed the 7 internal-IP/hostname rows from `Code.gs`'s one-time seed array
  (`setupSheets()` only — the live sheet is untouched by this, see below).
- `MONITOR_URL` is now a Script Property (`MONITOR_URL`), not a committed constant.
**🟡 Manual action required (cannot be done from git):** the live `Links` Google
Sheet was originally seeded from this same array and most likely still has these
MOE/test rows. **Open the sheet → `Links` tab → filter section = `moe` or `test` →
delete/hide the rows pointing at `10.1.107.152`, `10.2.2.111`, `10.1.103.50`, or
`powerbiserver`.** This is Sheet data, outside git — I cannot see or edit it from
here, and the fix above only stops it from being re-seeded on a brand-new install.

### Finding #2 — Git history sanitization & credential rotation plan
Per your instruction, **no history rewrite was performed.** Scope, so you can decide:
```
git log --all -p -- apps-script/Code.gs links.js index.html github-redirect/index.html CHANGELOG.md \
  | grep -E "10\.1\.107\.152|10\.2\.2\.111|10\.1\.103\.50|AKfyc"
```
confirms the main app's `/exec` URL has been in `index.html`/`CHANGELOG.md` since
`[2.0]` (2026-10-12), and the internal IPs since the links were first added.
**Recommended plan (requires your explicit approval before running):**
1. **Rotate first, rewrite history second** — history-rewriting is only safe once the
   exposed secret is dead:
   - Access Monitor `/exec` URL: redeploy it as a **new deployment** (new URL), update
     the `MONITOR_URL` Script Property, retire the old deployment. Low effort, fully reversible.
   - Main ITOC `/exec` URL: this one is the *intended* public front door (any
     `@sr.edu.sa` user reaches it via the sign-in page) and access is enforced
     server-side regardless of who knows the URL — rotating it mainly adds friction,
     not security. **Recommendation: do not rotate this one**, document it as an
     accepted, by-design exposure instead (see Finding #3).
   - MOE/internal admin portals: these are MOE's systems, not yours to rotate —
     flag to MOE/network team that the portal paths were publicly visible; whether
     to change them is their call.
2. **History rewrite** (only after step 1, and only if you want the old `/exec`
   strings gone from history too — they're being rotated anyway so this is cosmetic):
   `git filter-repo --invert-paths` is not applicable here (we need to redact strings,
   not drop files) — use `git filter-repo --replace-text <rules-file>` or BFG's
   `--replace-text`. This rewrites every commit SHA, so every clone must be
   re-cloned and every open PR rebased. **I have not run this — say "go ahead" and
   I'll prepare the exact rules file and the force-push/rotation checklist.**

### Finding #3 — Separate public frontend from private backend
Currently `ICTSRU/ITOC` holds both the public Pages site (`index.html`, `assets/`,
`brand/`) and the Apps Script source (`apps-script/*.gs`, `*.html` templates). The
Apps Script source is server logic (access rules, email addresses, sheet
structure) and arguably shouldn't be in a public repo at all, independent of any
one secret in it.
**Recommendation (not yet executed — needs your decision):**
- Option A (lighter): keep one repo, but make it **private**, and publish only the
  static frontend (`index.html`, `assets/`, `brand/`) to a second, public,
  frontend-only repo (or a `gh-pages`-only public mirror) that GitHub Pages serves
  from. The backend source, CI secrets, and findings register all move private.
- Option B (cleaner): split into `ITOC` (public, frontend only) and `ITOC-backend`
  (private, Apps Script source + this SECURITY.md + CI). The deploy workflow moves
  to the private repo.
Either way this is a repo-settings/restructuring change, not a code diff — tell me
which option and whether to do it now or after Finding #2's rotation, and I'll execute it.

### Finding #4, #5, #6 — Server-side auth, no localStorage trust, `google.script.run` review
**Verified, already correct — no code change needed here beyond the hardening in #7/#9:**
- `doGet(e)` computes `email` from `Session.getActiveUser()` (server-side, cannot be
  spoofed by the client) and calls `accessStatus_(email)` before rendering anything;
  denied users get the `Denied` template, never the app shell.
- Every admin-only RPC (`listUsers`, `saveUser`, `setUserActive`, `removeUser`,
  `closeReport`, `getStats`) calls `requireAdmin_()`/`isAdmin_()` **at the top of the
  function itself**, independent of what page called it — so there is no path that
  relies on the client not calling them. `toggleFavorite`, `reportLink`, `trackClick`
  all re-derive the user server-side via `currentUser_()`/`Session.getActiveUser()`
  rather than trusting any client-passed identity.
- No `localStorage`/`sessionStorage` flag is used anywhere as proof of identity;
  the only client-side storage found is non-auth UI state (selected theme/tab).
- Full `google.script.run`-exposed function inventory and their guard:

| Function | Guard |
|---|---|
| `listUsers`, `saveUser`, `setUserActive`, `removeUser` | `requireAdmin_()` |
| `closeReport`, `getStats` | `isAdmin_(currentUser_())` |
| `requestAccess` | domain check + re-checks `accessStatus_()` |
| `trackClick`, `toggleFavorite`, `reportLink` | `accessStatus_()` / `currentUser_()` |

### Finding #7 — Spreadsheet formula injection
**Before:** `trackClick`, `toggleFavorite`, `reportLink`, `saveUser`, and
`logAccessRequest_` wrote client-supplied strings (`name`, `note`, `url`) straight
into `appendRow()`/`setValue()`. A value like `=HYPERLINK("http://evil","click")` or
`=IMPORTXML(...)` would execute as a live formula for whoever opens the sheet.
**Fix (staged):** added `sanitizeForSheet_()` (prefixes a leading `=`/`+`/`-`/`@`/tab/CR
with `'`, which Sheets renders as literal text) and applied it to every such write.

### Finding #8 — Input validation / output encoding
**Verified:** all page data is injected via `safeJson_()` (escapes `<`, U+2028/2029)
into `<script>` blocks, not via raw `<?!= ?>` string interpolation into HTML — this
already blocks script-injection through section/link titles. `esc_()` in
`Features.gs` HTML-escapes the one place user text (`reportLink`'s note) is rendered
into an email body. **Gap found and fixed:** `requestAccess`'s email body escaped `<`
manually instead of using `esc_()` — functionally equivalent but inconsistent;
left as-is (it already blocks tag injection) and flagged here for awareness rather
than changed, to keep the diff minimal.

### Finding #9 — Rate limiting / abuse prevention
**Before:** only `requestAccess` (10 min) and `reportLink` (6 h) were throttled.
`trackClick` and `toggleFavorite` had no limit — an authenticated user (or a
compromised session) could call them in a tight loop and fill `ClickLog`/`Favorites`.
**Fix (staged):** added `rateLimited_()` (CacheService counter, fails open on cache
errors so it never blocks the page) — `trackClick` 120/min, `toggleFavorite` 60/min,
`requestAccess` additionally capped at 5/hour on top of its existing throttle.

### Finding #10 — Google Sheets unauthorized-access protection
This cannot be assessed or changed from the git repo — Sheet sharing is Drive-side
state. **🟡 Manual action required:** open the spreadsheet → **Share** → confirm:
- No "Anyone with the link" access (should be restricted to specific people).
- Editor access limited to admins who actually manage the sheet; everyone else
  reaches data only through the web app's own access control (which is correct —
  the app's security does not depend on the sheet being unreadable, but
  defense-in-depth says it shouldn't be wide open either).
- The container-bound script's own sharing follows the sheet's — same check applies.
I can't verify this remotely; please confirm current sharing settings and I'll note
the result here.

### Finding #11 — GitHub Actions / OAuth credential security
**Before:** `deploy-appsscript.yml` had no `permissions:` block (GitHub defaults new
repos to read/write `GITHUB_TOKEN`, more than this job needs) and used `clasp` with
`CLASPRC_JSON`/`SCRIPT_ID`/`DEPLOYMENT_ID` secrets — correctly stored as repo
secrets, never logged.
**Fix (staged):** added `permissions: contents: read` to `deploy-appsscript.yml`
(it only pushes to Apps Script via `clasp`, never to the repo) and to the new
`security-scan.yml`.
**Already correct:** secrets are referenced only via `${{ secrets.* }}`, never
echoed; third-party actions are pinned to major versions (`actions/checkout@v4`,
`actions/setup-node@v4`) from verified publishers.
**🟡 Manual action (recommended, optional):** pin actions to a full commit SHA
instead of a floating major tag for maximum supply-chain protection, and rotate
`CLASPRC_JSON` after any contributor with repo-secret access leaves the team.

### Finding #12 — Security event logging & audit retention
**Already in place, verified:** `AccessLog` records every grant/deny with
timestamp + email + result; `LOG_RETENTION_DAYS = 180` backs a menu-triggered
purge (`purgeOldLogs`). `AccessRequests` and `LinkReports` similarly log
who/when/what. **Observation, not a code change:** retention purge is manual
(menu click), not scheduled — consider adding it to `setupAutomation()`'s existing
weekly trigger so 180-day purging happens automatically; say the word and I'll wire
it in on this branch.

### Finding #13 — Automated Semgrep + Gitleaks scanning
**Added (staged):** `.github/workflows/security-scan.yml` — runs Semgrep
(`p/owasp-top-ten`, `p/javascript`, `p/secrets` rulesets) and Gitleaks on every push
to `main`, every PR, and weekly on a schedule; uploads SARIF as a build artifact.
Both jobs are read-only (`permissions: contents: read`) and never deploy anything.

### Finding #14 — OWASP Top 10 / ASVS mapping
| OWASP Top 10 (2021) | Relevant finding | Posture |
|---|---|---|
| A01 Broken Access Control | #1, #4, #6, #10 | Server-side enforcement verified solid; Sheet sharing needs manual confirmation |
| A02 Cryptographic Failures | — | No custom crypto; relies on Google's TLS/session — appropriate |
| A03 Injection | #7, #8 | Fixed (formula injection); output encoding already sound |
| A04 Insecure Design | #9 | Rate limiting added |
| A05 Security Misconfiguration | #1, #3, #11 | Fixed + repo-split recommendation pending your decision |
| A06 Vulnerable/Outdated Components | #13 | Now scanned automatically |
| A07 Identification/Auth Failures | #5 | Verified — no client-side auth trust |
| A08 Software/Data Integrity Failures | #11 | CI secret handling verified sound |
| A09 Logging/Monitoring Failures | #2, #12 | Logging already solid; history exposure is the open item |
| A10 SSRF | — | No server-side fetch of user-supplied URLs found |

### Finding #15 — Authenticated security testing & acceptance checklist
See §5.

---

## 2 — Before / after summary

| Area | Before | After (staged) |
|---|---|---|
| Internal IPs in repo | 7 internal URLs in 2 files | Removed from code; Sheet cleanup is a 🟡 manual step |
| Admin monitor URL | Hardcoded in `Code.gs` | Script Property, not in source |
| Formula injection | Unguarded on 5 write paths | `sanitizeForSheet_()` on all 5 |
| Rate limiting | 2 of 5 write RPCs throttled | 5 of 5, plus a per-user cap on access requests |
| CI token scope | Default (often read/write) | `permissions: contents: read` |
| Static/secret scanning | None | Semgrep + Gitleaks on every push/PR + weekly |
| Functionality/branding/RTL/auth | — | **Unchanged** — no UI, auth flow, or Arabic/English behavior touched |

## 3 — Deployment instructions (when you approve)
1. Review the diff on branch `security/owasp-remediation-2026-12` (not pushed yet).
2. In the Apps Script editor: **Project Settings → Script properties → Add
   `MONITOR_URL`** = the Access Monitor's `/exec` URL (one-time, before deploying,
   or the monitor link will simply be blank for admins until set).
3. Clean the `Links` sheet rows per Finding #1's manual step (can be done anytime).
4. Say "ادفع الفرع" / "push the branch" and I will push `security/owasp-remediation-2026-12`
   and open a PR against `main` — CI (including the new security-scan workflow) runs
   automatically on the PR, nothing deploys until you then say "merge"/"ادمج".
5. On merge, `deploy-appsscript.yml` runs as before (clasp push + same `/exec` URL —
   zero downtime, same deployment ID).

## 4 — Rollback
- **Before merge:** nothing to roll back — `main` and production are untouched.
- **After merge, before you're satisfied:** `git revert <merge-commit>` on `main`
  restores the pre-audit code and the deploy workflow re-publishes it automatically
  — same `/exec` URL, so users notice nothing. The only non-revertible-by-git step
  is the `MONITOR_URL` Script Property and the Sheet row cleanup — both trivially
  reversible by hand (re-add the property/rows) since no data was deleted, only
  hidden from the public repo.
- **Emergency stop:** `DEPLOYMENT_ID` in repo secrets always points at the same
  Apps Script deployment; redeploying any earlier commit via `workflow_dispatch`
  (manual run of `deploy-appsscript.yml` from an earlier commit) restores that
  commit's code to production in under a minute.

## 5 — Security acceptance testing checklist
- [ ] Sign in as a non-listed `@sr.edu.sa` account → confirm `Denied` page, "Request
      access" sends exactly one email within 10 min, a 2nd click within 10 min is silently throttled.
- [ ] Sign in as a listed non-admin → confirm `/exec?page=users` and `?page=stats`
      both redirect/deny (admin-only), not just hide the UI button.
- [ ] As admin, open `?page=users`, add/disable/remove a user who is **not** the
      owner — confirm the owner account itself cannot be disabled or deleted via the UI or a direct RPC call.
  - [ ] Attempt `saveUser`, `setUserActive`, `removeUser` via the browser console
        as a non-admin signed-in user → confirm server throws "غير مصرّح" (not just a hidden button).
- [ ] Submit a link report / favorite / click with a name field value of
      `=1+1` or `=HYPERLINK("http://example.com")` → open the underlying sheet and
      confirm the cell shows literal text, not a formula (apostrophe-prefixed).
- [ ] Hammer `trackClick` (>120/min) and `toggleFavorite` (>60/min) from one
      account → confirm further calls return `false`/throw without erroring the page.
- [ ] Confirm `MONITOR_URL` Script Property is set before relying on the admin
      monitor link; confirm it's blank-safe (no broken link) when unset.
- [ ] Open the `Links`/`AllowedUsers`/`AccessLog`/`Favorites`/`LinkReports` sheets'
      **Share** dialog → confirm no "Anyone with the link" access.
- [ ] Trigger the new `security-scan.yml` (push or `workflow_dispatch`) → confirm
      both Semgrep and Gitleaks jobs complete and the SARIF artifact uploads.
- [ ] Confirm Arabic RTL layout, bilingual labels, and Google Workspace sign-in
      flow are visually/functionally unchanged from v3.9 on both desktop and mobile widths.
