# tato

> A hand-built HTML/CSS replica of the product wireframe in the hero of tato.co, made as a spearfish application piece.

- **Subdomain:** `tato.domain.com`
- **Status:** in progress
- **Started:** 2026-12-01
- **Stack:** plain HTML + CSS, no build step

## Why

Tato's homepage shows its workspace (a meeting record beside its RAID log) as a live HTML wireframe rather than a screenshot. Rebuilding it exactly is the first step of the spearfish: once the static version matches, it can be made interactive.

## Notes

- Open `public/index.html` directly; there is nothing to build.
- Measured against tato.co at a 1440px-wide viewport. The mockup is clipped at the bottom the way the original hero clips it (`.clip` height).
- Everything is redrawn here: no files are loaded from tato.co. Icons are inline SVGs in the Lucide style.
- The video thumbnail is a stand-in grid of neutral silhouettes, because the original uses stock photos of people.
- Interactive layer (not in the original): hover states on the rail, header buttons, chips, avatars, player controls, speaker rows, skills, tabs, RAID group headers and rows, and the row buttons. Each person has their own colour (Robin blue, Iris violet, Paul green, Jordan pink), used on their avatars and speaker bars.
- Fonts are close matches from Google Fonts (Inter for UI text, Fraunces for the meeting title), since Tato's own font files aren't reused.
- `public/demo.html` is a hover tour for checking the hover states without a mouse (on a phone, say). A fake cursor glides over 21 elements and plays each hover by adding `.is-hover` / `.is-press`, which `styles.css` treats the same as `:hover` / `:active`. On small screens the view pans and zooms to each element. Its markup is a copy of `index.html`'s body, so copy it across again after changing the replica.
- `public/speaker-studies.html` refines the meeting's speaker list into one shared timeline for a seven-person call with cross-talk: colours blend into each other as the floor changes hands, with cross-talk shown as a mix of the voices involved. It shows three ways to present the participants (chips with share, faces on the line with a talk-time tally, and a live who's-talking-now card). A scrubber at the top moves all three at once.
