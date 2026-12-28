# Changelog — ITOC Index

## [4.8] — 2026-12-28 — Simplified header
### Removed
- The descriptive paragraph under the page title ("نقطة وصول موحدة لجميع الأنظمة الجامعية...").
- The stats chip row under it (links / sections / internal-network / up-down counts).

## [4.7] — 2026-12-28 — Collapse toggle on every section, collapsed by default
### Added
- The collapse/expand chevron (introduced in v4.6 for "الأكثر استخدامًا") now appears on every section, including "مفضلتي" (My favourites) and all category sections — except "أدوات وتطبيقات ITOC", which always stays open with no toggle.
### Changed
- Default state for a section with no saved preference yet is now **collapsed**; a section a user has explicitly opened or closed keeps that choice, remembered per browser.
- Searching always opens a section that has matching results, even if it was collapsed; clearing the search restores that section's own saved state.

## [4.6] — 2026-12-28 — Collapsible "Most used" section
### Added
- A small chevron toggle next to the "الأكثر استخدامًا" (Most used) section's card count — click to collapse/expand it.
- Purely personal and temporary: state is remembered per browser (`localStorage`), not written to the sheet, so it doesn't affect other users and can always be re-opened from the same device.

## [4.5] — 2026-12-27 — Taller uniform cards so titles aren't cut off
### Changed
- The uniform card height from 4.4 goes from 64px to 80px, and the Arabic title no longer truncates with an ellipsis on one line — it wraps up to two full lines (still the same fixed height everywhere). Only a title too long even for two lines still ellipses as a last resort.
- The smaller English subtitle still truncates to one line with an ellipsis, as before.

## [4.4] — 2026-12-27 — Uniform card size everywhere
### Changed
- Every card is now a fixed 64px tall (the size the design already used as its normal/largest card), applied globally — not just stretched to match the tallest card in its own row, but identical across every row, section and view (flat, grouped, favourites, most-used).
- Titles that would have wrapped to a second line or overflowed now truncate with an ellipsis (both the Arabic name and the English name) instead of growing the card.

## [4.3] — 2026-12-27 — Glowing frame for favorited cards
### Added
- Favoriting a card (the ⭐ button already in every card) now also gives that card a glowing blue frame, in every place it's rendered (its section, the grouped view, and the "My favourites" row). The glow is a persistent state, not a transient animation — it stays until the card is unfavorited.
- Pure front-end change (CSS + the existing `syncFavs()` sync function) — no new backend endpoint, since favoriting was already tracked and persisted per user.

