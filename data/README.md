# Data

These files are not covered by the MIT licence in the root of this repository. `tools/build-data.js` makes the `.bin` and `.json` files from the sources below, and `tools/build-earth.ps1` and `tools/build-ground.ps1` make the pictures. `tools/build-telescopes.js` makes `telescopes.json`.

| File | Source | Terms | Changes |
|---|---|---|---|
| `stars.bin`, `named.json` | [Hipparcos catalogue](https://www.cosmos.esa.int/web/hipparcos/catalogues), ESA 1997. Credit: ESA | [CC BY-NC 3.0 IGO](https://creativecommons.org/licenses/by-nc/3.0/igo/): credit ESA, no commercial use | Kept naked-eye and nearby stars, turned positions and parallaxes into 3D positions, brightness into absolute magnitude, placed about 210 stars with uncertain distances at 3,262 light-years |
| `galaxies.bin` | 2MASS Redshift Survey, Huchra and others 2012, through HEASARC | No licence stated. HEASARC says its material is available freely and asks for credit | Turned redshifts into distances, pulled cluster members together |
| `nearby.json` | Updated Nearby Galaxy Catalog, Karachentsev and others 2013, through HEASARC | As above | Turned into 3D positions |
| `quasars.bin` | Million Quasars catalogue, Flesch, through HEASARC | As above | An even sample of 45,000, turned into 3D positions |
| `earth.jpg`, `earth-small.jpg` | [Blue Marble, July 2004](https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/july/world.topo.bathy.200407.3x5400x2700.jpg). Credit: NASA Earth Observatory, Reto Stöckli | [NASA's image guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/): free to use, credit NASA | Shrunk to 4096 x 2048 and 2048 x 1024. NASA had already added shading for hills and, from depth charts, the seabed |
| `ground/` | [Blue Marble, July 2004](https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/july/world.topo.bathy.200407.3x21600x10800.jpg), the bigger version. Credit: NASA Earth Observatory, Reto Stöckli | As above | Shrunk to about 16,384 x 8,192 and cut into 16 by 8 pieces, named by row and column from the north-west |
| `clouds.jpg` | [Blue Marble clouds](https://web.archive.org/web/20250109030918id_/https://eoimages.gsfc.nasa.gov/images/imagerecords/57000/57747/cloud_combined_2048.jpg). Credit: NASA Goddard Space Flight Center, image by Reto Stöckli, enhancements by Robert Simmon | As above | Made grey, with the two ends blended at the date line |
| `clouds/` | NASA's Blue Marble (2002) [with clouds](https://commons.wikimedia.org/wiki/File:Land_ocean_ice_cloud_hires.jpg) (`cloudy.jpg`) and [without](https://commons.wikimedia.org/wiki/File:Whole_world_-_land_and_oceans.jpg) (`clear.jpg`), both from Wikimedia Commons. Credit: as for `clouds.jpg` | Marked public domain on Wikimedia Commons | The difference between the two, evened out with `clouds.jpg`. Over snow and ice it is `clouds.jpg` itself, which is softer. The two ends are blended at the date line, then it is cut into 8 by 4 pieces |
| `lights.jpg`, `lights/` | [Black Marble 2016](https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144898/BlackMarble_2016_3km.jpg) (`night.jpg`). Credit: NASA Earth Observatory images by Joshua Stevens, using Suomi NPP VIIRS data from Miguel Román, NASA GSFC | NASA's image guidelines, as for `earth.jpg` | Kept only the lights. Shrunk to 2048 x 1024, and cut into 16 by 8 pieces |
| `moon.jpg` | [CGI Moon Kit](https://science.nasa.gov/svs/cgi-moon-kit), `lroc_color_2k.jpg`. Credit: NASA's Scientific Visualization Studio | NASA's image guidelines, as for `earth.jpg` | Shrunk to 1024 x 512 |
| `telescopes.json` | Orbit elements from [CelesTrak](https://celestrak.org/), and positions from [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) for Webb, Roman, Euclid, TESS, both Voyagers and New Horizons | Both are free to use. CelesTrak asks that data isn't fetched more often than it changes | Telescopes rounded to 10 km, probes to a thousandth of the Earth–Sun distance. Horizons had no position for Roman from 28 December 2026 to 18 January 2027, so that stretch is a smooth curve between the days around it |

The black holes and giant stars in `js/finds.js` are typed in by hand from published estimates:

| Name | Source |
|---|---|
| Phoenix A, TON 618 | [List of most massive black holes](https://en.wikipedia.org/wiki/List_of_most_massive_black_holes). Phoenix A comes from a model, not a measurement |
| Cosmic Horseshoe | [Melo-Carneiro and others, 2025](https://arxiv.org/abs/2502.13788) |
| Holmberg 15A | [Liepold, Ma and Walsh, 2025](https://arxiv.org/abs/2501.01493) |
| M87* | [Event Horizon Telescope, 2019](https://arxiv.org/abs/1906.11243). Newer work gives slightly less |
| Sagittarius A* | [GRAVITY Collaboration, 2021](https://arxiv.org/abs/2112.07478). Its entry is in `js/places.js` |
| Betelgeuse | [Joyce and others, 2020](https://arxiv.org/abs/2006.09837) for its width. The map places it by its Hipparcos distance |
| Stephenson 2 DFK 1, VY Canis Majoris | [List of largest stars](https://en.wikipedia.org/wiki/List_of_largest_stars) |
| WOH G64 | The same list, and [the 2014 change](https://arxiv.org/abs/2411.19329) |
| Mu Cephei | [Mu Cephei](https://en.wikipedia.org/wiki/Mu_Cephei) |

NASA does not endorse this site.

This project has made use of data provided by the High Energy Astrophysics Science Archive Research Center (HEASARC), which is a service of the Astrophysics Science Division at NASA/GSFC.
