# Orbit switch

> An iOS-style switch turned inside out: the thumb stays still and the track turns around it to the other side.

- **Day:** 2026-12-15
- **Stack:** React 18, Vite, motion, DialKit 2.3.0

## Run

```
npm install
npm run dev      # press D for the DialKit panel; Save changes writes tuned values into src/App.jsx
npm run build    # one self-contained dist/index.html, published as the claude.ai artifact
npm run clip     # builds, then records ../../public/orbit-switch.mp4
```

`ZOOM=1.4 npm run clip` pushes the camera in on the switch (default 1, no zoom). `npm run clip` needs Chromium for Playwright (`npx playwright install chromium`) and ffmpeg.

## DialKit panels

- **Motion:** reading (swing turns the pill in the page around the thumb's centre, flip turns it in depth around an upright axis through the thumb, slide runs it underneath the thumb like a tread), turn on and turn off (clockwise or anticlockwise for each; both anticlockwise by default, so the track keeps going round; set them opposite and it turns back the way it came), the turn's spring or easing, and depth (flip's perspective)
- **Colour:** brand (light teal #2dd4bf), off fill (the iOS grey wash), where in the turn the colour is half changed, and how much of the turn the change is spread over
- **Shape:** scale, and the track's length, height and inset in iOS points (51 by 31, 2 inset)
- **Thumb:** shadow strength (1 is the iOS shadow) and how much it shrinks while pressed
- **Page:** light or dark

The panel ships in the build (`productionEnabled`) but starts hidden; press D to show it. `#clip` on the URL hides it and draws a recording cursor.
