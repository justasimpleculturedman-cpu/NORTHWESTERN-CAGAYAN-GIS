# Northwestern Cagayan GIS

Crime map of six municipalities in northwestern Cagayan, 2022 to 2025.

Open `index.html` through a web server or a preview app (not by double-clicking the file on some browsers).

## Two views

Use the **Map | Data** switch at the top.

- **Map**: heat map, thematic, pie charts, circles and map only. The map style buttons float over the map on wide screens and sit under the header on phones. Layer toggles are in the Map options box.
- **Data**: a plain-language summary and charts you can filter by year, town and crime type.
  - Overview: headline, key figures, month by month, towns, crime types, day of week, time of day.
  - Time: by year, by month (compare years and a month-by-year grid), by day (a calendar with one square per day), by hour.
  - Places: towns compared, town by month, barangays with the most crimes (with a button that shows the barangay on the map).
  - Crime types: ranking, stage of the felony, top crimes by town.
  - Tables: the same tables as the summary report.

Links go straight to a view: `index.html#data`, `index.html#data/time`, `index.html#map`. The browser Back button moves between Map and Data.

Crime records have no coordinates, so all counts are per barangay. Counts are not rates (no population data is loaded).
Borders come from the official boundary file. Roads, rivers, buildings and places are from OpenStreetMap contributors.

## Screen sizes and full screen (v19)

- **Proportional sizing.** Every length in the CSS is in `rem`, and `css/app.css` sets one fluid root size on `html`. It stays at the original size on phones and small laptops and grows smoothly on large monitors and TVs, following the smaller of the screen width and a 16:9 height. The map labels, circles and the calendar chart read the same factor from `js/scale.js` (`NCG_K()`), so they grow with it. To make the whole interface bigger or smaller, change the `calc(75% + .35 * ...)` number in the `html{font-size:...}` rule.
- **Phones.** The header shows the full name "Northwestern Cagayan GIS" with the CSU logo, then search and the Map | Data switch, then the map styles. Turned sideways, the header uses one row so the map keeps its height. Heights use `dvh`, so phone browser bars do not cut off the bottom.
- **Full screen on the first tap.** `js/fullscreen.js` switches to full screen on the first tap or click. Browsers do not allow it without a tap. If the person leaves full screen, it is not forced back. A button in the header (wide screens) and in the About dialog turns it on and off.
- **iPhone.** Safari on iPhone has no full screen for web pages. The page shows a one-time hint to use Share, then Add to Home Screen, which opens the site full screen.
- **Data view.** The two small notes under the tables (about records with no usable date, and about counts not being rates) were removed. The filter bar and the tab bar overlap by 1px so scrolling content never shows through between them.
- **Icons.** The browser tab icon, home screen icons and installed-app icons are the CSU logo (`favicon.ico`, `icons/`).

## Files

- `css/app.css`: layout, header, map controls.
- `css/data.css`: the Data view.
- `css/dash.css`: Data view and header styling on top of the two files above (cards, buttons, spacing, phone tabs).
- `js/scale.js`: screen scale factor for canvas drawing, and rotation fixes.
- `js/fullscreen.js`: full screen on the first tap, the toggle buttons and the iPhone hint.
- `js/sfx.js`: the two sounds and vibrations.
- `js/fx.js`: small helpers (shared animation loop, DOM morph, list reordering, sliding highlight).
- `js/dropdown.js`: the styled dropdowns.
- `js/dataview.js`: the Data view (filters, charts, tables, Map | Data switch).
- `js/ui.js`, `js/map.js`, `js/data.js`: the map app. The map drawing code was not changed except for the font name.
- `fonts/`: Fira Sans and Bitter (SIL Open Font License, texts included), so the app works offline.
- `index.html` loads the fonts first, then every script in order, with a loading screen.

## Notes for editing

- Each crime record in `data.js` now also carries `d` (day of month) and `w` (weekday). Nothing in the map reads them.
- Sound is kept minimal (`js/sfx.js`): a soft click on every tap, a slightly lower one when you pick a barangay, municipality or landmark on the map, each with a short vibration on phones that support it. The speaker button in the header turns both off. There are no ripples or entrance animations.
- Map layers (buildings, rivers, terrain colours and so on) are in the **Map options** box on the map. The map key is in the About dialog.
- Data view colours: towns use six fixed colours, years use one blue ramp from light (2022) to dark (2025). Change them at the top of `js/dataview.js` (`TCOL`, `YC`).
