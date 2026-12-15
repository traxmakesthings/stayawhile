# Daily UI

> One small UI idea designed and animated each weekday, kept here as a playable page and recorded to an MP4 clip on the laptop.

- **Subdomain:** `daily-ui.domain.com`
- **Status:** in progress
- **Started:** 2026-12-11
- **Stack:** React + Vite per day, built to one self-contained HTML file; recorded to MP4 with Playwright and ffmpeg

## Why

A weekday practice: pick one of the day's suggested ideas (a single screen or component, never a full flow) and finish it as a short video.

## Notes

- One folder per day at `src/YYYY-MM-DD-short-name/` for source.
- Each day's playable page at `public/short-name.html`, named for what it shows: one self-contained file that opens by double-click, no server needed. Press D on it for the DialKit panel.
  - `ask-your-chart.html` (2026-12-11)
  - `orbit-switch.html` (2026-12-15)
  - `combo-password.html` (2026-12-16)
- Videos never go in the repo. `npm run clip` saves them to `~/daily-ui-clips/` (`CLIPS_DIR` changes it), and `.gitignore` here keeps any stray `.mp4`, `.mov` or `.webm` out.
- To refresh a page in `public/`, run `npm run build` in its folder and copy `dist/index.html` over it.
