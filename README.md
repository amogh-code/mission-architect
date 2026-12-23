# Mission Architect

**Throw this at Saturn.** You can't. So steal speed from Venus, line up five planets, hit the brakes, and then plan your own trip.

Live: https://amogh-code.github.io/mission-architect/

Built by Amogh Sai Krishnan. More: [All my cool projects](https://amogh-code.github.io/)

![Passing behind Venus](shots/borrow.jpg)

## What is inside

| Chapter | You do | You learn |
|---|---|---|
| Throw | Pull back from Earth and let go | Even a Falcon Heavy can't throw a Cassini-sized ship to Saturn |
| Borrow | Drag the path past Venus | Passing behind a planet gives speed, passing in front takes it |
| Line up | Slide the dates | The planets must be in the right place on the right day |
| Brake | Hold to fire the engine | Brake at the closest, fastest moment |
| Plan | Pick a dot, change the dates, search any year | 1970 to 2060, with real planet positions |
| Check | Compare with NASA's flights | How far to trust it |

"Watch Cassini do it" plays the whole Cassini flight in about seventy seconds.

There is no server and no AI. Everything is worked out in the browser.

## How well it does

Given only Cassini's dates:

| | Here | Flown |
|---|---|---|
| Bend at Venus, Venus, Earth, Jupiter | 71.2°, 41.9°, 19.9°, 12.1° | 71.3°, 41.6°, 19.7°, 12.2° |
| Launch energy | 16.4 km²/s² | 16.6 |
| Deep space burn | 456 m/s | 450 |
| Braking at Saturn | 592 m/s | 626 |
| Farthest from NASA's recorded track | 3.7 million km | on a 3.5 billion km trip |

Worst case: Pioneer 11 passed Jupiter at 113,000 km. We get 88,000.

## Limits

- One body pulls at a time (patched conics). These are first plans, not flight plans.
- Rocket loads for very fast launches are extended beyond NASA's table. The Titan curve is scaled from Cassini's own launch.
- The chart shows good trips, not every trip. It was made with set limits on trip length, so many dots sit just under 7, 8.5, 10 and 12 years.
- Planets and the ship are drawn much larger than life on the map.
- Half of Venus and Mars is mirrored, and Saturn's bands are stretched from one photograph.

## Files

- `js/engine.js` planets, Lambert's problem, flybys, burns, rockets, tuning
- `js/search.js` tries dates and orders of planets
- `js/stage.js` the 3D room and pen lines. `js/app.js` the chapters. `js/film.js` the demo. `js/check.js` the check page
- `data/` planet positions from JPL DE440, Cassini's flown track, and the map of trips
- `tools/` scripts that made the data and pictures

Run it: `npx serve .` No build step. Test it: `npm test`. Play the whole site by script: `npm run play` (needs Playwright).

## Sources

- [Cassini telecommunications summary, dates, heights and burns](https://descanso.jpl.nasa.gov/DPSummary/DESCANSO17_Cassini_RevA.pdf), NASA JPL
- [DE440 planet positions and Cassini's reconstructed track](https://naif.jpl.nasa.gov/naif/data.html), NASA NAIF
- [Revisiting Lambert's problem](https://arxiv.org/abs/1403.2705), Dario Izzo
- [Voyager and Pioneer flyby data](https://nssdc.gsfc.nasa.gov/planetary/voyager.html), NASA NSSDC
- NASA Launch Services Program performance table, July 2021
- Pictures: NASA Blue Marble, PIA07782, PIA08389, PIA11141, PIA23791, PIA00407. Ship: [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources). NASA did not make or approve this.
- [three.js](https://threejs.org) (MIT) and the [Jost](https://indestructibletype.com/Jost.html) typeface (OFL). Licences are next to the files.

## The start page

`index.html` is the start page: what this is, how to use it, then Start. The project itself is `play.html` beside it. The start page is written by [`start/make.mjs`](https://github.com/amogh-code/amogh-code.github.io/tree/main/start) in the home page repo, so change it there. Links with a `?` or `#` skip straight to `play.html`.
