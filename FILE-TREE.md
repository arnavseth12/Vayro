# Blumi — file tree

```text
blumi/
├── index.html                 scrolling landing page
├── app.html                   daily overview app
├── signin.html                sign-in card
├── billing.html               membership and Stripe checkout
├── serve.cjs                  zero-dependency local server
├── README.md
├── FILE-TREE.md
│
├── assets/
│   ├── favicon.svg
│   ├── icons.svg
│   └── fonts/
│       └── schibsted-grotesk.woff2
│
├── css/
│   ├── tokens.css             colour, type, layout, motion
│   ├── base.css               reset, font face, type, buttons
│   ├── nav.css                landing bar
│   ├── hero.css               landing hero and preview
│   ├── steps.css              how it works
│   ├── plan.css               detailed plan section
│   ├── reading.css            what it reads
│   ├── privacy.css            privacy and permissions
│   ├── closing.css            early access and footer
│   ├── motion.css             landing reveal and replay
│   ├── mascot.css             Blumi ring and faces
│   ├── today.css              app screen
│   ├── signin.css             sign-in screen
│   └── billing.css            membership screen
│
└── js/
    ├── config.js              public Supabase URL and key
    ├── account.js             Auth over REST: password, reset, OAuth, links
    ├── main.js                landing page boot
    ├── today.js               app: sources, plan-day, connections
    ├── signin.js              sign-in form and modes
    ├── billing.js             membership check and Stripe link
    ├── mascot.js              builds Blumi, blink and faces
    ├── nav.js                 landing navigation
    ├── reveal.js              landing scroll reveal
    ├── plan.js                landing plan replay
    └── waitlist.js            landing early-access form
```

## Loaded by `index.html`

- CSS: `tokens`, `base`, `motion`, `nav`, `hero`, `steps`, `plan`, `reading`,
  `privacy`, `closing`, `mascot`.
- Scripts: `main.js` as a module. It imports the other landing modules.

## Loaded by `app.html`

- CSS: `tokens`, `base`, `mascot`, `today`.
- Scripts: `config.js` and `account.js` as classic scripts, then `today.js` as a
  module.

## Loaded by `billing.html`

- CSS: `tokens`, `base`, `mascot`, `signin`, `billing`.
- Scripts: `config.js` and `account.js` as classic scripts, then `billing.js` as
  a module.

## Loaded by `signin.html`

- CSS: `tokens`, `base`, `mascot`, `signin`.
- Scripts: `config.js` and `account.js` as classic scripts, then `signin.js` as a
  module.

## Deploy mapping

The GitHub repo serves from the root. Copy the contents of this folder to the
root: `index.html`, `app.html`, `signin.html`, `billing.html`, `css/`, `js/`,
`assets/`. Merge the `supabase/` folder with the existing one.
