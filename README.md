# Metronome & speed trainer

A single-page metronome that runs in the browser and installs as an app: click, drum kit, claves or beep in twelve time signatures and custom ones, a display that counts the bars of a phrase, and a speed trainer that raises the tempo phrase by phrase.

Live at [metronome.wbou.de](https://metronome.wbou.de/).

## Features

- **Tempo** from 30 to 300 BPM: slider, ±1 buttons (hold to run), type it into the dial, or tap it.
- **Time signatures**: 2/4 to 7/4 and 3/8 to 12/8. The tempo counts the signature's own beat, so 6/8 at 180 ticks six eighths at 180. The odd meters are grouped the usual way (5 = 3+2, 7 = 2+2+3), and the beat display shows the groups. A link can bring any other, from 2 to 16 quarters or eighths, with its groups: `?sig=7/8&groups=3.2.2`.
- **Sounds**, all marking the first beat with their low voice:
  - *Click* — a woodblock pair, toc-tic-tic-tic.
  - *Drums* — kick on the one and only there, snare on every other beat; the eighths in between go on the hi-hat or the shaker, or are left out. In the eighth-note meters the hi-hat or shaker carries every eighth and the snare answers from each later group, so 6/8 and 12/8 come out as the shuffle they are. A *custom rhythm* replaces all that with a grid of your own: kick, snare, hi-hat, clave, shaker and cross-stick on any eighth of the phrase, shared along with the rest in the page's link. Its pattern menu starts one from a familiar groove: rock, punk polka, the claves, bossa nova, son, reggae one drop, a 12/8 shuffle, and a few songs such as *Set Fire to the Rain*. The shaker plays the way a hand moves it, away on the beat and back on the *and*, and with swing the back stroke swings with it.
  - *Claves* — the low clave on the one, the high one after it.
  - *Beep* — the electronic metronome's two pips, the low one on the one.
- **Phrase display**: a ring (or, switchable, a horizontal strip with large beat lamps) with one segment per bar. It fills as the bars pass and flashes when the phrase comes round. Bars per phrase is configurable from 1 to 32.
- **Speed trainer**: after every phrase the tempo goes up by a set amount until it reaches a target, then holds. The panel says how many phrases and how long that takes. Stopping returns to the tempo you started from.
- **Installable, offline**: a web app manifest and a service worker — add it to the home screen and it works without a connection. The screen stays awake while it plays.
- Three themes, settings remembered in the browser, keyboard control (<kbd>Space</kbd>, arrows, <kbd>T</kbd>).

## Sound

Click, claves and beep are synthesised with Web Audio at the moment each hit is scheduled — a few decaying oscillators and bursts of filtered noise — so they need no files at all.

The drum kit's kick, snare and hi-hat are recordings: one hit each from [SM Drums](https://sfzinstruments.github.io/drums/sm_drums) (public domain), trimmed to start on the transient, the kick with its knock raised for phone speakers. The shaker's two strokes come from the [Versilian Community Sample Library](https://github.com/sgossner/VCSL) (CC0); their beads roll before they hit, so each starts that much early. The cross-stick is from [Virtuosity Drums](https://github.com/sfzinstruments/virtuosity_drums) (CC0). About 200 KB in all. They are WAV because compressed formats begin with encoder padding that browsers don't reliably strip, which would make every hit late. Until they have loaded, the kit plays synthesised drums; its clave is synthesised throughout. Switched from *Acoustic* to *Electronic*, the kit plays the synthesised kick, snare, hi-hat, shaker and cross-stick instead, and the recordings are never fetched.

Timing does not depend on JavaScript timers. A worker wakes the scheduler every 25 ms, and the scheduler places each step that falls inside the next 120 ms on the audio clock, which is sample-accurate. The display is driven from the same steps, shifted by the output latency, so the lamp lights when the click is heard rather than when it was queued.

## Run locally

Static files, no build step — but ES modules and the service worker need a server (`file://` won't work):

    python3 -m http.server

then open `http://localhost:8000`. Tests for the timing model:

    npm test

## Code layout

- `index.html` — markup only
- `styles.css` — styles
- `src/meter.js` — time signatures, the order steps are played in, the trainer's tempo curve (pure, tested)
- `src/groove.js` — the custom drum rhythm and its text form for links (pure, tested)
- `src/link.js` — settings to and from the page's query string (pure, tested)
- `src/sounds.js` — the voices, synthesised and recorded
- `sounds/` — the drum kit's recorded hits, shaker strokes and cross-stick
- `src/engine.js` — the look-ahead scheduler on the audio clock
- `src/tick-worker.js` — the scheduler's heartbeat, in a worker so background tabs don't throttle it
- `src/app.js` — state, DOM wiring, the display
- `sw.js`, `manifest.webmanifest`, `icons/` — the installable shell

## Hosting

Plain static files with no build step — serve the repo root over HTTPS (a service worker needs it) with any web server. Every path is relative, so a subdirectory works too.
