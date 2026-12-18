# ToggleNest – Initial Technical Test Report

**Source reviewed:** Uploaded `p2.zip` (ToggleNest `develop` branch)  
**Test date:** 18 December 2026  
**Scope:** Static checks and local backend smoke tests in an isolated review environment.

## Summary

The backend starts and responds to basic HTTP smoke checks. The frontend ESLint check passes. A production frontend build could not be completed because the copied dependency folder is missing the platform-specific Rolldown native binding. MongoDB connectivity and full authenticated workflows could not be confirmed in this environment.

## Results

| Check | Result | Evidence / Notes |
|---|---|---|
| Backend JavaScript syntax | PASS | `node --check` passed for all 13 backend JavaScript files. |
| Frontend ESLint | PASS | `node node_modules/eslint/bin/eslint.js .` completed with exit code 0. |
| Backend startup | PASS | Express server started and listened on port 5000. |
| API health route | PASS | `GET /api` returned HTTP 200 and `{"message":"ToggleNest API is running"}`. |
| Authentication protection | PASS (smoke check) | `GET /api/auth/me` without a token returned HTTP 401. |
| Project route protection | PASS (smoke check) | `GET /api/projects` without a token returned HTTP 401. |
| Task route protection | PASS (smoke check) | `GET /api/tasks` without a token returned HTTP 401. |
| Frontend production build | BLOCKED | Vite/Rolldown could not load its native binding from the extracted `node_modules`. This may be caused by platform-specific or incomplete dependencies in the ZIP; reinstall dependencies on the target machine and retry. |
| MongoDB connection | NOT VERIFIED | The server process started, but no successful MongoDB connection message was observed during the test window. |
| Full registration/login/project/task workflows | NOT TESTED | Requires a confirmed MongoDB connection and end-to-end browser/API testing with test accounts. |

## Important Findings

1. The API process can start even if MongoDB has not connected. The current startup code logs a connection error asynchronously but still starts listening. Verify the database connection before treating the application as fully operational.
2. The uploaded archive contains `server/.env`. The root `.gitignore` contains an `.env` ignore rule, but the environment file is present in the supplied archive. Check whether it is tracked in the Git repository. If it contains real credentials and has been pushed, remove it from version control and rotate the exposed secrets.
3. The frontend build check was blocked by a missing platform-specific Rolldown binding. On the development machine, remove and reinstall dependencies using the lockfile, then rerun `npm run build --prefix client`.
4. The project model currently defines workflow columns `To Do`, `In Progress`, `In Review`, and `Done`. Confirm that this matches the exact workflow required by the project acceptance criteria.

## Recommended Retest on the Developer Machine

From the repository root:

```bash
npm run install-all
npm run lint --prefix client
npm run build --prefix client
npm run dev
```

Then verify the following with a working MongoDB database:

- Register a new test user.
- Log in with valid credentials and reject invalid credentials.
- Create a project and confirm it persists after refresh.
- Add a project member.
- Create a task, assign it, and set priority and due date.
- Move a task across the Kanban columns and confirm persistence.
- Verify that a member cannot perform administrator-only actions.
- Verify that project/task activity is recorded where implemented.

Record actual results and screenshots after each test. Do not mark unexecuted tests as passed.

## Overall Assessment

**Status: PARTIALLY VERIFIED – NOT YET CONFIRMED FULLY WORKING.**

The backend's basic startup, health endpoint, route authentication guards, backend JavaScript syntax, and frontend lint checks passed. The frontend production build, MongoDB connectivity, and full end-to-end application behavior still need verification.
