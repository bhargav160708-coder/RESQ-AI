# RESQ AI

A responsive disaster management dashboard built with React and Vite. The interface includes a Command Center, an interactive Leaflet map centered on Chennai with simulated incident markers and a flood-zone overlay, recent detection activity, a mission upload workflow, and a response planning panel. The five-agent panel is explicitly simulated demo status; it is not an autonomous workflow.

All sample incident information is labelled SIMULATED DEMO DATA. The map uses OpenStreetMap tiles and includes category filters, marker details, zoom controls, and a legend. The Gemini-powered AI Analysis page sends one selected mission image to the server only after the user starts analysis. Five coordinated roles use that result: Gemini vision, evidence-based damage assessment, metadata-only geospatial review, transparent rule-based prioritisation, and evidence-linked resource recommendations. This is not a set of five independent Gemini calls. Confidence is model-reported and uncalibrated.

The Mission Upload page accepts JPG, JPEG, PNG, WEBP, MP4, and MOV files with local previews and mission detail validation. Images over 4 MB are rejected before analysis; the API independently enforces the same limit and verifies image signatures. Submissions are kept in in-memory application state for the current browser session. Only JPEG, PNG, and WEBP images can be analyzed.

Each uploaded file can carry its own optional UAV metadata JSON, allowing multiple sources/capture times in a mission without reusing one image's coordinates for another. Metadata can include a capture timestamp, GNSS latitude/longitude/altitude, camera yaw/pitch/roll, and a complete set of camera intrinsics. An optional WGS84 GeoJSON FeatureCollection can be imported with road LineStrings and critical-facility Points; imported layers are separately labelled on the map. Where both capture GNSS and facility points exist, the app reports Haversine straight-line distance only. It does not project visual findings to ground coordinates, claim positional accuracy, or infer route safety/accessibility. GeoJSON exports therefore contain only a supplied UAV capture point (or an empty FeatureCollection); CSV exports retain findings and mark their locations unavailable.

The command-center map markers, flood overlay, counts, and sample activity remain explicitly simulated demo data. They are separate from submitted missions and Gemini findings.

## Development

Install dependencies and start the local development server:

```sh
npm install
npm run dev
```

Create a production build:

```sh
npm run build
```

Run ESLint:

```sh
npm run lint
```

Run the automated unit and UI tests:

```sh
npm test
```

## Gemini image analysis

The Vercel Function at `api/analyze.js` reads `GEMINI_API_KEY` only on the server. Optionally set `GEMINI_MODEL` to choose another Gemini vision-capable model; the default is `gemini-2.5-flash`. Never use a `VITE_` prefix for either variable.

For local function testing, add the variables to the existing `.env.local` file without committing it:

```env
GEMINI_API_KEY=your-key
GEMINI_MODEL=gemini-2.5-flash
```

The regular Vite workflow remains available with `npm run dev`, but Vite alone does not run Vercel Functions. To test the complete app and `/api/analyze` locally:

1. Install the Vercel CLI if needed: `npm install --global vercel`.
2. From the project directory, run `vercel dev`.
3. If prompted, sign in and link the local directory to a Vercel project. This starts local development only; it does not deploy.
4. Open the local URL printed by the CLI, create and submit a mission with a JPEG, PNG, or WEBP image no larger than 4 MB, then open **AI Analysis**, choose the image, and click **Start Analysis**.

The API accepts one multipart `image` file and one optional `metadata` field, checks request and image size, declared MIME type, image signature, and metadata ranges, and validates Gemini's structured JSON before returning it. No API key is sent to the browser. The image is transmitted to Gemini for assessment when analysis is requested.
