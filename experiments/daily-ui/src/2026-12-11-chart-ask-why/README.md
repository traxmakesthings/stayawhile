# Ask why about a dip

> A shadcn-style area chart of US births per day where you pick "Select" from the plus menu, drag across the curve to pick a range, the range drops into an AI input as a chip, and a side panel explains what happened.

- **Day:** 2026-12-11
- **Stack:** React 18, Vite, Recharts (the library behind shadcn/ui charts), motion, DialKit 2.3.0
- **Data:** real US daily births for December 2014, from the Social Security Administration via FiveThirtyEight's births dataset (github.com/fivethirtyeight/data/tree/master/births). The Christmas dip explanation follows NBER working paper 27326 (Jacobson, Kogelnik and Royer, 2020).

## Run

```
npm install
npm run dev      # DialKit panel bottom-left; Save changes writes tuned values into src/App.jsx
npm run build    # one self-contained dist/index.html, published as the claude.ai artifact
npm run clip     # builds, then records ~/daily-ui-clips/ask-your-chart.mp4
```

Zoom levels: `ZOOM_PLUS=2.4 ZOOM_DRAG=1.6 ZOOM_MS=900 npm run clip` (defaults 2.2, 1.8, 700 ms; 1 turns a zoom off). The same defaults sit at the top of `record.mjs`.

Clips are saved outside the repo (`CLIPS_DIR=/some/folder npm run clip` to change where); the playable page lives at `../../public/ask-your-chart.html`. `npm run clip` needs Chromium for Playwright (`npx playwright install chromium`) and ffmpeg.

## DialKit panels

- **Brand:** the one brand colour, light teal (#2dd4bf). The curve, area, tooltip dot, send button, focus ring and glow all follow it.
- **Look:** variation picker (0 is the reference, 1 to 8 are takes on how the input sits against the card), plus input shadow strength, offset and blur, brand tint and glass blur. Picking a variation also moves the Surfaces and Input dials it uses. The numbered pill at the bottom of the page switches variations too.
- **Chart:** line color, stroke, gradient top and bottom, curve type, grid, height
- **Selection:** band color, band opacity, dashed edges
- **Surfaces:** card, chip and tooltip radius, shadow strength, size of the month total
- **Input:** gap above the input, padding on each side, gap between the text and button rows, gap between the chip and the text, gap between the plus, the text and send, button size and radius, outer radius (or keep it concentric with the buttons), chip padding
- **Glow:** on/off, always on, follow brand (tints and shades of the brand) or three colours of your own, speed (laps per minute), randomness, bloom intensity, bright edge width, edge react (how much the border lights up where the glow passes), blur toward the outside, reach past the edge, blob size (640 by default, so the bloom covers the whole bar). While it runs, the input's edge turns brand teal with a gradient that turns around it. It fades in while the input is focused, holds a range or has text.
- **Answer panel:** width, slide easing and duration, thinking time, reveal stagger, replay

The DialKit panel ships in the build (`productionEnabled`) so it can be tuned from the published page. Add `#clip` to the URL to hide it and show a recording cursor.
