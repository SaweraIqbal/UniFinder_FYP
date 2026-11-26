# Cleanup report — branch `refactor/codebase-cleanup`

Base branch: `interm` (commit `cfd36e6`). Goal: remove dead code, duplicates and unused
dependencies, and finish the move to feature folders, **without changing what the app does**.

## Before / after

| | `interm` | this branch |
|---|---|---|
| Files in repo | 417 | 280 |
| JS/JSX files | 320 | 206 |
| Lines of JS/JSX | 77,582 | 52,869 |
| Root dependencies (prod / dev) | 21 / 14 | 8 / 13 |
| ESLint problems | 354 | 113 (client only, see below) |
| Backend tests | pass | pass (14/14) |
| Frontend production build | OK | OK |
| Main JS bundle | 1,637 KB (427 KB gzip) | 1,637 KB (426 KB gzip) |

The bundle size barely changes because the removed files were never imported, so Vite
was not bundling them. Shrinking the bundle (code splitting, lazy routes) is the next
step: a separate performance branch.

## Commits

1. **Remove dead code, duplicate legacy files and scratch folders** (136 files, -32.5k lines)
   - Old copies left after the move to `features/`: `src/components/**`, `src/pages/**`,
     `src/App.jsx`, `src/features/university/pages/{hostel,superAdmin,campusAdmin,universityAdmin}/**`,
     backend `controllers/`, `routes/`, `utils/`, and duplicate files in `shared/utils/`
     and `shared/middleware/`. Many of these imported files that no longer exist
     (`config/db.js`, `middleware/authMiddleware.js`), so they could not run anyway.
   - Empty files: `authRedirect.js`, `authRedirect.test.js`, `landing/components/Reviews.jsx`
   - Unused `features/auth/studentModel.js` (Mongoose model; the app uses MySQL)
   - `delete files/` (already marked for deletion), `_refactor_tools/`, root `scripts/`
     (one-off seed generators, also copied in `delete files/`), `vibe_images/`,
     `university logins.png`, two broken `(2).gitignore` files
   - `controllers/hostel_controller/hostelCompleteness.test.js` moved next to the live
     `features/hostel/hostelCompleteness.js` (still passes)
