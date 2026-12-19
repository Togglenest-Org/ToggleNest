[Uploading README.md…]()
# ToggleNest -- Team Task and Workflow Management Platform

ToggleNest is a collaborative project and task management web
application. It gives teams a shared workspace to organize projects,
manage team membership, assign tasks, and track work through a
Kanban-style workflow.

> **Repository branch:**
> [`develop`](https://github.com/Togglenest-Org/ToggleNest/tree/develop)\
> **Project code:** `PRD-WEB-2026-104`\
> **SRS version:** `1.2`

## Contents

-   [Project Overview](#project-overview)
-   [Features in This Codebase](#features-in-this-codebase)
-   [Technology Stack](#technology-stack)
-   [Application Structure](#application-structure)
-   [Prerequisites](#prerequisites)
-   [Getting Started](#getting-started)
-   [Environment Configuration](#environment-configuration)
-   [Available Scripts](#available-scripts)
-   [API Overview](#api-overview)
-   [Data Models](#data-models)
-   [Authorization](#authorization)
-   [Testing and Verification](#testing-and-verification)
-   [Screenshots](#screenshots)
-   [Security Notes](#security-notes)
-   [Contributing](#contributing)
-   [Project Information](#project-information)

## Project Overview

ToggleNest is built to help teams coordinate work in one place. Users
can create or join projects, organize tasks, assign work to project
members, and monitor progress. The application uses a React frontend and
an Express/Node.js REST API backed by MongoDB.

## Features in This Codebase

The following capabilities are represented in the supplied `develop`
branch source:

### Authentication and user profiles

-   User registration and login.
-   JWT-based authenticated sessions.
-   Password hashing with bcrypt.
-   Current-user profile retrieval and profile updates.
-   Forgot-password and reset-password API flow.
-   Administrator-only user listing and global role updates.

### Projects and teams

-   Create, list, view, update, and delete projects.
-   Add members to a project.
-   Assign project-level member roles (`lead` or `member`).
-   Archive and restore projects.
-   Store project descriptions, start dates, target end dates, and
    sprint information.
-   Project health and activity-history endpoints.

### Tasks and workflow

-   Create, list, update, and delete tasks.
-   Assign tasks to one or more project members.
-   Set task priority and due date.
-   Organize tasks by workflow column.
-   Support task completion and reopening.
-   Support task tags, checklists, and sprint association in the data
    model.
-   Drag and drop tasks on the frontend Kanban board using
    `@hello-pangea/dnd`.

### Dashboard and workspace UI

-   Dashboard components for project health and activity.
-   Project, task, team, board, profile, and settings pages.
-   Protected routes for authenticated application pages.
-   Light/dark theme context and responsive page components.

**Implementation note:** The project model's default columns currently
include `To Do`, `In Progress`, `In Review`, and `Done`. The SRS
acceptance workflow may require only `To-Do`, `In Progress`, and `Done`;
confirm the final column labels and behavior against the acceptance
criteria before submission. A feature appearing in the source code does
not by itself establish that it has passed end-to-end testing.

## Technology Stack

  Area                       Technologies
  -------------------------- ----------------------------------------------------
  Frontend                   React 19, Vite
  Routing                    React Router
  Styling                    Tailwind CSS 4 and CSS
  UI and interactions        Lucide React, Framer Motion
  Drag and drop              `@hello-pangea/dnd`
  HTTP requests              Axios
  Frontend state             React Context; Zustand is included as a dependency
  Backend                    Node.js, Express 5
  Database                   MongoDB with Mongoose
  Authentication             JSON Web Token (`jsonwebtoken`)
  Password hashing           `bcryptjs`
  Middleware/configuration   CORS, dotenv
  Development tools          Nodemon, ESLint, Git, GitHub

## Application Structure

The repository is organized into a frontend (`client`) and backend
(`server`):

``` text
ToggleNest/
├── client/
│   ├── public/
│   └── src/
│       ├── components/
│       │   ├── board/
│       │   ├── dashboard/
│       │   ├── layout/
│       │   ├── organization/
│       │   └── ui/
│       ├── context/
│       ├── data/
│       ├── lib/
│       ├── pages/
│       │   ├── auth/
│       │   ├── board/
│       │   ├── dashboard/
│       │   ├── kanban/
│       │   ├── marketing/
│       │   ├── organization/
│       │   ├── profile/
│       │   ├── projects/
│       │   └── tasks/
│       ├── routes/
│       └── services/
├── server/
│   ├── src/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   └── utils/
│   └── server.js
├── package.json
└── README.md
```

## Prerequisites

Install the following before running the application:

-   [Node.js](https://nodejs.org/) (a current LTS release is
    recommended)
-   npm (included with Node.js)
-   [MongoDB](https://www.mongodb.com/) local installation or a MongoDB
    Atlas database
-   Git

## Getting Started

### 1. Clone the repository

``` bash
git clone https://github.com/Togglenest-Org/ToggleNest.git
cd ToggleNest
git checkout develop
```

### 2. Install dependencies

From the repository root:

``` bash
npm run install-all
```

This installs the root, backend, and frontend dependencies.

If you prefer to install each part separately:

``` bash
npm install
npm install --prefix server
npm install --prefix client
```

### 3. Configure the backend environment

Create a `.env` file inside the `server` directory. Use the variable
names below and supply your own values:

``` env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/togglenest
JWT_SECRET=replace_with_a_long_random_secret
CLIENT_URL=http://localhost:5173
```

For MongoDB Atlas, use your own Atlas connection string as `MONGO_URI`.
Do not paste database credentials or secret values into this README or
commit them to Git.

### 4. Configure the frontend API URL (optional)

The frontend defaults to:

``` text
http://localhost:5000/api
```

If your backend uses a different address, create `client/.env` and set:

``` env
VITE_API_URL=http://localhost:5000/api
```

Vite exposes variables prefixed with `VITE_` to browser code. Do not put
secrets in frontend environment variables.

### 5. Start the application

From the repository root, run both the backend and frontend development
servers:

``` bash
npm run dev
```

The root script starts the backend and Vite frontend concurrently.

Default local addresses:

-   Frontend: `http://localhost:5173`
-   Backend API: `http://localhost:5000`
-   API health/check route: `http://localhost:5000/api`

You can also start each server in a separate terminal:

``` bash
npm run dev --prefix server
```

``` bash
npm run dev --prefix client
```

Open the frontend address shown by Vite in your browser.

## Available Scripts

### Root scripts

  -----------------------------------------------------------------------
  Command                             Purpose
  ----------------------------------- -----------------------------------
  `npm run dev`                       Starts backend and frontend
                                      concurrently

  `npm run install-all`               Installs root, server, and client
                                      dependencies

  `npm run server`                    Starts the backend development
                                      script

  `npm run client`                    Starts the frontend development
                                      server
  -----------------------------------------------------------------------

### Client scripts

Run from `client/`, or use `npm run <script> --prefix client`.

  Command             Purpose
  ------------------- -------------------------------------
  `npm run dev`       Starts Vite development server
  `npm run build`     Creates a production frontend build
  `npm run preview`   Previews the production build
  `npm run lint`      Runs ESLint

### Server scripts

Run from `server/`, or use `npm run <script> --prefix server`.

  Command         Purpose
  --------------- -----------------------------
  `npm run dev`   Starts the API with Nodemon
  `npm start`     Starts the API with Node.js

## API Overview

The backend API is mounted under `/api`. Protected endpoints require an
access token in the request header:

``` http
Authorization: Bearer <JWT_TOKEN>
```

### Authentication -- `/api/auth`

  -----------------------------------------------------------------------------------------
  Method            Endpoint                            Purpose           Access
  ----------------- ----------------------------------- ----------------- -----------------
  POST              `/api/auth/register`                Register a user   Public

  POST              `/api/auth/login`                   Log in            Public

  POST              `/api/auth/forgot-password`         Generate a        Public
                                                        password-reset    
                                                        token/link        

  POST              `/api/auth/reset-password/:token`   Reset password    Public
                                                        using token       

  GET               `/api/auth/me`                      Get current user  Authenticated

  PUT               `/api/auth/profile`                 Update current    Authenticated
                                                        user profile      

  GET               `/api/auth/users`                   List users        Global admin

  PATCH             `/api/auth/users/:userId/role`      Update a user's   Global admin
                                                        global role       
  -----------------------------------------------------------------------------------------

### Projects -- `/api/projects`

All project routes require authentication.

  ------------------------------------------------------------------------------------------------
  Method            Endpoint                                   Purpose           Access rule
  ----------------- ------------------------------------------ ----------------- -----------------
  GET               `/api/projects`                            List projects     Project
                                                               available to the  visibility
                                                               user              

  POST              `/api/projects`                            Create a project  Global admin or
                                                                                 manager

  GET               `/api/projects/:id`                        Get project       Project owner,
                                                               details           lead, member, or
                                                                                 global admin

  PUT               `/api/projects/:id`                        Update a project  Project owner,
                                                                                 lead, or global
                                                                                 admin

  DELETE            `/api/projects/:id`                        Delete a project  Project owner or
                                                                                 global admin

  PATCH             `/api/projects/:id/archive`                Archive or        Project owner or
                                                               restore a project global admin

  GET               `/api/projects/:id/health`                 Get project       Project owner,
                                                               health            lead, member, or
                                                               information       global admin

  GET               `/api/projects/:id/activity`               Get project       Project owner,
                                                               activity history  lead, member, or
                                                                                 global admin

  POST              `/api/projects/:id/members`                Add a project     Project owner,
                                                               member            lead, or global
                                                                                 admin

  PATCH             `/api/projects/:id/members/:userId/role`   Change a project  Project owner or
                                                               member's role     global admin
  ------------------------------------------------------------------------------------------------

### Tasks -- `/api/tasks`

All task routes require authentication. Project membership and task
permissions are checked in the task controller.

  -----------------------------------------------------------------------
  Method                  Endpoint                Purpose
  ----------------------- ----------------------- -----------------------
  GET                     `/api/tasks`            Get the authenticated
                                                  user's task backlog

  POST                    `/api/tasks`            Create a task

  GET                     `/api/tasks/:id`        Get tasks for the
                                                  project identified by
                                                  `:id`

  PATCH                   `/api/tasks/:id`        Update a task

  DELETE                  `/api/tasks/:id`        Delete a task
  -----------------------------------------------------------------------

For exact request bodies, validation rules, and response examples,
consult the corresponding route and controller files in `server/src/`.

## Data Models

The Mongoose models currently include:

-   **User** -- name, email, hashed password, global role (`admin`,
    `manager`, or `member`), avatar, password-reset fields, and
    timestamps.
-   **Project** -- title, description, owner, members, project-level
    member roles, workflow columns, start/target dates, sprints, archive
    state, and timestamps.
-   **Task** -- title, description, project, workflow column, sprint,
    assignees, priority, due date, completion information, tags,
    checklists, and timestamps.
-   **ActivityLog** -- project, actor, action, target type/ID, summary,
    metadata, and timestamps.

## Authorization

The backend uses JWT authentication middleware and role checks.

-   Global roles are `admin`, `manager`, and `member`.
-   Project roles include `owner`, `lead`, and `member`.
-   Project routes apply project-level access checks.
-   Global user-role management is restricted to administrators.
-   Task operations check project membership and the acting user's
    permissions.

The backend is the authority for access control; hiding a button in the
frontend is not a substitute for server-side authorization.

## Testing and Verification

The supplied package manifests define frontend lint/build commands and
backend start commands. They do **not** currently define a dedicated
automated test script.

Recommended manual verification before release:

1.  Register a new account and log in.
2.  Try invalid login credentials and confirm an appropriate error is
    shown.
3.  Retrieve and update the authenticated user's profile.
4.  Create a project as an allowed role.
5.  Add a user to a project and verify the project role.
6.  Create a task and assign it to valid project members.
7.  Move a task between Kanban columns and reload the page to verify
    persistence.
8.  Verify that unauthorized users cannot access restricted project or
    administration actions.
9.  Update task completion and verify the activity history.
10. Test archived project behavior and restoration.

Run the frontend checks:

``` bash
npm run lint --prefix client
npm run build --prefix client
```

Record actual test outcomes (Pass/Fail), environment details, defects,
and retest results in your project testing report. Do not mark a test as
passed until it has been run.

## Screenshots

Add genuine screenshots from the running application to
`docs/screenshots/` and link them here. Suggested screenshots:

-   Login page
-   Registration page
-   Dashboard
-   Projects page
-   Kanban board
-   Team/member management
-   Project activity panel

Example Markdown image link (update the path to match the screenshot
filename):

``` markdown
![ToggleNest dashboard](docs/screenshots/dashboard.png)
```

## Security Notes

-   Keep `server/.env` and `client/.env` out of version control.
-   Use a strong, unique `JWT_SECRET`.
-   Use a restricted database account for deployed environments.
-   Configure CORS for the intended frontend origin before deployment.
-   Never publish passwords, tokens, database connection strings, or
    private user data.
-   The password-reset implementation currently logs a reset URL on the
    server and exposes a development reset URL/token only outside
    production; configure a secure email delivery provider before
    relying on password-reset emails in production.

## Contributing

1.  Create a feature branch from `develop`.
2.  Make a focused change.
3.  Verify the relevant frontend/backend behavior.
4.  Commit meaningful changes with descriptive messages.
5.  Push the branch and open a pull request for review.

Example:

``` bash
git checkout develop
git pull origin develop
git checkout -b feature/your-feature
# Make and verify your changes
git add .
git commit -m "Describe the implemented change"
git push origin feature/your-feature
```

Keep commits attributable to the work actually performed. Do not commit
generated dependency folders, environment files, credentials, or
unrelated changes.

## Project Information

  Field             Details
  ----------------- ----------------------------------------------
  Project           ToggleNest
  Description       Team Task and Workflow Management Platform
  Project code      PRD-WEB-2026-104
  SRS version       1.2
  Repository        https://github.com/Togglenest-Org/ToggleNest
  Branch reviewed   `develop`

------------------------------------------------------------------------

**ToggleNest -- Organize Work. Track Progress. Collaborate Better.**
