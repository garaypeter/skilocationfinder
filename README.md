# Where to ski

A phone-first web app that answers one question: **where should I ski tomorrow (or today, or in the next few days)?**

Tap **Update** and it:

1. works out drive times from where you are (Budapest, Nagypáli, your GPS location, or any town you add),
2. pulls the live hourly mountain forecast for every resort within your drive limit, separately for the top and bottom station altitudes,
3. scores each resort for each of the next 4 days and puts the best bet at the top.

## Data sources (all free, no API keys)

| What | Source |
|---|---|
| Temperature, wind and gusts, new snow, rain, cloud and fog, freezing level, modelled snow depth | [Open-Meteo forecast API](https://open-meteo.com/) |
| Drive times | Built-in typical times from Budapest and Nagypáli; estimated from distance elsewhere |
| Adding places and resorts | Open-Meteo geocoding |

| Open slopes (km), open lifts, snow depth, resort open/closed | Resort snow reports on skiresort.info, plus lift-by-lift Intermaps feeds for Austrian resorts. Collected every 30 min by `.github/workflows/collect.yml` (`tools/collect.mjs`) into the `status` branch |

## Scoring (0–100)

The aim is: **where can I ski the most km, on the best snow, for the drive?**

* **Skiable km, 45%** – starts from the km the resort reports open right now (for Jasná: only slopes reachable through open lifts, best single area). Lift zones then come off for the hours the forecast **mid-mountain gust** exceeds their limit. Limits start as estimates (`gm` in `RES0`) and are **learned**: every data run appends the forecast wind next to each lift's actual state to the `history` branch, and `tools/calibrate.mjs` re-learns each lift's limit (the gust that best separates running from stopped, once there are 3+ of each and it explains 85%+ of the data; otherwise the highest gust it was seen running in). For **today**, lifts the resort reports running are trusted over the forecast. Log scale: 4 km ≈ 0.43, 15 km ≈ 0.75, 40 km+ = 1.
* **Snow quality, 33%** – fresh snow in the last 24–48 h; penalties for rain, soft snow (bottom above +3 °C), a mild top, icy refreeze after a thaw, and bitter cold.
* **Drive, 15%**, **visibility, 7%**.
* **Hidden**: resorts that report themselves closed (or 0 lifts open). For resorts without a report (Mátra): no natural snow and not cold enough in the past week to make snow.
* You can mark a resort *open / partly open / closed* on its card after checking its live report (remembered for 2 days).

Resort km, zones and wind limits live in `RES0` at the top of `app.js`. They're approximate, so adjust them as you learn how each resort really behaves.

You can tune the weights in `score()` in `app.js`.

## Use it on your phone

The app is static files, so GitHub Pages can host it: **Settings → Pages → Deploy from branch → `main` / root**. Then open `https://garaypeter.github.io/skilocationfinder/` and:

* **iPhone (Safari):** Share → *Add to Home Screen*
* **Android (Chrome):** ⋮ → *Add to Home screen* / *Install app*

It opens full screen, remembers your settings and last results, and refreshes automatically if the data is older than an hour.

## Resorts included

Slovakia/Hungary: Jasná, Donovaly, Skipark Ružomberok, Vrátna, Štrbské Pleso, Tatranská Lomnica, Mátraszentistván.
Austria: Stuhleck, Mönichkirchen, Weinebene, Klippitztörl, Petzen, Gerlitzen, Bad Kleinkirchheim, Turracher Höhe, Nassfeld.
Slovenia: Mariborsko Pohorje, Rogla, Kope, Krvavec, Kranjska Gora.

You can add more resorts or remove these in the app's Settings. To change the defaults, edit `RES0` in `app.js`.

## Run locally

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## Tests

```sh
npm ci
npm test            # 67 tests: ranking rules, wind model, closed/stale reports, settings, error handling, data integrity, collector parsers
npm run test:live   # checks the real sources (Open-Meteo, skiresort.info, Intermaps, the status branch) still answer in the expected format
```

GitHub Actions (`.github/workflows/tests.yml`) runs both on every push and the live checks every morning, so a source that changes its format shows up as a failed run (GitHub emails you) before you rely on the app.
