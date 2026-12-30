# Universe Map

A quiet map of the universe, from everything we can see down to where you are.

**[dvdrip.github.io](https://dvdrip.github.io/)**

Scroll to drift from the edge of the observable universe to Earth, through our supercluster, the Local Group, the Milky Way, the nearest stars and the Solar System. Press "Take me home" and it does the travelling. Leave it alone for a minute and it wanders by itself.

## Controls

| | |
|---|---|
| Travel | Scroll, pinch, or the plus and minus keys |
| Look around | Drag, or the arrow keys |
| Go to a stop | Click its name on the right, or press Page Up and Page Down |
| Read about something | Click its name on the map |
| Stop the slow turning | "Hold still" |

If your system asks for reduced motion, the map stays still and moves between stops with a short fade.

## What is real

| Data | From |
|---|---|
| 10,699 stars | Hipparcos catalogue (ESA 1997) |
| About 42,000 galaxies | 2MASS Redshift Survey (Huchra and others 2012) |
| 868 close galaxies | Updated Nearby Galaxy Catalog (Karachentsev and others 2013) |
| 45,000 quasars, an even sample | Million Quasars catalogue (Flesch) |
| Planet positions, right now | [JPL's approximate elements](https://ssd.jpl.nasa.gov/planets/approx_pos.html), good until 2050 |
| Coasts, ice and towns | [Natural Earth](https://www.naturalearthdata.com/) |

The catalogues come from NASA's [HEASARC archive](https://heasarc.gsfc.nasa.gov/), which offers its data freely and asks for credit. Natural Earth is public domain. This project has made use of data provided by the High Energy Astrophysics Science Archive Research Center (HEASARC), which is a service of the Astrophysics Science Division at NASA/GSFC.

## What is filled in

- The Milky Way from outside, which nobody can photograph. Its bar and arms roughly follow published surveys.
- Andromeda and Triangulum, which reuse that drawing at their real size and tilt.
- The faint blue web of far galaxies, the colours at the edge, the clouds on Earth and the markings on the Moon.
- Galaxies in clusters are pulled together, because their own movement blurs their distances.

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

To download the catalogues again and rebuild `data/`:

```
node tools/build-data.js
```

## How it is made

Plain HTML, CSS and JavaScript with no libraries. The map is drawn with WebGL 2, and the sound is made with Web Audio.

| File | What it does |
|---|---|
| `js/main.js` | Loading, input, labels and the drawing order |
| `js/camera.js` | The journey: distance, direction and what to look at |
| `js/sky.js` | Planets, Moon, coordinates and distances |
| `js/places.js` | The stops, the labels and their words |
| `js/shapes.js` | The Milky Way, the far web and Earth's surface map |
| `js/shaders.js`, `js/renderer.js` | WebGL |
| `js/sound.js` | The sound |
| `tools/build-data.js` | Makes the files in `data/` from the catalogues |

GitHub Pages serves the site from the root of `master`, so merging there publishes it. An older site, a puzzle box, is in the history at `4c5ef2b`.
