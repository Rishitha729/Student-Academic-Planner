# Student Academic Planner

A React and Express application for managing subjects, assignments, study sessions, attendance, goals, and academic progress.

## Run the microservices demo

1. Start Docker Desktop. Keep your existing `backend/.env`; if it is missing, copy `.env.example` to `.env`. Ensure it has a private, single-line `JWT_SECRET`.

2. From the project root, remove the earlier modular-monolith containers (MongoDB data is kept in its named volume):

   ```bash
   docker compose down --remove-orphans
   ```

3. Start the single-node MongoDB replica set, Redis, the seven feature services, the Nginx gateway, daily backup worker, and monitoring tools:

   ```bash
   docker compose up -d --build
   ```

   Check the running services with `docker compose ps`. To run two assignment-service copies behind Nginx, use `docker compose up -d --scale assignments=2`. View an individual service log with `docker compose logs -f assignments`.

   MongoDB is configured as a **single-node replica set** for development and evaluation; it demonstrates replica-set operation but does not provide host-level redundancy. The backup worker writes a compressed archive every 24 hours to `backups/` and keeps seven days. Backups are local and unencrypted in this student setup; keep them private and copy them to secure storage for any real deployment. Restore an archive with `mongorestore --gzip --archive=FILE --drop --uri="mongodb://localhost:27017/?replicaSet=rs0"` only after stopping the application and preserving a separate copy of current data.

   Prometheus scrapes each service's `/metrics` endpoint every 15 seconds and evaluates availability, server-error, and latency alert rules. Open Prometheus at `http://localhost:9090` to inspect targets and alerts. Open Grafana at `http://localhost:3000`; the default local demo login is `admin` / `change-this-before-sharing`. Set `GRAFANA_ADMIN_USER` and a private `GRAFANA_ADMIN_PASSWORD` in a root `.env` file before sharing the machine or exposing these ports. The provisioned **Study Planner Services** dashboard shows service availability, request rates, server errors, and latency. Alerts are visible in Prometheus; email/push delivery is not configured.

4. In a separate terminal, start the React frontend:

   ```bash
   cd Frontend
   npm install
   npm run dev
   ```

5. Open the Vite URL shown in the terminal, usually `http://localhost:5173`. The frontend sends API requests through the gateway at `http://localhost:8080`. Check individual services at `/health/auth`, `/health/subjects`, `/health/assignments`, `/health/planner`, `/health/attendance`, `/health/goals`, and `/health/progress`.

To stop the Compose services, run `docker compose down`. Your MongoDB data remains in the named Docker volume.

### CI, monitoring, and security

- The GitHub Actions workflow in `.github/workflows/ci.yml` runs frontend lint/build, backend JavaScript syntax checks, and a backend Docker image build for pushes and pull requests. A real continuous deployment stage still requires a chosen hosting provider, domain, and deployment credentials.
- Each backend service exposes a health endpoint and a Prometheus metrics endpoint. Request logs contain method, status, service, and duration, not request bodies or full URLs.
- The gateway adds browser security headers and applies an additional rate limit to authentication routes. MongoDB and Redis host ports bind to loopback for local development; backend feature routes validate JWTs and scope records to the signed-in user.
- The Privacy Policy and User Policy links are available on the sign-in/registration and signed-in screens. New registrations record acceptance. Update the administrator contact and review the policy text before publication. The policies are a student-project draft, not legal certification.
- Local Docker uses HTTP. Before public hosting, put the gateway behind HTTPS with managed certificates, configure production secrets and database access controls, secure/encrypt backups, and configure alert delivery. Do not expose the current local monitoring credentials or ports publicly.

### Password reset and Google sign-in

- **Forgot password:** choose “Forgot password?” on the sign-in screen. In local development without SMTP, the Auth service prints a one-hour reset link to its logs. In Docker/production, configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and optionally `SMTP_FROM` in `backend/.env`; if SMTP is missing, no reset link is sent or logged. `JWT_SECRET` must be a private value with at least 32 characters.
- **Google sign-in:** create a Google OAuth 2.0 Web client. New accounts must accept the User Policy and acknowledge the Privacy Policy. Add `http://localhost:5173` as an authorized JavaScript origin. Put its client ID in both `backend/.env` as `GOOGLE_CLIENT_ID=...` and `Frontend/.env.local` as `VITE_GOOGLE_CLIENT_ID=...`. Restart Docker with `docker compose up -d --build auth` and restart the Vite frontend. The sign-in button verifies the Google credential in the Auth service before creating or signing into the account.
- `.env.example` files contain placeholders only. Keep real credentials in the ignored `.env` and `.env.local` files.

### Policies and account consent

The auth screen links to the Privacy Policy and User Policy. Password and first-time Google registrations require agreement to the displayed policies; the Auth service records the accepted policy version and time. Update the policy administrator contact details for your deployment before publishing the site.

### Focus timer and website blocking

The Study Planner lets each account choose suggested sites or add custom domains. Selected domains are stored locally in that browser profile. A focus timer can be started for a scheduled session; the companion Chrome extension applies temporary rules for only those selected sites and removes them when the timer ends or is stopped. To install it for local development, follow `extension/README.md` and reload `http://localhost:5173` after loading the unpacked extension. Without the extension, the in-app timer still runs but the websites are not blocked.

### Direct local backend development

For editing a service outside Docker, start the databases with `docker compose up -d mongodb redis`, set that service's `SERVICE_NAME` and `MONGO_URI`, then run `npm run dev` inside `backend`. Create `Frontend/.env.local` with `VITE_API_URL=http://localhost:5000/api` before starting Vite.

## Application modules

- Auth service: registration, password sign-in, Google sign-in, password reset, profile updates, password changes, JWT creation
- Focus mode: user-selected website block list, per-session timer, and optional Chrome extension for temporary domain blocking
- Subjects, Assignments, Study Planner, Attendance, and Goals: separate authenticated Express services with CRUD APIs
- Progress service: calls the other services over HTTP to build the user's summary
- API Gateway and load balancer: Nginx routes each `/api/...` path to its service and balances replicas
- Redis: shared short-lived data cache and API rate-limit store
- Persistence: each service uses a separate MongoDB database on the shared MongoDB server

Each feature service runs as its own process and container and can be scaled independently. Services share a code repository and Docker image but start with a service-specific `SERVICE_NAME`, API routes, and MongoDB database.