2. **Finish the feature-folder structure and use one API base URL**
   - `src/components/profile/**` → `src/features/profile/components/**`
   - `src/api/studentProfile.js` → `src/features/profile/api/`
   - `src/config/profileRequirements.js` → `src/features/profile/config/`
   - `src/components/hostel/PublicHostelsSection.jsx` → `src/features/hostel/components/`
   - `src/data/*` → `src/shared/data/`; `index.css`, `App.css` → `src/app/styles/`
   - Old `src/api/client.js` merged into `src/shared/api/client.js` (one API client)
   - `http://localhost:5000` was hardcoded in 11 frontend files. They now use `API` from
     the shared client. **Same default**, but `VITE_API_URL` now works everywhere, which
     you need when the backend runs on another PC or server.
   - Backend: `seeds/studentProfileSchema.js` → `shared/` (it's schema setup, not a seed);
     duplicate `seeds/hostelSchema.js` removed (server uses `shared/hostelSchema.js`);
     `scripts/degree_map.json` → `src/backend/data/`; `migrations/` → `src/backend/migrations/`
   - `src/requirement_doc/` (PDFs + 13 MB SQL dump) and `PROJECT_STATUS_REPORT.md` → `docs/`
3. **Remove unused dependencies and unused imports**
   - Root `package.json`: removed backend-only packages (express, mysql2, multer,
     nodemailer, jsonwebtoken, bcryptjs, cors, dotenv, uuid, nanoid), unused mongoose,
     express-async-handler, react-leaflet, @tailwindcss/postcss. The backend has its own
     `src/backend/package.json`, which is what `SETUP.md` tells you to install.
   - Backend: removed unused `nanoid`; `nodemon` moved to devDependencies
   - Removed `seeds/import_i14_programs.js`: it uses `require()` inside an ES-module
     package, so it could not run
   - Removed 47 unused imports in 35 files
   - `npm run server` now starts from `src/backend` (same as `npm run dev:backend`)
   - Added `npm test` (root and backend); ESLint now uses Node globals for backend files

4. **Split into `client/` and `server/`**
   - Frontend (`src/`, `index.html`, Vite/Tailwind/ESLint config, Dockerfile, nginx.conf)
     → `client/`
   - Backend (`src/backend`) → `server/`. It is no longer inside the frontend `src/`, so
     Tailwind stops scanning it and the frontend Docker image no longer copies it.
   - New small root `package.json` with `install:all`, `dev`, `dev:client`, `dev:server`,
     `build`, `test`, `lint`, `server`
   - `docker-compose.yml`: mounts `./client` and `./server`. The frontend container now
     runs `npm start`, so the backend no longer starts twice.
   - `.gitignore`, `SETUP.md`, README and `server/shared/paths.js` updated for the new paths

5. **Uploaded files still open after the folder move**
   - `hostel_documents.file_path` and `applications.loe_path` /
     `university_verification.loe_path` store the **full disk path** of the file (e.g.
     `C:\...\src\backend\private_uploads\hostels\abc.pdf`). After moving to
     `server/`, or using the database on another PC, those paths point nowhere.
   - New helper `resolveStoredFile()` in `server/shared/paths.js` tries the stored path
     first, then looks for the same file name in the right folder. Used by the hostel
     document download and the authorization-letter viewer. No database changes needed.
   - Everything else in the database stores URL paths like `/uploads/...`, which are
     relative to the server and unaffected. Code paths are built from `server/shared/paths.js`,
     so they follow the folder automatically.

(Paths in sections 1 to 3 are the ones that were in use at that commit, before the split.)

## How it was checked

- Built an import graph from every entry point (`src/app/main.jsx`, `src/backend/server.js`,
  all `seeds/*.js` and `scripts/*.mjs`) and confirmed every remaining file is reachable
  and every import resolves
- `npm run build` passes after each commit
- `npm test`: 14/14 backend tests pass
- Backend starts and mounts all routes (`Server running on port 5000`)
- Files loaded by path at runtime (JSON/Excel via `fs`/`require`) were searched for
  separately. That's how `degree_map.json` was caught and kept.

## Needs manual check (not changed)

These are existing issues found during the review. They were left alone because fixing
them changes behaviour:

1. **The app does not build on a fresh clone.** `landing.jsx` and `homepage.jsx` import
   `video3.mp4` and `video4.mp4`, but `*.mp4` is in `.gitignore`. Copy both videos into
   `client/src/assets/` on every new PC, or host them and use a URL.
2. **Possible crash on the landing page:** `client/src/features/landing/pages/landing.jsx` calls `setShowAdvancedFilters`,
   which is never defined. ESLint also reports `timerIcon` as undefined.
3. **Private uploads are committed:** 17 files in `server/private_uploads/hostels/`
   (hostel images and PDFs) are in Git even though `.gitignore` says never commit them.
   If any are ID documents, remove them from the repo and its history.
4. `SETUP.md` mentions `scripts/migrate.sql` and `scripts/build_program_catalog.py`, but
   neither exists on `interm`.
5. Remaining ESLint issues in `client/` (113): mostly `react-hooks/set-state-in-effect` (39),
   unused local variables (27) and component-file export warnings (14). Each one
   needs a human decision, so they're not auto-fixed.
6. The server has no ESLint setup yet. The old config linted it with browser rules,
   which was wrong. Add `server/eslint.config.js` with Node globals if you want it linted.

## After pulling this branch (every developer, once)

1. Move your local, untracked files to the new places:
   - `src/backend/.env` → `server/.env`
   - `src/backend/uploads/`, `src/backend/private/`, `src/backend/backups/` → `server/`
   - Excel files in `src/backend/data/` → `server/data/`
   - root `.env` (if you have `VITE_` variables) → `client/.env`
   - `src/assets/video3.mp4`, `video4.mp4` → `client/src/assets/`
2. Delete the old `node_modules` folders (root and `src/backend`), then from the project root:

```bash
npm run install:all
npm run dev
```
