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
| Drive times | [OSRM](https://project-osrm.org/) public routing on OpenStreetMap data, with a straight-line fallback |
| Adding places and resorts | Open-Meteo geocoding |

Lift and piste openings aren't published as open data, so each card links to the resort's live snow report.

## Scoring (0–100)

* **Wind, 27%**: gusts at the top between 09:00 and 16:00. Hours with gusts under 60 km/h (and average wind under 45 km/h) count as *lift-friendly hours*, and the whole score is scaled by that share, so the days and places where you can ski longest come out on top.
* **Snow quality, 30%**: fresh snow in the last 24–48 h; penalties for rain, soft snow (bottom above +3 °C), a mild top, icy refreeze after a thaw, and bitter cold.
* **Snow depth, 18%**: modelled natural snow at the top and bottom (snowmaking isn't included).
* **Altitude, 8%**, **visibility, 7%**, **drive time, 10%**.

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
