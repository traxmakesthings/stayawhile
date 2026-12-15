# Orbit switch

> An iOS-style switch turned inside out: the thumb stays still and the track turns around it to the other side.

- **Day:** 2026-12-15
- **Stack:** React 18, Vite, motion, DialKit 2.3.0

## Run

```
npm install
npm run dev      # press D for the DialKit panel; Save changes writes tuned values into src/App.jsx (dev only; on the published page use Copy prompt)
npm run build    # one self-contained dist/index.html, published as the claude.ai artifact
npm run clip     # builds, then records ~/daily-ui-clips/orbit-switch.mp4
```

`ZOOM=1.4 npm run clip` pushes the camera in on the switch (default 1, no zoom). The clip ends on the fly-away; `FLY=0 npm run clip` leaves it out. `VARIANT=coin npm run clip` records one variation to `orbit-switch-coin.mp4`. `?v=coin` on the page's URL opens on that variation. Clips are saved outside the repo (`CLIPS_DIR=/some/folder npm run clip` to change where); the playable page lives at `../../public/orbit-switch.html`. `npm run clip` needs Chromium for Playwright (`npx playwright install chromium`) and ffmpeg.

The clip has sound: the page logs every click and the rotor against its clock while recording, renders that offline to a WAV, and ffmpeg lays it under the video. `SOUND=0 npm run clip` records it silent.

## Sound

Every sound is made in the browser with Web Audio, so there are no audio files. Nothing plays until your first tap or key press, since browsers block sound before that.

- **Switch:** each toggle is a short snap of filtered noise over a small pitched tock; turning off is a touch lower.
- **Spam:** the toggle that sets off the exit is still a click, then the clicks give way to a rotor over the crossfade. It's chopped noise with one chop per blade pass, a low thump and a faint turbine whine, and its chop rate follows the track's real spin, so it winds up as the track spins up. It goes quieter and duller as the switch climbs away.
- **Other variations:** seed sounds like the helicopter, boomerang's rotor slows as it spins down and dulls at the far end, coin flutters and clicks when it lands, and zip is a whoosh that sweeps down as it dashes off. A soft click plays as the new switch settles into its spot.
- Pause and scrub are silent.

## Variations

Spam the switch (12 toggles inside 3 s, set in the Helicopter panel) and it leaves. The **Variation** panel picks one of five; picking one also sets Motion's reading and turn directions to suit it.

- **Helicopter:** swing. The track spins up like a rotor, the switch tips back so the thumb faces up, and it climbs off the top while a new one slides up from the bottom.
- **Seed:** swing that turns back the way it came. It spins like a maple seed and falls off the bottom, swaying and banking, while a new one drops in from the top and lands with a bounce.
- **Boomerang:** swing that keeps going round. It's thrown out in a wide loop past the edge of the screen, shrinking as if further away, then comes back spinning and settles into its own spot, switched off.
- **Coin:** flip. It's tossed end over end off the top, falls back, rocks on landing and lies flat, switched off.
- **Zip:** slide. It pulls back and squashes, then dashes off sideways on a low hop with speed lines, while a new one zips in from the other side and skids to a stop.

Each has its own folder of dials in the Variation panel (helicopter's are the Helicopter panel). The 3D panel's tilt applies to helicopter and seed; its thickness to those and the coin. Doodles draws the spin rings for helicopter, seed and boomerang, and the speed lines for zip.

## DialKit panels

Every panel except Playback keeps its values, versions and thumbnails across reloads, where the browser allows storage. **Copy prompt** in a panel copies its values to paste into a chat.

- **Motion:** reading (swing turns the pill in the page around the thumb's centre, flip turns it in depth around an upright axis through the thumb, slide runs it underneath the thumb like a tread), turn on and turn off (clockwise or anticlockwise for each; both anticlockwise by default, so the track keeps going round; set them opposite and it turns back the way it came), the turn's spring or easing, and depth (flip's perspective)
- **Colour:** brand (light teal #2dd4bf), off fill (the iOS grey wash), where in the turn the colour is half changed, and how much of the turn the change is spread over
- **Shape:** scale, and the track's length, height and inset in iOS points (51 by 31, 2 inset)
- **Label:** the words on the thumb ("do not spam"): text, font (rounded, sans, serif, mono, hand), size, weight, tracking, line height, wrap width, colour, and x/y offset, rotation and scale. They're printed on the thumb's face, so they fly with it.
- **Thumb:** shadow strength (1 is the iOS shadow) and how much it shrinks while pressed
- **Helicopter:** the easter egg. Toggle 12 times inside 3 s and the track spins up like a rotor, the switch lifts off the top of the screen and a new one slides up from the bottom into the same spot. Dials for how many toggles inside how long, top speed, spin-up time, when it lifts off, climb time, drift and lean, how much the track fades at speed (off by default), when the new switch starts up, and its spring. Off under reduced motion.
- **3D:** as it takes off, the switch tips back so the thumb faces up like a rotor hub. On/off, tilt X (64°; 90 lies flat), tilt Y, rotate Z, perspective, tilt-in time, an option for the new switch to arrive tipped and flatten as it lands (with its tilt-out time), and real thickness: track depth, thumb height (both in iOS points, growing in as it tips) and how dark the side walls get. The thickness is built from thin stacked slices, so it's on the flying switch only.
- **Doodles:** cartoon swoosh arcs nested in rings around the spinning track, drawn by hand and boiling. Number of rings, innermost radius, spacing between rings, stagger, arc length, number of sets, stroke, wobble, boil rate (redraws per second), how fast they drift round, and ink colour.
- **Sound:** on/off and volume; click pitch, body (snap or tock), decay, the off click's pitch, and the settle click; rotor volume, blade passes per turn, chop depth and sharpness, tone, thump, whine, crossfade from the clicks, fade-out as it flies off, and how much it dulls with distance
- **Playback:** pause freezes the whole take-off; scrub drags through it while paused (0 is the first spin, 1 the new switch settled); Fly now starts it. Pause first, then Fly now, to inspect it from the start.
- **Page:** light or dark

The panel ships in the build (`productionEnabled`) but starts hidden; press D to show it. `#clip` on the URL hides it and draws a recording cursor.
