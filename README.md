# Metro Hospital Website — Backend

Node.js + Express API for Metro Hospital appointment requests. Bookings are stored in a local JSON file by default.

The website itself lives in a separate repository: `metro-hospital-website-front`.

## Structure

```
server.js                               # app setup: CORS, JSON parsing, routes, error handling
src/controllers/appointmentController.js  # validation + request handlers
src/routes/appointmentRoutes.js
src/middleware/errorHandler.js            # 404 + centralized errors
src/middleware/security.js                # rate limit + front-desk API key
src/models/appointmentStore.js            # storage layer (JSON file)
src/data/                                 # appointments.json is created here (git-ignored)
.env.example
```

## Setup (Windows PowerShell)

Requires Node.js 18 or newer.

```powershell
npm install
Copy-Item .env.example .env
npm start
```

You should see `Metro Hospital server running at http://localhost:5000`.
Use `npm run dev` to restart automatically when files change.

## Verify

```powershell
# Health check
Invoke-RestMethod http://localhost:5000/api/health

# Create an appointment (a future date that is not a Sunday)
$body = @{
  name          = "Test Patient"
  phone         = "9876543210"
  department    = "General Medicine"
  preferredDate = (Get-Date).AddDays(2).ToString("yyyy-MM-dd")
  timeSlot      = "Morning"
  consent       = $true
} | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/appointments -ContentType "application/json" -Body $body

# List appointments (front desk)
Invoke-RestMethod http://localhost:5000/api/appointments -Headers @{ "x-api-key" = "your-key" }
```

## API

| Method | Endpoint | Description |
| ------ | -------- | ----------- |
| GET | `/api/health` | Server status |
| POST | `/api/appointments` | Create an appointment request. Returns `201` with a reference ID such as `APT-3S9FGC` |
| PATCH | `/api/appointments/:id` | Update a request with `status` and `previousStatus`. Requires the staff key. |
| GET | `/api/appointments` | List requests, newest first. Optional `?date=YYYY-MM-DD` and `?department=` |

**POST body**

| Field | Rules |
| ----- | ----- |
| `name` | Required, 2–80 characters, letters/spaces/`.`/`'`/`-` |
| `phone` | Required, 10 digits (`+91` or a leading `0` is stripped) |
| `department` | Required, one of the five OPD departments |
| `doctor` | Optional, must be a listed doctor |
| `preferredDate` | Required, `YYYY-MM-DD`, today to 90 days ahead, not a Sunday |
| `timeSlot` | Required: `Morning`, `Afternoon` or `Evening` |
| `notes` | Optional, up to 500 characters |
| `consent` | Required, must be `true` |

Errors have the shape `{ "success": false, "message": "...", "errors": { "field": "..." } }`.

## Configuration (`.env`, never committed)

| Variable | Purpose |
| -------- | ------- |
| `PORT` | Server port (default `5000`) |
| `NODE_ENV` | `development` or `production` |
| `CORS_ORIGIN` | Comma-separated website origins allowed to call the API. Empty allows any origin in development and none in production, so **set this to the frontend's address when deploying** |
| `ADMIN_API_KEY` | Optional API credential for existing integrations using the x-api-key header. Staff use individual accounts. |
| `TRUST_PROXY` | Set to `1` when hosted behind a proxy (Render, Nginx, ...) so the booking rate limit applies per visitor |
| `DATA_FILE` | Optional custom path for the JSON store |

## Serving the frontend from this server (optional)

`server.js` serves a sibling `../frontend` folder if one exists, so placing the frontend repository next to this one lets a single `npm start` run both at `http://localhost:5000`. Without that folder the server is API-only.

## Switching to MongoDB later

All storage goes through `src/models/appointmentStore.js`, which exports `create`, `findAll` `referenceExists` and `updateStatus`. Re-implement those with a Mongoose model and connect in `server.js`; controllers and routes stay unchanged.

## Before going live

- Use HTTPS and set `NODE_ENV=production`, `CORS_ORIGIN` and `ADMIN_API_KEY`.
- Behind a reverse proxy (including Render), set `TRUST_PROXY=1` so rate limiting sees real visitor IPs.
- The JSON file store suits a single server with modest traffic; many hosting platforms wipe local files on restart, so move to a database before relying on it.
