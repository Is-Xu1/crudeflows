# crudeflowlines.energy

**Live Site:** [https://crudeflowlines.energy](https://crudeflowlines.energy)

A minimalist 3D globe visualizing global oil & LNG maritime tanker flows, country liquids production vs. consumption balances, major producing basins, energy ports, and real-time commodity & geopolitical disruptions.

## Layers & Features

- **Oil & Gas Balances (`Total Liquids`):** Country-level choropleth toggling between **Production**, **Consumption**, and **Discrepancy** (`Production − Consumption`), backed by U.S. EIA International Data, plus **45** major producing basins and **83** energy ports/hubs with estimated daily throughput.
- **Maritime AIS & Shipping Corridors:** Global oil & LNG tanker positions (`AIS 80–89`) from Open Waters paired with **18** clickable oceanic Crude & LNG transit routes and estimated daily transit volumes.
- **News & Disruptions:** Rolling 7-day geolocated RSS + GDELT DOC 2.0 news pings with a 24-hour news cycle chart, category filters, and click-and-drag area summaries (`Select Area` or `Shift + Drag`).
- **Weather, Hydrology & Wildfires:** NOAA NWS severe alerts, NOAA NHC storms, Open-Meteo hub conditions, USGS/PEGELONLINE river gauges, and NASA FIRMS thermal anomalies.

## Architecture

- **`frontend/`**: Vite + React + TypeScript + Three.js + Tailwind CSS (deployed statically to Netlify via GitHub Actions with `VITE_STATIC_MODE=true`).
- **`backend/`**: Node.js + TypeScript + Fastify + SQLite (`news.sqlite`), offline GeoNames geocoder, and static JSON snapshot exporter (`npm --prefix backend run export:snapshots`).

## Running Locally

1. Copy `backend/.env.example` to `backend/.env` and add your free `DATA_GOV_API_KEY` and `NASA_FIRMS_MAP_KEY`.
2. Install dependencies:

```bash
npm --prefix backend install
npm --prefix frontend install
```

3. Start both servers (or run `run.bat` on Windows):

```bash
npm run dev:backend
npm run dev:frontend
```

## Controls

- **Drag:** Orbit globe
- **Scroll / Pinch:** Zoom in to reveal state/province borders; zoom out for country borders only
- **`Shift + Drag`** (or toggle **Select Area** / press `S`): Select a region to inspect all news within that area
- **Click Country / Port / Basin / Tanker / Route:** Inspect energy balances, throughput, or transit details
- **`Esc`:** Clear selection
