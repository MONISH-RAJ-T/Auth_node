# AUTH Workspace

This workspace is separated into two apps:

- `backend/` - Node.js + Express auth API
- `frontend/` - React (Vite) test UI for all auth endpoints

## Run Backend

```bash
cd backend
npm install
npm start
```

Backend default URL: `http://localhost:5000`

Health check: `http://localhost:5000/health`

## Run Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend default URL: `http://localhost:5173`

The frontend is preconfigured to proxy `/api` and `/health` requests to the backend (`http://localhost:5000`).

## Endpoint Docs

See `AUTH_ENDPOINTS.md` for payload and response examples.
