# Rostera

Rostera takes attendance for any class at any institution. Instructors open a
session with a short code, students check in, and a location problem flags the
check-in instead of rejecting it.

Built as the final project for CS336 Database Systems.

## Live demo

https://rostera-app.westus2.cloudapp.azure.com

| Role       | Email               | Password   |
|------------|---------------------|------------|
| Instructor | `mchen@example.edu` | `password` |
| Student    | `pnair@example.edu` | `password` |

All data is fake seed data.

## Run locally

```sh
cp .env.example .env
APP_ENV=development ROSTERA_LICENSE_SKIP=true docker compose up
```

- Frontend: http://localhost:3000
- API docs: http://localhost:8000/docs

To check against the real licensing service instead of skipping it:
`docker compose --profile licensing up`.

## Layout

- `frontend/`: Next.js app ([README](frontend/README.md))
- `backend/`: FastAPI + Postgres, raw SQL ([README](backend/README.md))
- `licensing/`: licensing service, runs on its own VM
- `analytics/`: analytics views and Tableau ([README](analytics/README.md))
- `deploy/app/`: app VM compose and Caddy; deployed by `.github/workflows/deploy-app.yml` on push to `main`
