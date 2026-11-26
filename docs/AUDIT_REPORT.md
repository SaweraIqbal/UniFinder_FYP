# Audit report — branch `refactor/codebase-cleanup`

Second full pass over client, server, the API contract between them, database queries and
security. Rules followed: no UI changes, no new features, no library swaps, same API URLs
and response shapes, `.env`/secrets untouched, nothing deleted with low confidence.

## How it was tested

Unlike the first pass, this time the app was **run for real**:

- MariaDB loaded with the project's own dump (`docs/requirements/uni_finder (9).sql`,
  38 tables), server started against it, all startup schema/seed steps ran.
- **API smoke test:** every `GET` route (76) was called with real IDs and a token for the
  right role. Result: 66 OK, 5 × 400 (missing query params, expected), 4 × 404 (test IDs
  with no file attached, expected), **1 × 500** (see "Needs manual check" #4).
  Results are identical before and after this pass's changes.
- **Write flows checked:** login, student signup, student profile read, preferences save.
- **UI check:** all 19 main pages loaded in headless Chrome as the matching role (public,
  student, university, campus, hostel, admin). Every page rendered, with **no JavaScript
  errors** after the fixes. The only console errors were external images blocked by the
  test sandbox (unsplash/picsum).
- **Contract check:** all 156 frontend API calls match a backend route (0 broken URLs).
- `npm run build` ✓, `npm test` 14/14 ✓.

## Fixed in this pass (3 commits)

| # | Severity | Problem | Fix |
|---|---|---|---|
| 1 | **Critical (security)** | `PUT /api/university/account`, `POST /api/university/profile`, `POST /api/account/:uid/avatar` took the user id from the request body or URL. **Any logged-in university user could change any other user's name, email or password, including the super admin's.** This was confirmed on the test DB: the admin's name was changed using a university token. | These routes now return `403` unless the id is the logged-in user's own id. Editing your own account works exactly as before (re-tested). |
| 2 | **High (crash)** | Campus registration status page used `timerIcon` without importing it. **Every campus in "pending" status got a blank page** (`ReferenceError: timerIcon is not defined`, reproduced in the browser). | Import the existing `assets/timer.png`. `StatusCard` already supports image icons. The page now renders. |
| 3 | Low | Landing page passed `onShowAdvancedFilters={() => setShowAdvancedFilters(true)}`, and that setter doesn't exist on that page. `SearchBar` never reads the prop, so it never crashed. | Removed the dead prop. |
| 4 | Cleanup | 52 exported functions/constants nothing imports (old API helpers for removed screens, unused UI parts in `universityAdmin/components/ui.jsx`, unused profile helpers), 8 unused top-level helpers in `homepage.jsx`, `ListingSections.jsx` and others, and the imports they left behind. | Removed. Each was checked with whole-project search (no `import *` anywhere, so no hidden use). |
| 5 | Tooling | ESLint flagged `module`/`process` in `vite.config.js`/`tailwind.config.js` as undefined. | Node globals for `*.config.js`. ESLint went from 113 to 103 problems, now with **0 `no-undef` errors**. |

## Needs manual check (not changed: would change behaviour or needs a team decision)

### Security — fix these before any real deployment

1. **Super admin password is reset to `Admin@123` on every server start.**
   `server/seeds/seedAdmin.js` updates the existing admin's password each boot and prints
   it to the console. Anyone who reads the code can log in as admin on any copy of the app.
   *Fix:* create the admin only if missing, and never overwrite the password.
2. **JWT secret falls back to `"secretkey"`** (`shared/middleware/authMiddleware.js`,
   `features/auth/controllers/authController.js`). If `JWT_SECRET` is missing from `.env`,
   anyone can forge a token for any role. *Fix:* refuse to start without `JWT_SECRET`.
3. **`POST /api/university/documents` has no login check** and saves documents for whatever
   `user_uid` is sent. The frontend (`UniversityDocuments.jsx`) doesn't send a token, so
   the fix needs both sides: add `verifyToken` and send `authHeaders()`.
4. **Old campus-request routes are broken:** `POST /api/campus/request`,
   `GET /api/campus/requests/owner/:ownerUid`, `PUT /api/campus/requests/:id/approve|reject`
   use the `campus_verification` table, which no longer exists (500 error). The frontend
   no longer calls them. They have also had no login check. *Recommend:* delete these
   4 routes and their handlers in `campusVerificationController.js`.
5. **Public endpoints that return other users' data by id:**
   `GET /api/university/account/:uid` (name, email, role of any user),
   `GET /api/university/verification/:uid`. Add login + "own id only" checks, together
   with the frontend calls.
6. **57 error responses send `err.message` to the browser** (`{ message: "DB error", error: err.message }`).
   This leaks table and column names. Log it on the server and send a generic message instead.
7. `cors()` allows every origin, and `/api/auth/login` has no rate limit. For production,
   restrict CORS to `CLIENT_URL` and add a login rate limit.
8. 17 private hostel uploads are committed in `server/private_uploads/hostels/` (from the
   first report).

### Performance — for the `perf/app-optimization` branch

9. `GET /api/campuses` returns all 42 campuses with every column: **310 KB** in one
   response. Add pagination or select only the list columns.
10. The search indexes in `server/migrations/001_program_search_indexes.sql` are **not**
    in the database (checked). Run that file once.
11. The main JS bundle is still 1.6 MB, so code-split the routes.

### Code quality

12. 30 backend routes are never called by the current frontend (list below). Some may be
    used by tools or planned features. Medium/low confidence, so they were kept.
    `/api/auth/Student_profile` (POST, GET, PUT), `/api/admin/dashboard`, `/api/student/dashboard`,
    `PATCH /api/campus-registrations/:id/status`, `/api/seed`, `/api/sync-hec`, `/api/health`,
    `/api/university/verification/confirm/:token`, `/api/university/invitation/:token` (GET, POST, both email links),
    `POST /api/admin/verifications/:id/request-information`, campus hostel photo routes (3),
    `/api/hostels/:id/completion`, `POST /api/hostels`, hostel rooms routes (4),
    hostel listing routes (2), `DELETE /api/hostels/:id/photos/:photoId`, hostel documents routes (3),
    `POST /api/student/upload`, `POST /api/student/upload/avatar`.
    (The email-link routes are opened from emails, so they *are* used.)
13. 103 ESLint findings left in `client/`: 39 × `set-state-in-effect`, 27 unused local
    variables inside components, 14 component-file export warnings, 11 × `react-hooks/refs`.
    Each one needs reading in context.
14. Seeding `hec_universities.xlsx` fails on any PC without the local Excel files, and it
    logs a stack trace on every start. It's harmless, but noisy.
