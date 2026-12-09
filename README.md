# Monitoring the Situation

A minimalist 3D globe web app for visualizing and understanding global news within the last 7 days — highlighting where stories originate, regional summaries, and direct source links.

## Architecture

- **`frontend/`**: Vite + React + TypeScript + Three.js + Tailwind CSS
  - Matte dark-gray 3D WebGL globe (`GlobeCanvas.tsx`)
  - Zoom-aware LOD boundaries: country borders when zoomed out, smooth fade-in of global state/province (`admin-1`) borders when zoomed in
  - Rolling 7-day news pings scaled by importance and shaded by recency
  - Click-and-drag region selection (`Select Area` mode or `Shift + Drag` anytime) drawing a geodesic bounding box directly on the globe surface
  - Side briefing drawer (`RegionNewsPanel.tsx`) displaying regional summaries, category breakdowns, locations, and external source links
- **`backend/`**: Node.js + TypeScript + Fastify
  - `src/routes/`: `/api/health`, `/api/news`, `/api/news/region-summary`, `/api/news/:id`, `/api/sources`
  - `src/services/`: 7-day rolling window enforcement, antimeridian-aware spatial filtering, regional summary synthesis
  - `src/repositories/`: `NewsRepository` interface + seeded `InMemoryNewsRepository`
  - `src/ingestion/`: `ScraperAdapter`, `ScraperRegistry`, and `IngestionPipeline` contracts ready for future scrapers (no scrapers implemented yet)

## Running Locally

Install dependencies (already installed if scaffolded in this workspace):

```bash
npm --prefix backend install
npm --prefix frontend install
```

Start the backend API (`http://localhost:3001`):

```bash
npm run dev:backend
```

Start the frontend dev server (`http://localhost:5173`, proxies `/api` to `:3001`):

```bash
npm run dev:frontend
```

## Controls

- **Drag**: Orbit globe
- **Scroll / Pinch**: Zoom in to reveal state/province borders; zoom out for country borders only
- **`Shift + Drag`** (or toggle **Select Area** / press `S`): Click and drag on the globe to inspect all news within that area
- **Click Ping**: Inspect an individual report and center the globe on its location
- **`Esc`**: Clear selection
