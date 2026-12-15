# Combo password

> A password strength field where every rule you meet scores like a stacking combo: its points fly up and count in, a multiplier slams in, the total punches and the page shakes, and the bar fills with the same kick. Meet all five and a lock snaps shut.

- **Day:** 2026-12-16
- **Stack:** React 18, Vite, motion, DialKit 2.3.0, Anybody (variable font)

## Run

```
npm install
npm run dev      # press D for the DialKit panel; Playback > Type the demo types it for you
npm run build    # one self-contained dist/index.html, published as the claude.ai artifact
npm run clip     # builds, then records ~/daily-ui-clips/combo-password.mp4
```

`VARIANT=candy npm run clip` records one colour variation to `combo-password-candy.mp4`; `?v=candy` on the page's URL opens on it. `SOUND=0 npm run clip` records it silent. Clips are saved outside the repo (`CLIPS_DIR=/some/folder npm run clip` to change where); the playable page lives at `../../public/combo-password.html`. `npm run clip` needs Chromium for Playwright (`npx playwright install chromium`) and ffmpeg. The recorder steps the page clock 17, 17, 16 ms per frame, so picture and sound stay in sync at exactly 60 fps.

## How it scores

Five rules, each worth points: 8+ characters (30), a capital (20), a number (20), a symbol (30), 14+ characters (50). Every rule met adds one to the multiplier, and the score is points × rules met, so the last rules land hardest: typing `Pancakes4ever!` scores 20, then 100, 210, 400 and 750. When one keystroke meets two rules (the `!` here), their combos play one after the other.

Each step: the chip pops and takes that step's colour, its points fly up to the counter and count in, the multiplier slams in, then the total counts up with a punch, the page shakes (harder each step), and the bar's ghost jumps to the new fill while the colour springs after it, throwing sparks off the edge. At five the lock shackle slams shut with a burst and a flash. A rule you lose just drains away quietly.

Under the bar: how long an offline attack would take to try half of every password like yours (the characters it could use, to the power of its length, at ten billion guesses a second). `Pancakes4ever!` comes out at 7.7 billion years.

The field is a real password input (typing, selection, password managers, screen readers) with its text and caret hidden; what you see is drawn over it, one cell per character, so each letter can pop in, show for a moment and fold into its dot.

## Variations

The **Variation** panel picks the colours: **heat** (dark, hot to cool, landing on the brand teal), **candy** (the same on white) or **mono** (only the brand teal, getting brighter).

## DialKit panels

Every panel keeps its values across reloads. **Copy prompt** in a panel copies its values to paste into a chat.

- **Combo:** flight time and how far it bows out, count-up time, the gaps before the multiplier and the total, the total's count, and the stagger between two combos from one keystroke
- **Juice:** shake and how much it grows per step, the total's punch, the chip's pop, the multiplier's slam size, the glow behind the score, and the spring every punch uses
- **Sparks:** on/off, how many and how much more per step, speed, gravity, life, size
- **Bar:** fill curve (lower gives the early steps more room), the fill's spring, the ghost flash, the squash when it's hit, height
- **Lock:** the shackle's spring, burst, shake and flash
- **Typing:** character width, how long a typed letter shows before it becomes a dot, and show the password
- **Sound:** on/off and volume, base pitch and how many scale steps higher to start, and levels for key ticks, count-up ticks, the multiplier's thud, the total's whoosh and the lock's chord
- **Playback:** type the demo, or clear

All sound is synthesised with Web Audio (no files) and starts on your first key press. The chip notes climb a pentatonic scale, one step per rule. Reduced motion turns off the flights, shakes and sparks.

The panel ships in the build (`productionEnabled`) but starts hidden; press D to show it. `#clip` on the URL hides it and draws a recording cursor.
