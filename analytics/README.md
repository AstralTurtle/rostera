# Attendance analytics (Tableau)

The analytics dashboard is a paid add-on (#11). Tableau Desktop reads
read-only views in the attendance database; the course page links to the
published dashboard.

## How it fits together

- **Views:** migration `000002_analytics_views` adds an `analytics` schema:

  | View | One row per | Use it for |
  |---|---|---|
  | `attendance_fact` | student per closed session | almost every chart (`attended` is 0/1, so its average is the attendance rate) |
  | `session_summary` | closed session | rate over time |
  | `student_summary` | student per class | who's falling behind |
  | `class_summary` | class | headline numbers |

  Only closed sessions count. Rate = (present + flagged) / all records.
- **Access:** the `analytics_reader` role can read these views and nothing
  else (no emails, no password hashes, no raw tables). It works only while the
  license includes the analytics add-on: the API checks this at startup and
  turns access on or off (`backend/src/backend/services/analytics_access.py`).
- **Course page:** instructors and TAs see an **Analytics** card when
  `NEXT_PUBLIC_ANALYTICS_URL` is set. With the add-on it links to the dashboard;
  without it, it says the plan doesn't include analytics.

## Local setup

Run everything from the repo root.

### 1. Start the app with the database port open

```bash
docker compose -f docker-compose.yml -f docker-compose.analytics.yml up --build
```

`docker-compose.analytics.yml` publishes the database on `127.0.0.1:5434`
(this computer only). The normal `docker compose up` doesn't open it.

### 2. Use the premium demo school

Analytics is a premium add-on, so it's off unless the institution's
subscription includes it. `analytics/demo-licenses.sql` adds two demo schools:

| Institution | License key | Plan | Analytics |
|---|---|---|---|
| Demo State University | `DEMO-PREMIUM-KEY` | Premium + analytics add-on | yes |
| Demo Community College | `DEMO-STANDARD-KEY` | Standard | no |

Load them once (in a second terminal; safe to run again):

```bash
docker compose exec -T licensing-db psql -U license_app -d licensing -v ON_ERROR_STOP=1 < analytics/demo-licenses.sql
```

Each deployment serves one institution, picked by `ROSTERA_LICENSE_KEY`. In
`.env`, set the premium key (and, optionally, the school's name for the header):

```bash
ROSTERA_LICENSE_KEY=DEMO-PREMIUM-KEY
NEXT_PUBLIC_INSTITUTION_NAME=Demo State University
```

Then restart so the API re-checks the license (and the frontend picks up the name):

```bash
docker compose -f docker-compose.yml -f docker-compose.analytics.yml up -d --build backend frontend
```

Now every instructor in the demo, e.g. `mchen@example.edu` / `password`, is a
professor at Demo State University and sees the Analytics card. To show what a
school without the add-on gets, switch the key to `DEMO-STANDARD-KEY` and
restart the same way.

### 3. Load the demo data (optional, recommended)

The seed has only one closed session. The demo data adds 12 students and ten
weeks of sessions per class, so the charts have something to show. Load it once:

```bash
docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 --single-transaction' < backend/db/04_demo_analytics.sql
```

To remove it, reset the database with `docker compose down -v`.

### 4. Create the Tableau login

```bash
backend/scripts/tableau-login.sh
```

It asks for a password (at least 12 characters) and creates a `tableau` login
that can read only the analytics views. Run it again to change the password.

### 5. Connect Tableau Desktop

1. Install the PostgreSQL driver once: in Tableau's driver download page,
   choose **PostgreSQL** and follow the Mac steps (copy the `.jar` into
   `~/Library/Tableau/Drivers`). Restart Tableau.
2. **Connect → To a Server → PostgreSQL**:
   - Server: `localhost`, Port: `5434`
   - Database: `app`
   - Authentication: Username and Password; Username: `tableau`, and your password
   - Require SSL: off (local only)
3. Under **Schema**, choose `analytics` and drag `attendance_fact` onto the canvas.

If Tableau says permission denied for schema analytics, the add-on is off:
check that `.env` uses `DEMO-PREMIUM-KEY` and restart the backend (step 2).

## The dashboard

`analytics/rostera-attendance.twb` already has the finished dashboard and the
connection settings above (no data, no password). Open it in Tableau Desktop
and sign in as `tableau` when asked; you don't need to rebuild anything.

Everything comes from `attendance_fact`:

- **Headline tiles:** overall attendance, sessions held, unique students,
  flagged check-ins.
- **Attendance by class:** a present / flagged / absent donut per class.
- **Attendance over time:** the rate per session, one line per class.
- **Absence heatmap:** missed sessions per student per month, lowest attendance
  first, with an **At risk** pill for students below the threshold.
- **Flagged check-ins:** who was flagged, when, and why.

Controls: **Through** (count sessions up to a date; **All sessions** includes
every closed session, even ones closed today), **Class** and **At risk below**
for the heatmap, and **Show** (all students or only those at risk).

## Live demo

This is the version to show live: it reads the database directly, so a change
made in the app appears in the dashboard after a refresh. (The Tableau Public
copy is a snapshot.)

**Before the demo**, on the demo computer, do steps 1–5 of Local setup once:
start the app with the analytics file, use `DEMO-PREMIUM-KEY`, load the demo
data, create the `tableau` login. Then:

1. Open `analytics/rostera-attendance.twb` in Tableau Desktop and sign in as
   `tableau`.
2. Check the **Through** control says **All sessions**.
3. In a browser, log in at http://localhost:3000 as `mchen@example.edu` /
   `password` and open **CSC 336**.

**During the demo:**

1. Walk through the dashboard: change **Class**, **At risk below** and
   **Through** to show the charts react.
2. In the app, click **Start session** on CSC 336, then close it straight away
   without anyone checking in. That's a new closed session where every
   student was absent.
3. Back in Tableau, click **Data → Refresh All Data Sources** (or press F5).
   **Sessions held** goes up by one, the CSC 336 line drops on today's date,
   and more students may turn up as **At risk**.
4. On the course page, **Open dashboard** shows how an instructor reaches the
   published copy.

The demo session stays in the database. To start fresh afterwards, reset with
`docker compose down -v` and repeat the setup.

## Publishing and the course page link

The course page links to a web address, so the dashboard has to be published
somewhere instructors can open it:

- **Demo:** publish to Tableau Public (**Server → Tableau Public → Save to
  Tableau Public**). Tableau Public is visible to everyone, so publish **demo
  data only, never real students**. It saves a copy of the data (an extract);
  republish to update it.
- **Real deployments:** publish to the institution's Tableau Cloud or Tableau
  Server with a live connection and their own sign-in.

Then set the address in `.env` and rebuild the frontend (it's inlined at build time):

```bash
NEXT_PUBLIC_ANALYTICS_URL=https://public.tableau.com/views/...
```

```bash
docker compose up --build frontend
```

## Production notes

- Don't publish the database port. Give Tableau a private network path (VPN,
  SSH tunnel or the hosting provider's private networking) and require SSL.
- Create one login per Tableau connection with `tableau-login.sh` or the same
  SQL; never use the app's own database user.
- After changing the add-on, restart the API so it grants or revokes access.
