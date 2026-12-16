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

The aim is: **where can I ski the most km, on the best snow, for the drive?**

* **Skiable km, 45%** – each resort has its piste km and its lift *zones*, each with the summit gust (km/h, from the forecast model) above which that zone usually stops. Examples: Stuhleck's Steinbachalm ≈ 65 km/h while the main slopes keep running. At Jasná, Chopok top (A2) ≈ 60 km/h and Chopok south ≈ 65 km/h while A1 (Jasná–Priehyba) keeps going. Hour by hour from 09:00 to 16:00, the app works out which zones run and averages the km. Scored on a log scale, so 4 km ≈ 0.43, 15 km ≈ 0.75 and 40 km+ = 1.
* **Snow quality, 33%** – fresh snow in the last 24–48 h; penalties for rain, soft snow (bottom above +3 °C), a mild top, icy refreeze after a thaw, and bitter cold.
* **Drive, 15%**, **visibility, 7%**.
* **Hidden**: resorts with no natural snow (model) where it also hasn't been ≤ −3 °C for 30+ hours in the past week (no snowmaking possible), or ones you marked closed. With thin natural snow, km are trimmed by 20%.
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