## [4.2] — 2026-12-24 — Drag-to-reorder in grouped view too
### Changed
- The drag handle (added in 4.1) now also works in the grouped view, scoped to the card-group being dragged within (e.g. one category's "ops" sub-group) — still never across groups or sections.
- An admin's drag in grouped view still saves to the real section's `Links!order` (the sheet only knows real `section_id`s); cards outside the dragged sub-group keep their existing order.
- Personal (localStorage) order is now kept per exact view context — a section's own order in flat view, and each sub-group's order separately in grouped view — so the two views can be personalized independently.

## [4.1] — 2026-12-24 — Drag-to-reorder cards
### Added
- Drag handle (grip icon) on every card, in the flat (non-grouped) view only, scoped to reordering within the same section/category — dragging across sections is not supported.
- Two layers of ordering:
  - **Admin drag** → saved to `Links!order` (a new column, created automatically on first use) via the new `saveLinkOrder_()` endpoint — becomes the default order every user sees.
  - **Any user's drag** (admin included) → saved locally in that browser (`localStorage`), personalizing their own view on top of the current default, on that device only.
- `getData_()` now sorts each section's links by `order` (missing/blank sorts last, original sheet order otherwise unchanged — nothing moves until someone drags a card).
### Fixed
- `FAVICON_URL` now points at the new `assets/icons/icon-192.png` (was still pointing at the old flat `itoc-logo.png`, left over from the v4.0 favicon change).

## [4.0] — 2026-12-17 — ITOC favicon / app icon
### Added
- Dedicated ITOC icon set (`assets/icons/`): `favicon.ico` + 16/32/48px favicons (no wordmark, for legibility at tiny sizes), 128/192/512px app icons and an iOS `apple-touch-icon` (with the "ITOC" wordmark), plus editable SVG sources and a `site.webmanifest`. Design: navy→teal gradient squircle (ITOC brand colors) with a 2×2 index grid and a highlighted network-node accent.
- Wired the new icon set into the login landing pages (`index.html`, `github-redirect/index.html`) via `<link rel="icon">` / `apple-touch-icon` / `manifest` tags, replacing the single flat `itoc-logo.png` favicon.
- Wired a base64-embedded favicon into the main Apps Script hub page (`apps-script/Index.html`), consistent with how the other logos are embedded there.
- Mirrored `assets/icons/` under `github-redirect/assets/` so the GitHub Pages redirect page resolves the same icons.

## [3.10] — 2026-12-02 — Security remediation (staged, not yet deployed)
### Security
- **Finding #1** — removed `links.js` (dead code, unreferenced by any page — live links are served from the `Links` sheet since v2.0) and 7 hardcoded internal-network/admin-portal entries (MOE ×5, Moodle Test, Digital Signature, Power BI Server) from `Code.gs`'s one-time seed array. These never appeared on the live page (seed data only) but were readable by anyone with repo access.
- **Finding #1** — the Access Monitor's admin-only `/exec` URL is no longer a hardcoded constant; it is read from a Script Property (`MONITOR_URL`) set once per deployment.
- **Finding #7** — added `sanitizeForSheet_()` (formula-injection guard) and applied it to every `appendRow()`/`setValue()` call that writes client-supplied text (`trackClick`, `toggleFavorite`, `reportLink`, `saveUser`, `requestAccess`).
- **Finding #9** — added `rateLimited_()` (CacheService-backed) and applied per-user limits to `trackClick` (120/min), `toggleFavorite` (60/min) and `requestAccess` (5/hour), in addition to the existing 10-minute/6-hour throttles.
- Redacted the historical plaintext web-app URL in this file's `[2.0]` entry (see SECURITY.md for the git-history scope).
- See `SECURITY.md` for the full findings register, before/after comparison, deployment & rollback plan, and acceptance checklist. **This version is staged on branch `security/owasp-remediation-2026-12` — not merged to `main` and not deployed.**

## [3.9] — 2026-11-17
### Added
- **Request access** on the "not on the access list" screen — a university account (@sr.edu.sa) that is blocked can now press **اطلب صلاحية الدخول · Request access**; the owner (m.elmahdy@sr.edu.sa) receives an email with the requester's address, time, and a link to the user-management page, and the request is logged to an `AccessRequests` sheet. Repeated presses are throttled to one email per 10 minutes, and the screen confirms "تم إرسال طلبك إلى مدير المنصة".

## [3.8] — 2026-11-15
### Changed
- **User management page now uses the Cairo font** (loaded from Google Fonts) to match the index and statistics pages; it previously fell back to a system font.

## [3.7] — 2026-11-15
### Added
- **Platform Access Monitor button** (admins only) in the top bar and side menu — opens the ITOC Access Monitor web app (aggregated sign-in logs across all platforms) in a new tab.

## [3.6] — 2026-11-15
### Added
- **User management page** (`?page=users`, admins only) — list, add, edit, enable/disable, and delete entries in the `AllowedUsers` access list from a branded RTL page; the owner is protected and can never be demoted, disabled, or removed. Server functions `listUsers`/`saveUser`/`setUserActive`/`removeUser` re-check admin on every call and clear the access caches.
- **Sign-out button** in the top bar and side menu — returns to the branded ITOC sign-in screen by opening the landing page with `#sso-off`, which now clears both the shared SSO flag (`itoc_sso`) and the per-device "skip this screen" preference (`itoc_skip_intro`) for a complete sign-out.
### Changed
- Version raised to 3.6 (shown in the footer and on the new page).

## [3.5] — 2026-11-12
### Added
- **Single sign-on with ITOC platforms** — links from the index to `ictsru.github.io` carry `#itoc`, so each platform's landing page opens the app directly instead of showing its sign-in screen (shared 30-day flag `itoc_sso`; `#login` shows the screen, `#sso-off` clears it).
### Changed
- Version number is now raised with **every** deployed change so the footer always identifies the running build. 3.5 also covers the changes shipped after 3.4 was first deployed: grouped-view toggle, inlined header/footer brand styles, government links menu.

## [3.4] — 2026-11-11
### Fixed
- **Header & footer now render inside Apps Script** — the SRU Brand Kit CSS (tech-network header background + footer layout) is **inlined** in the page; Apps Script's sandbox does not load external `<link>` stylesheets from non-Google domains, which had made the hero title invisible and the footer logo oversized. External brand links are kept but are a no-op there.
### Added
- **New section «روابط مفيدة» / Useful Links** (teal) with eight starter government references (DGA · NCA · NELC · SDAIA · CST · MCIT · ETEC · Etimad) — edit freely in the `Sections` / `Links` sheets.
- **عرض مجمّع (Grouped view)** — زر تبديل في الشريط العلوي (و`?view=grouped`) يعرض أدوات ITOC في 7 أقسام مصنّفة (تشغيل · بنية تحتية · مهام · حوكمة · موارد بشرية · خدمات · معرفة) دون تغيير البيانات؛ يُحفظ الاختيار لكل جهاز. عمود `group` اختياري في `Links` لضبط التصنيف يدويًا.
- **CI auto-deploy** — `.github/workflows/deploy-appsscript.yml` (clasp) + `apps-script/appsscript.json`. A push to `apps-script/**` on main runs `clasp push` + `clasp deploy -i $DEPLOYMENT_ID` (same web-app URL). Secrets: `CLASPRC_JSON`, `SCRIPT_ID`, `DEPLOYMENT_ID`.

## [3.3] — 2026-10-24
### Changed
- **SRU Brand Kit v1.0 applied** — 40px logos in the white brand bar, animated «SRU Tech Background · Network» on the header band, and the unified branded footer (support box + ITOC badge). Files are linked from `https://ictsru.github.io/brand/`; the page keeps its own purple if the kit is unreachable.

## [3.2] — 2026-10-15
### Added
- **Two name columns in `Links`:** `name` (Arabic) + `name_en` (English); every button shows two lines (Arabic on top, English below).
- New **`Names.gs`** with the Arabic/English names and the menu **ترقية الجداول إلى v3.2** (inserts `name_en`, fills both columns, highlights missing ones).

## [3.1] — 2026-10-15
### Added (10 enhancements)
- Personal favourites ⭐ (`Favorites`) · «جديد» auto-expiry (`added_on`, 14 days) · broken-link reports 🚩 (`LinkReports` + e-mail) · announcements bar (`Announcements`) · dark mode · English interface (AR/EN) · admin statistics page (`?page=stats`) · weekly e-mail report (Sun 08:00) · service status 🟢🔴 (15-min check, `ServiceStatus`) · weekly broken-link check.
- New files **`Features.gs`**, **`Stats.html`**. `Code.gs`: `doGet(e)` routing, automation menu, `onEdit` stamps `added_on`.

## [2.6] — 2026-10-14
### Changed
- **Shared logos replaced with the official files** in `assets/` — the single source for every ICTD/ITOC platform (Brand Kit, SRU Voice, and future apps):
  - `sru-logo.png` — official Sulaiman Alrajhi University logo, now with a transparent background (827×136).
  - `ictd-logo.png` — official ICTD logo (400×148, transparent).
  - `itoc-logo.png` — official ITOC wordmark, sharper (640×237, transparent).
- File names unchanged, so every form and platform that links to `https://ictsru.github.io/ITOC/assets/…` picks up the new logos automatically.
- `Code.gs`: version number only.

## [2.5] — 2026-10-12
### Fixed
- setupAccessList wrote e-mails after the 300 pre-made checkbox rows (row 302+), so the list looked empty. It now writes from row 2, compacts any rows misplaced by the previous version back to the top, and keeps every existing entry and its active state.

## [2.4] — 2026-10-12
### Added
- Default access list (`DEFAULT_ALLOWED`, 13 ICTD accounts incl. the CIO) — menu ITOC → "إعداد قائمة المصرّح لهم" adds any that are missing; existing rows and their active/inactive state are kept.
### Changed
- `Code.gs` only.

## [2.3] — 2026-10-12
### Added
- **Access list:** only active e-mails in the new sheet tab `AllowedUsers` (email, name, role, active, notes) can open the index; `OWNER_EMAILS` (m.elmahdy@sr.edu.sa) is always allowed.
- Menu ITOC → "إعداد قائمة المصرّح لهم (AllowedUsers)" creates the tab and adds the owner.
- Editing the sheet applies immediately (cache cleared on edit); otherwise within 2 minutes.
- Not-listed accounts see "الوصول مقيّد" with their e-mail; logged as `غير مدرج` in AccessLog.
- `ACCESS_MODE = 'DOMAIN'` returns to v2.2 behaviour (any @sr.edu.sa account).
### Changed
- `Code.gs` and `Denied.html` only. GitHub landing page unchanged (v2.1).

## [2.2] — 2026-10-12
### Added
- **Access log:** every sign-in is recorded in a new sheet `AccessLog` (created automatically on first visit): timestamp, date, time (Asia/Riyadh), day, e-mail, result (دخول / مرفوض), app version.
- Repeated opens by the same user within 30 minutes count as one entry (`LOG_DEDUP_MINUTES`; set 0 to log every open).
- ITOC menu: "ملخص سجل الدخول (30 يومًا)" (visits, unique users, top 10) and "حذف سجلات الدخول القديمة" (older than 180 days, `LOG_RETENTION_DAYS`).
- Logging never blocks the page if the sheet write fails.
### Changed
- Only `apps-script/Code.gs` changed; GitHub landing page unchanged (v2.1).

## [2.1] — 2026-10-12
### Added
- ITOC sign-in landing page on GitHub (`ictsru.github.io/ITOC`): explains that access is with the university e-mail (@sr.edu.sa), then the "تسجيل الدخول بحساب الجامعة" button opens Google sign-in.
- Official header band (SRU / ICTD logos), 3-step guidance, bilingual note.
- Optional "تخطَّ هذه الشاشة في المرات القادمة" checkbox (per browser); open `ictsru.github.io/ITOC/#login` to show the screen again.
### Changed
- Landing page no longer redirects automatically to Google.
- `APP_VERSION` in Code.gs → 2.1 (footer of the index page).

## [2.0] — 2026-10-12
### Changed (major)
- Page moved from public GitHub Pages to a **Google Apps Script Web App** restricted to Google Workspace accounts on **sr.edu.sa** (Google sign-in with university e-mail and password).
- Server-side check: the page is rendered only for `@sr.edu.sa` accounts; others see an "access restricted" page.
- Links now live in a **Google Sheet** (`Sections`, `Links`) instead of `links.js` — add/edit/hide a link by editing a row; no GitHub commit or new version needed.
- Signed-in user e-mail shown in the top bar.
- Web app URL: [redacted 2026-12 — see SECURITY.md §2 for the history-sanitization/rotation plan; this value is still readable in older commits]
- GitHub repository now holds only a redirect page (`github-redirect/`, URL configured) — `links.js` and internal URLs removed from the public repo.
### Added
- `ITOC` menu in the sheet: one-click setup that creates and fills both sheets with all 66 links (v1.8 content), cache refresh, show web-app URL.
- `hidden` checkbox to hide a link temporarily without deleting it; section dropdown on each link row.
- 10-minute data cache for speed, cleared automatically on any sheet edit.
### Unchanged
- Design, sections, search, keyboard shortcuts, internal-network badges, "جديد" badge.

## [1.8] — 2026-10-12
- Added "منصة الفعاليات" (https://ictsru.github.io/Event/index.html). Total links: 66.
## [1.7] — 2026-10-07
- Added ICTD Policies (https://ictsru.github.io/Policy/).
## [1.6] — 2026-10-06
- Task Manager link → https://ictsru.github.io/ittask/.
## [1.5] — 2026-10-05
- ITOC Tools subtitle updated.
## [1.4] — 2026-10-05
- Added Daily Check (https://ictsru.github.io/daily/).
## [1.3] — 2026-09-30
- Added SOP (https://ictsru.github.io/SOP).
## [1.2] — 2026-09-29
- Smaller ITOC logo.
## [1.1] — 2026-09-29
- Removed "ITOC —" prefix from the heading.
## [1.0] — 2026-09-29
- First release: 62 links in 8 sections from SRU Systems & Services Links v1.2.
