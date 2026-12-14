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

- With browser permission on HTTPS or localhost, the closest harbour in the app's catalogue is selected by straight-line distance. The catalogue covers selected Indian fishing harbours, not every landing centre. A manual selector is also available; Karwar is the default until a harbour is selected. Detected coordinates stay in browser state and are not saved or sent as explicit coordinate values. The map is centered on that location, however, so OpenStreetMap and INCOIS receive map-tile requests that reveal the approximate visible area. Weather and marine-model requests use the selected harbour's coordinates.
- Open-Meteo supplies harbour-specific weather and marine-model values, refreshed every 15 minutes. Marine values have limited coastal accuracy and are not suitable for navigation. Failed feeds show unavailable readings rather than sample data.
- The official INCOIS High Wave/Swell Surge bulletin feed is checked every five minutes while the app is open and visible, and when the tab becomes visible again. Advisories match the selected harbour's coastal district and may apply only to stretches named in the bulletin. No advisory listed is not an all-clear. IMD warnings, official fishing zones, and live landing-centre prices are not integrated.
- Catch, revenue, and expense records must be entered by the fisherman. Daily/monthly summaries and Insights are calculated from those records only.
- The Today map overlays the official INCOIS PFZ advisory WMS layer (`PFZ_Automation:pfzlines`) on OpenStreetMap tiles and centers on the browser-detected location; if location permission is unavailable, it centers on the selected harbour. Open the full [official INCOIS PFZ map](https://incois.gov.in/geoportal/MFASPFZ/index.html) for its interactive controls. PFZ advisories may be time-limited or unavailable for a particular area; an unmarked area is not a safety clearance. The map is not navigation guidance.
- Boat registration details are saved in this browser's local storage and are not sent to a server. The app checks only the phone and registration-number formats; local entry data is not proof of identity or vessel ownership.
- The SOS button is hidden until the saved phone number matches `+91` followed by exactly 10 Indian mobile digits and the boat registration matches `IND-XX-N-MM-NNNN` format. This is a format check only, not confirmation that the owner or boat is real. This release has no official-record lookup or emergency receiver: it can prepare and copy SOS details and open the device dialler for India emergency number 112.
- Catch records are also saved in this browser's local storage and are not sent to a server.
- Alerts are in-app only; push notifications, SMS delivery, and a voice hotline are not connected.
- Check current official alerts and local harbour guidance before departure.

Run tracker and coastal feed tests with `npm test`.
