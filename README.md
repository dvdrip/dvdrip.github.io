# Universe Map

A quiet map of the universe, from everything we can see down to where you are.

**[dvdrip.github.io](https://dvdrip.github.io/)**

Scroll to drift from the edge of the observable universe to Earth, through our supercluster, the Local Group, the Milky Way, the nearest stars and the Solar System. Keep scrolling at Earth to come down to about 3,300 kilometres above the ground. Press "Take me home" and it does the travelling. Leave it alone for a minute and it wanders by itself.

The "You are here" marker talks a little. Linger at a stop, poke the Earth, spin the view or keep scrolling past the end and it will have something to say.

## Controls

| | |
|---|---|
| Travel | Scroll, pinch, or the plus and minus keys |
| Look around | Drag, or the arrow keys |
| Go to a stop | Click its name on the right, or press Page Up and Page Down |
| Read about something | Click its name on the map |
| Stop the slow turning | "Hold still" |
| Find space telescopes, the Voyagers, and the biggest black holes and stars | "Find something" |

If your system asks for reduced motion, the map stays still and moves between stops with a short fade.

## What is real

| Data | From |
|---|---|
| 10,699 stars | Hipparcos catalogue (ESA 1997). Credit: ESA |
| About 42,000 galaxies | 2MASS Redshift Survey (Huchra and others 2012) |
| 868 close galaxies | Updated Nearby Galaxy Catalog (Karachentsev and others 2013) |
| 45,000 quasars, an even sample | Million Quasars catalogue (Flesch) |
| Planet positions, right now | [JPL's approximate elements](https://ssd.jpl.nasa.gov/planets/approx_pos.html), good until 2050 |
| Hubble, Chandra, XMM-Newton and Fermi, right now | Orbits from [CelesTrak](https://celestrak.org/), fetched by the browser at most once a visit, and reused for six hours |
| Voyager 1, Voyager 2 and New Horizons, and the way they went | JPL Horizons tables, saved in `data/` until the end of 2030 |
| Six black holes and five giant stars | Published estimates, listed in [data/README.md](data/README.md) |
| Webb, Roman, Euclid and TESS, right now | [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) tables, saved in `data/` until 2028 |
| Earth's land, sea, clouds and city lights, and the Moon's face | NASA satellite pictures. The seabed is shaded from depth charts |

The catalogues were downloaded from NASA's [HEASARC archive](https://heasarc.gsfc.nasa.gov/). See [Licence](#licence) for the terms.

## What is filled in

- The Milky Way from outside, which nobody can photograph. Its bar and arms roughly follow published surveys.
- Andromeda and Triangulum, which reuse that drawing at their real size and roughly their real tilt.
- The stars inside the two Magellanic Clouds, which are scattered at random around the real position.
- The faint blue web of far galaxies and the colours at the edge.
- The glow of the Milky Way across the sky.
- Earth's weather. The clouds, land and city lights are real pictures from different days, not today's. The clouds float higher, stand taller and drift faster than real ones, so that you can see it. Their puffy shapes are made up. So is the aurora: it glows where one often does, but it isn't tonight's.
- The distance of about 210 faraway bright stars whose measured distance is too uncertain. They are placed 3,262 light-years out, in the right direction.
- Galaxies in clusters are pulled together, because their own movement blurs their distances.
- The turtle.

## Run it locally

There is nothing to install or build. You need [Node.js](https://nodejs.org) 20 or newer for the local server and the tests.

Start the server, leave it running and open http://localhost:8147:

```
node tests/serve.js
```

Run the tests in another terminal:

```
npm test
```

Opening `index.html` straight from disk doesn't work, because browsers block script modules there.

To download the catalogues again and rebuild the star and galaxy files in `data/`:

```
node tools/build-data.js
```

To save newer telescope orbits and tables:

```
node tools/build-telescopes.js
```

The telescope tables reach two years ahead, or as far as NASA's forecast goes, and the probe tables four. The current ones end in December 2028 for Webb, Roman and Euclid, in June 2028 for TESS, and in December 2030 for the probes. After that the map shows no position for them until this is run again.

To rebuild the pictures of Earth and the Moon (Windows only), save three of the NASA pictures linked in [data/README.md](data/README.md) in one folder as `ground.jpg` (from the `earth.jpg` row), `clouds.jpg` and `moon.jpg`, then:

```
powershell -ExecutionPolicy Bypass -File tools/build-earth.ps1 <folder>
```

The sharp pieces for the close view, in `data/ground`, `data/clouds` and `data/lights`, come from four bigger pictures (52 MB). Save them in another folder as `ground.jpg` (from the `ground/` row), `cloudy.jpg`, `clear.jpg` and `night.jpg`, then:

```
powershell -ExecutionPolicy Bypass -File tools/build-ground.ps1 <folder>
```

## How it is made

Plain HTML, CSS and JavaScript with no libraries. The map is drawn with WebGL 2, and the sound is made with Web Audio.

| File | What it does |
|---|---|
| `js/start.js` | Makes sure no file is out of date, then opens the map |
| `js/main.js` | Loading, input, labels and the drawing order |
| `js/camera.js` | The journey: distance, direction and what to look at |
| `js/sky.js` | Planets, Moon, coordinates and distances |
| `js/telescopes.js` | Where each space telescope and probe is |
| `js/ground.js` | Fetches sharp pieces of ground, cloud and city lights when you come close |
| `js/puffs.js` | Makes the rounded lumps that give the clouds their shape |
| `js/finds.js` | The probes, black holes and giant stars |
| `js/places.js` | The stops, the labels and their words |
| `js/turtle.js` | You'll have to zoom out and see |
| `js/quips.js` | What the marker says |
| `js/shapes.js` | The Milky Way and the far web |
| `js/shaders.js`, `js/renderer.js` | WebGL |
| `js/pace.js` | Draws fewer pixels when a device can't keep up |
| `js/sound.js` | The sound |
| `tools/build-data.js` | Makes the star and galaxy files in `data/` |
| `tools/build-telescopes.js` | Saves telescope orbits and tables in `data/` |
| `tools/build-earth.ps1` | Makes the pictures of Earth and the Moon in `data/` |
| `tools/build-ground.ps1` | Makes the city lights, and the sharp pieces of ground, clouds and lights in `data/` |

## Licence

The code is [MIT](LICENSE). The files in `data/` are not: the star data is ESA's, under a licence that asks for credit and doesn't allow commercial use, and the pictures are NASA's. [data/README.md](data/README.md) lists the source, terms and changes for each file. The font is [Jost](https://indestructibletype.com/Jost.html), under the [SIL Open Font License](fonts/OFL.txt).

## Publishing

GitHub Pages serves the site from the root of `master`, so merging there publishes it. An older site, a puzzle box, is in the history at `4c5ef2b`.
