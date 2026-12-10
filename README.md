# Blumi — landing page

The landing page for **Blumi**, a quiet planning assistant. Blumi reads the
calendar, tasks, mail and messages you already use, then writes one calm plan for
the day and re-sorts it when the day moves.

This is a static page: HTML, CSS and a few JavaScript modules. No build step, no
packages, no framework.

## Run it

ES modules need a web address. Do not open `index.html` directly as a file.

```bash
PORT=4173 node serve.cjs
```

Then open **http://127.0.0.1:4173**.

Any static host works too. Upload the whole `blumi/` folder.

## The design

A white page, not a wallpaper. The page is built around one large product
moment: the **Today** window, framed in black desktop chrome.

- White ground, black ink, one ember accent. No background image.
- Schibsted Grotesk, self-hosted. One variable font file. Large display type,
  tabular numbers in the plan.
- The hero is centered: a two-line statement, one black pill, one quiet text
  link, then the plan window. The detailed plan gets its own paper band below.
- The privacy section uses a dark permission window. The page stays white.
- Blumi stays a plain white circle with two round dots. On a white page, the
  white circle sits on a small dark app tile, so it stays visible.
- One entrance for the page. The detailed plan writes in when it reaches the
  screen and can be replayed. Nothing else loops.

The visual direction follows concepts from
[VoiceOS](https://www.voiceos.com/): the calm white field, the oversized centered
headline, one black pill, and a large product window near the fold. It is not a
copy. The wordmark, the plan, the dark permission sheet, the ember accent and the
Blumi are Blumi's own. There is no VoiceOS logo, copy, orb, blue palette, YC badge
or desktop wallpaper on the page.

## The design skill

The build follows [Impeccable](https://github.com/pbakaus/impeccable) by Paul
Bakaus (Apache 2.0). The rules that shaped it:

- One accent, used for real state, not decoration.
- No eyebrow labels above headings. The heading carries its own weight.
- No glass or blur as decoration. No gradient text. No gloss.
- One authored motion, with a reduced-motion path.
- Body and small text at 4.5:1 contrast or better.
- Declare elevation once: a border or a shadow, not both.
- Real controls, real form states, visible focus.

The earlier unslop pass (Damir Sokolovsky, CC BY 4.0) still informs the flat
surfaces and the one-accent rule.

## The font

`assets/fonts/schibsted-grotesk.woff2` is **Schibsted Grotesk**, under the SIL
Open Font License 1.1. It is self-hosted so the page needs no font request.

Schibsted Grotesk keeps the clean, modern grotesque the page needs, with
character in the a, t and g.

## What is in here

```text
blumi/
├── index.html                 structure and copy
├── serve.cjs                  zero-dependency local server
├── README.md
├── FILE-TREE.md
├── assets/
│   ├── favicon.svg            white Blumi on an ink tile
│   ├── icons.svg              the line icons used on the page
│   └── fonts/
│       └── schibsted-grotesk.woff2  self-hosted variable font
├── css/
│   ├── tokens.css             colour, type, layout, motion
│   ├── base.css               reset, font face, type, buttons
│   ├── motion.css             one entrance and the plan replay
│   ├── nav.css                white sticky bar and mobile sheet
│   ├── hero.css               hero, today window, why column
│   ├── steps.css              centered four-step section
│   ├── plan.css               paper band, detailed plan, replay
│   ├── reading.css            the app table
│   ├── privacy.css            copy and the dark permission window
│   ├── closing.css            early-access form and footer
│   └── mascot.css             the white circle and two eyes
└── js/
    ├── main.js                boot
    ├── mascot.js              builds Blumi, blinks, eyes follow the pointer
    ├── nav.js                 active link and mobile menu
    ├── reveal.js              scroll reveals
    ├── plan.js                plan entrance and replay
    └── waitlist.js            email check and preview success state
```

## Editing

- **Copy and links:** `index.html`.
- **Colour and type:** `css/tokens.css`.
- **Sections:** each has its own stylesheet, so a change stays local.
- **Icons:** add a symbol to `assets/icons.svg`, then call it with
  `<svg><use href="assets/icons.svg#i-name"></use></svg>`.
- **Blumi:** the white circle is built by `js/mascot.js` and styled in
  `css/mascot.css`. Keep it plain: two dots, a blink, no mouth, no gradient.

## Honest notes

- The early access form is a **design preview**. It checks the address and shows
  the success state. It sends nothing and stores nothing.
- The plan window is a preview. No calendar is connected on this page.
- The app list is the first wave Blumi is being built for, not a promise that all
  nine are live today.
- Motion respects `prefers-reduced-motion`. Keyboard focus is visible. The
  decorative Blumi marks are hidden from screen readers.

## Browser support

Current Chrome, Safari, Firefox and Edge. The page uses ES modules and
`clamp()`. No backdrop filter, no external image, no network font request.
