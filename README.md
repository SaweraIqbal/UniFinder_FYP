# UniFinder

Find universities, campuses, programs and hostels in Pakistan.
React (Vite) frontend, Node.js/Express backend, MySQL database.

## Quick start

See [SETUP.md](SETUP.md) for the database and `.env` setup.

```bash
# from project root
npm run install:all   # installs root, client/ and server/
npm run dev           # client on :5173 + server on :5000
```

The hero videos (`client/src/assets/video3.mp4`, `video4.mp4`) are not in Git. Copy them
in before running the app.

## Project structure

```
client/                    React app (Vite)
  index.html, vite.config.js, tailwind.config.js, package.json
  src/
    app/                   App.jsx (routes), main.jsx, global styles
    features/<name>/       one folder per feature: pages/, components/, api/
                           (admin, auth, campus, campusAdmin, campusRegistration, home,
                            hostel, landing, profile, search, university, universityAdmin)
    shared/                code used by several features
      api/client.js        API base URL (VITE_API_URL) + shared fetch helpers
      components/          Navbar, footer, Layout, ProtectedRoute, maps, ...
      data/ utils/
    assets/                images (and the local-only videos)

server/                    Express API
  server.js                entry point
  features/<name>/         routes + controllers + middleware per feature
  shared/                  db connection, schema setup, email, auth/upload middleware
  seeds/                   seeders run at startup or by hand
  scripts/                 media sync tools
  migrations/              SQL to run by hand
  data/                    seed data (JSON); Excel files stay local
  uploads/ private/        user uploads (local only, not in Git)

docs/                      requirements, status report, cleanup report
package.json               root scripts that run client + server
```

## Scripts (run from project root)

| Command | What it does |
|---|---|
| `npm run install:all` | install all dependencies |
| `npm run dev` | client + server together |
| `npm run dev:client` / `npm run dev:server` | only one side |
| `npm run build` | production build to `client/dist/` |
| `npm test` | backend unit tests |
| `npm run lint` | ESLint (client) |
| `npm run server` | start the server without nodemon |
