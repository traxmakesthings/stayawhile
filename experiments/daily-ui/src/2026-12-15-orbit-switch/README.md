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

`ZOOM=1.4 npm run clip` pushes the camera in on the switch (default 1, no zoom). The clip ends on the helicopter; `FLY=0 npm run clip` leaves it out. `npm run clip` needs Chromium for Playwright (`npx playwright install chromium`) and ffmpeg.

## DialKit panels

- **Motion:** reading (swing turns the pill in the page around the thumb's centre, flip turns it in depth around an upright axis through the thumb, slide runs it underneath the thumb like a tread), turn on and turn off (clockwise or anticlockwise for each; both anticlockwise by default, so the track keeps going round; set them opposite and it turns back the way it came), the turn's spring or easing, and depth (flip's perspective)
- **Colour:** brand (light teal #2dd4bf), off fill (the iOS grey wash), where in the turn the colour is half changed, and how much of the turn the change is spread over
- **Shape:** scale, and the track's length, height and inset in iOS points (51 by 31, 2 inset)
- **Thumb:** shadow strength (1 is the iOS shadow) and how much it shrinks while pressed
- **Helicopter:** the easter egg. Toggle 6 times inside 1.4 s and the track spins up like a rotor, the switch lifts off the top of the screen and a new one slides up from the bottom into the same spot. Dials for how many toggles inside how long, top speed, spin-up time, when it lifts off, climb time, drift and lean, how much the track fades at speed (off by default), when the new switch starts up, and its spring. Off under reduced motion.
- **3D:** as it takes off, the switch tips back so the thumb faces up like a rotor hub. On/off, tilt X (64°; 90 lies flat), tilt Y, rotate Z, perspective, tilt-in time, an option for the new switch to arrive tipped and flatten as it lands (with its tilt-out time), and real thickness: track depth, thumb height (both in iOS points, growing in as it tips) and how dark the side walls get. The thickness is built from thin stacked slices, so it's on the flying switch only.
- **Doodles:** cartoon swoosh arcs nested in rings around the spinning track, drawn by hand and boiling. Number of rings, innermost radius, spacing between rings, stagger, arc length, number of sets, stroke, wobble, boil rate (redraws per second), how fast they drift round, and ink colour.
- **Playback:** pause freezes the whole take-off; scrub drags through it while paused (0 is the first spin, 1 the new switch settled); Fly now starts it. Pause first, then Fly now, to inspect it from the start.
- **Page:** light or dark

The panel ships in the build (`productionEnabled`) but starts hidden; press D to show it. `#clip` on the URL hides it and draws a recording cursor.
