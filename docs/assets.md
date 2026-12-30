# Assets

| Asset | Source | Licence |
|---|---|---|
| `static/fonts/inter-latin-400-normal.woff2`, `inter-latin-700-normal.woff2` | Inter, from the `@fontsource/inter` 5.3.2 package | SIL Open Font License 1.1 |
| `art/Favicon.jpeg`, `art/LargerIcon.jpeg`, `art/SplashScreen2.jpeg` | Pictures the user made with an image generator (Gemini) and gave to the project. Kept as given; not deployed | The user's |
| `static/favicon.png` (48), `static/icons/icon-192.png`, `icon-512.png`, `apple-touch-icon.png` (180, on the table's dark green) | Made from `art/Favicon.jpeg` with ImageMagick: the white ground cut away from the corners (fuzz 6%), trimmed, squared and resized | As their source |
| `static/icons/icon-1024.jpg` | `art/LargerIcon.jpeg` resized to 1024 (quality 88). Linked from nowhere in the game: it is deployed for a catalogue to show | As its source |
| `static/splash.jpg` | `art/SplashScreen2.jpeg` at its own size (2688 by 1512), saved again at quality 80. The background of the first page | As its source |
| Icons in `src/lib/ui/Icon.svelte` and the field art in `src/lib/features/*/*.svelte` | Drawn for this project as inline SVG | MIT (this repository) |

The first splash picture and the first larger icon are no longer kept: the title of the one read "Defense", and both had zombies in traffic cones (and one in a football helmet) close to those of a well-known game. The user's second versions replace them.
