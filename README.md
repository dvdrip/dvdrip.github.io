# Puzzle Box

There is a box on the table. It has four locks and it knocks.

**[dvdrip.github.io](https://dvdrip.github.io/)**

A small horror puzzle that runs in the browser. Turn the box, solve a lock on each side, then open the lid. It takes about five minutes. It has flickering light and one sudden scare at the end.

## Controls

| | |
|---|---|
| Turn the box | Drag, the arrow buttons, or the left and right arrow keys |
| Look at the lid | "Look at the lid", or the up and down arrow keys |
| Use a part | Click or tap it, or Tab to it and press Enter |
| Open the lid | Press and hold the seal, or Tab to it and hold Enter |
| Turn the sound on or off | "Mute" at the top right |

If your system asks for reduced motion, the light holds steady and the scare is removed.

<details>
<summary>How to solve it</summary>

- **Rings:** line up the outer ring first, then work inward. Each ring only moves the next one in.
- **Teeth:** pulling a tooth flips it and the ones beside it. No tooth ever needs pulling twice, and the order doesn't matter.
- **Knocks:** press the middle to hear them again. A wrong knock only restarts the current round.
- **Tiles:** a normal sliding puzzle. The gap ends up at the bottom right.

</details>

## Run it locally

There is nothing to install or build. You need [Node.js](https://nodejs.org) 20 or newer for the local server and the tests.

Start the server, leave it running and open http://localhost:8123:

```
node tests/serve.js
```

Run the tests in another terminal:

```
npm test
```

Opening `index.html` straight from disk doesn't work, because browsers block script modules there.

## How it is made

Plain HTML, CSS and JavaScript with no libraries, images or audio files. The box is drawn with WebGL 2, and the sounds are made with Web Audio.

| File | What it does |
|---|---|
| `js/puzzles.js` | Rules of the four locks, covered by the tests |
| `js/main.js` | Input, camera, captions and the ending |
| `js/scene.js` | The parts of the box and how they move |
| `js/shaders.js` | Wood, brass, bone, flesh and light |
| `js/renderer.js` | WebGL setup and drawing |
| `js/geometry.js` | Shapes and matrix math |
| `js/scratches.js` | The words cut into the table |
| `js/sound.js` | All the sounds |

GitHub Pages serves the site from the root of `master`, so merging there publishes it.
