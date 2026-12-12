# MatsyaMitra

A responsive coastal briefing and boat companion built with React, TypeScript, Vite, and Leaflet.

## Run locally

Requires Node.js 18 or later.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. Create a production build with `npm run build` and preview it with `npm run preview`.

## Help desk

The local help desk answers from current Open-Meteo model conditions, catch records stored in this browser, boat details, and feed availability. It does not use an external AI service.

## Data sources and privacy

- With browser permission on HTTPS or localhost, the closest harbour in the app's catalogue is selected by straight-line distance. The catalogue covers selected Indian fishing harbours, not every landing centre. A manual selector is also available; Karwar is the default until a harbour is selected. Device coordinates stay in the browser, and model requests use the selected harbour's coordinates.
- Open-Meteo supplies harbour-specific weather and marine-model values, refreshed every 15 minutes. Marine values have limited coastal accuracy and are not suitable for navigation. Failed feeds show unavailable readings rather than sample data.
- The official INCOIS High Wave/Swell Surge bulletin feed is checked every five minutes while the app is open and visible, and when the tab becomes visible again. Advisories match the selected harbour's coastal district and may apply only to stretches named in the bulletin. No advisory listed is not an all-clear. IMD warnings, official fishing zones, and live landing-centre prices are not integrated.
- Catch, revenue, and expense records must be entered by the fisherman. Daily/monthly summaries and Insights are calculated from those records only.
- The map uses OpenStreetMap tiles and an approximate marker for the selected harbour. It is not navigation guidance.
- Boat registration details are saved in this browser's local storage and are not sent to a server.
- Catch records are also saved in this browser's local storage and are not sent to a server.
- Alerts are in-app only; push notifications, SMS delivery, and a voice hotline are not connected.
- Check current official alerts and local harbour guidance before departure.

Run tracker and coastal feed tests with `npm test`.
