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

Lift and piste openings aren't published as open data, so each card links to the resort's live snow report.

## Scoring (0–100)

* **Snow quality, 32%**: fresh snow in the last 24–48 h; penalties for rain, soft snow (bottom above +3 °C), a mild top, icy refreeze after a thaw, and bitter cold.
* **Wind, 25%**: gusts between 09:00 and 16:00 at the top and the bottom station (lifts stop at roughly 70 km/h). A windy summit usually stops only the upper lifts, so the bottom counts for 65%. The whole score is trimmed by the lift hours lost.
* **Slopes, 15%**: resorts are assumed open with groomed, machine-made pistes; plenty of natural snow scores higher. You can mark a resort *open / partly open / closed* on its card after checking its live report. That's remembered for 2 days (partly open ×0.75, closed ×0).
* **Drive, 13%**, **altitude, 8%**, **visibility, 7%**.

Drive times can be corrected per resort in Settings.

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
