# Santa Tracker

Follow Santa around the world on a 1983-style war room big board. It is a static site: no build step, no server, no API keys.

Open `index.html` in a browser, or serve the folder with any static server.

## How it works

- Santa's position is calculated from the clock, so everyone sees the same sleigh. He reaches each city in the hour after its local midnight, from Kiritimati (UTC+14) to Pago Pago (UTC-11).
- The flight runs from 09:30 UTC on 24 December to 12:30 UTC on 25 December. The rest of the year the page counts down, and "Replay the whole night" flies the route in under three minutes.
- Add `?t=2026-12-24T20:00Z` to the address to start the clock at any moment.
- Try `HELP` in the terminal. Then try `LIST GAMES`.

## Files

- `data.js`: map lines and the list of stops. Keep stops in descending order of UTC offset.
- `app.js`: flight plan, drawing and terminal.
- `fonts/`: Share Tech Mono and VT323, both under the SIL Open Font License.

Map data is from Natural Earth (public domain). This is a fan-made simulation, not affiliated with NORAD.
