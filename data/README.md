# Data

These files are not covered by the MIT licence in the root of this repository. `tools/build-data.js` makes them from the sources below.

| File | Source | Terms | Changes |
|---|---|---|---|
| `stars.bin`, `named.json` | [Hipparcos catalogue](https://www.cosmos.esa.int/web/hipparcos/catalogues), ESA 1997. Credit: ESA | [CC BY-NC 3.0 IGO](https://creativecommons.org/licenses/by-nc/3.0/igo/): credit ESA, no commercial use | Kept naked-eye and nearby stars, turned positions and parallaxes into 3D positions, brightness into absolute magnitude, placed about 210 stars with uncertain distances at 3,262 light-years |
| `galaxies.bin` | 2MASS Redshift Survey, Huchra and others 2012, through HEASARC | No licence stated. HEASARC says its material is available freely and asks for credit | Turned redshifts into distances, pulled cluster members together |
| `nearby.json` | Updated Nearby Galaxy Catalog, Karachentsev and others 2013, through HEASARC | As above | Turned into 3D positions |
| `quasars.bin` | Million Quasars catalogue, Flesch, through HEASARC | As above | An even sample of 45,000, turned into 3D positions |
| `earth.json` | [Natural Earth](https://www.naturalearthdata.com/) 5.1.2 | Public domain | Rounded to a tenth of a degree |

This project has made use of data provided by the High Energy Astrophysics Science Archive Research Center (HEASARC), which is a service of the Astrophysics Science Division at NASA/GSFC.
