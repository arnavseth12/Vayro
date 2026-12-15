# Blumi — site

The site has four pages:

- `index.html` — the scrolling landing page.
- `app.html` — your daily overview. It reads the connected apps and asks the
  existing `plan-day` Supabase function for one plan.
- `signin.html` — email and password sign-in, plus Google, Apple and GitHub.
- `billing.html` — the $9 a month membership and Stripe checkout.

No build step. HTML, CSS and ES modules. `js/liquid-glass.js` is a prebuilt
bundle of `liquid-glass-react`; the site does not compile it.

## Run it

ES modules need a web address. Do not open `index.html` as a file.

```shell
PORT=4173 node serve.cjs
```

Open **http://127.0.0.1:4173/**.

The app is at **/app.html**, the sign-in screen is at **/signin.html**, and the
membership screen is at **/billing.html**. `app.html` sends a signed-out visitor
to the sign-in screen, and a signed-in visitor without an active membership to
the billing screen.

## Windows app

`desktop/` holds the Windows app (Electron). It carries its own copy of the
site, opens it in its own window, lives in the tray, starts with Windows, plans
the day each morning at 07:00 and sends a Windows note before each block.
The built installer is served at `download/Blumi-Setup.exe`.

Build the installer:

```shell
cd desktop
npm install
npm run build
```

The build writes the installer to a temp folder and copies it to
`download/Blumi-Setup.exe`, so the site's download link always points at the
new build. The `desktop/dist` folder is not used.

What it does:

- Starts with Windows in the tray (`--background`). Closing the window keeps it
  running in the tray; Quit is in the tray menu.
- Plans at 07:00 each morning (time is in the tray menu and the Account view).
  If the computer was off at 07:00, the first start after that plans and notes.
- Sends a note with the first blocks after the morning plan, and a note 10
  minutes before each block starts. Both can be turned off in Account or the
  tray menu. "What's next?" in the tray shows a note at any time.
- Account view gains four desktop rows: Start with Windows, Morning plan,
  Next-step notes and Send a test note.
- The app serves the site on `http://127.0.0.1:43110`. Add
  `http://127.0.0.1:43110/signin.html` to the Supabase Auth redirect allowlist
  so Google and password-reset links can return to the app.

## What works

- The landing page scrolls through all its sections. `Start Blumi` and
  `Open Blumi` open the app.
- The app reads today's events, tasks and message subjects through the deployed
  `plan-day` function, then asks it for `{ blocks, note }`.
- The app shows calendar events and planned blocks on one timeline.
- `Refresh` reads the apps again. `Plan again` in Account uses another AI plan.
- Connections lists nine apps and starts each link: Google Calendar, Gmail,
  Google Tasks, Google Meet, Slack, Microsoft 365 (Outlook), Microsoft Teams,
  ClickUp and WhatsApp Business. It is read-only: Blumi does not send, move or
  delete anything.
- Every plan block has a `reason` and a `priority` (`now`, `today`, `later`).
  The app shows the reason under the block and colours the rail by priority.
- `To do` lists mail and messages from every connected message app. `Open
  email` appears for Gmail and Microsoft 365 subjects. `Dismiss` hides the item
  in this browser.
- A new to-do is saved in this browser only. It is not sent to Google Tasks.
- Signed out, the app shows a clearly marked sample day.

The function limits AI plans to five per user per local day in `plan_runs`
(set `PLAN_DAILY_LIMIT` to change it). The page shows the `429` message when the
limit is reached.

## Sign-in

`js/account.js` uses Supabase Auth over its REST API. It keeps the session in
this browser under `vayro-session-v1`. Passwords never reach Blumi.

- Email and password sign-in needs the Email provider enabled in Supabase.
- Google needs the Google provider enabled.
- The Apple and GitHub buttons call the same OAuth route. They only work after
  you enable those providers in Supabase Auth. Until then, Supabase returns an
  error and the page shows it.
- Create an account may ask the user to confirm the email, depending on the
  Supabase email settings.
- Forgot password sends a reset link. The link returns to `signin.html` and
  opens the new-password form.

Add these to the Supabase Auth redirect allowlist:

- `http://127.0.0.1:4173/signin.html` for local use
- your deployed `/signin.html` address

## Membership and Stripe

The membership page is `billing.html`. A new account goes there after signup.
The app also sends a signed-in user there when no active subscription is found.

Stripe hosts the payment page. The card data never reaches Blumi. The webhook
writes the subscription to Supabase, and the site reads that row.

1. In Stripe, use **Test mode** first. Create a product with a recurring price
   of **$9 a month**. Create a **Payment Link** for that price.
2. In the Payment Link settings, set the after-payment redirect to
   `https://YOUR-SITE/billing.html?success=1`.
3. Copy the Payment Link into `js/config.js`:

   ```js
   stripePaymentLink: 'https://buy.stripe.com/...'
   ```

4. Add a webhook endpoint in Stripe:
   `https://YOUR-PROJECT.supabase.co/functions/v1/stripe-webhook`

   Send these events:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.payment_failed`

5. Run the SQL in `supabase/migrations/20261211000000_subscriptions.sql`.
6. Set the webhook secret and deploy the function:

   ```shell
   supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...
   supabase functions deploy stripe-webhook --no-verify-jwt
   ```

7. Test with card `4242 4242 4242 4242`, any future date and any CVC.

`billing.html?success=1` polls the `subscriptions` table for up to 40 seconds.
When the row is active, it opens the app. The app checks the same row before it
loads. If the check itself fails, the app stays open, so a database outage does
not lock out paying users.

## Liquid glass and theme

All cards use `<liquid-glass-surface>`: the local bundle `js/liquid-glass.js`
wraps the `liquid-glass-react` shader behind the normal HTML, so text, links and
buttons stay real page elements. `css/glass.css` holds the glass surfaces and the
small controls. `css/theme.css` holds the dark theme.

The sun and moon buttons set `data-theme` on `<html>` and save the choice in
`localStorage` under `blumi-theme`. `js/theme.js` reads and writes it; a small
inline script in each page applies the saved theme before first paint.

To rebuild the bundle after changing `scripts/liquid-glass-entry.jsx`:

```shell
npx esbuild scripts/liquid-glass-entry.jsx --bundle --format=esm --minify \
  --jsx=automatic --outfile=blumi/js/liquid-glass.js --loader:.jsx=jsx
```

Attributes on the element: `radius`, `blur`, `displacement`, `saturation`,
`aberration`, `elasticity`, `mode` and `over-light` (`auto` follows the theme).

## Settings

`js/config.js` holds the public Supabase URL and publishable key. These are
public by design. **Never put a `service_role` key in this file.**

The `plan-day` function needs these Supabase secrets:

- `HF_TOKEN` and `HF_MODEL` (optional, defaults to
  `openai/gpt-oss-120b:fireworks-ai`). The token is a Hugging Face access token.
- `COMPOSIO_API_KEY`
- `COMPOSIO_GOOGLE_AUTH_CONFIG_ID`
- `COMPOSIO_GMAIL_AUTH_CONFIG_ID`
- `COMPOSIO_GOOGLETASKS_AUTH_CONFIG_ID`
- `COMPOSIO_GOOGLEMEET_AUTH_CONFIG_ID`
- `COMPOSIO_SLACK_AUTH_CONFIG_ID`
- `COMPOSIO_MICROSOFT_365_AUTH_CONFIG_ID`
- `COMPOSIO_MICROSOFT_TEAMS_AUTH_CONFIG_ID`
- `COMPOSIO_CLICKUP_AUTH_CONFIG_ID`
- `COMPOSIO_WHATSAPP_AUTH_CONFIG_ID`
- `SUPABASE_SERVICE_ROLE_KEY`

Each `COMPOSIO_*_AUTH_CONFIG_ID` is the auth config id of that app in Composio.
An app without its id stays listed but cannot connect. Deploy with:

```shell
supabase functions deploy plan-day
```

The page itself only uses the publishable key. Keep the existing
`supabase/` folder, including `plan_runs` SQL.

## Deploy

The GitHub repo serves the site from the repository root, but this work is in
`blumi/`. Copy the contents of this folder into the repo root:

- `index.html`, `app.html`, `signin.html`, `billing.html`
- `css/`, `js/`, `assets/`
- `supabase/functions/stripe-webhook/` and the new migration

Keep the existing `supabase/` folder. Do not copy `README.md`, `FILE-TREE.md`
or `serve.cjs` over root files unless you want the local server.

If your host can set a publish directory, `blumi/` works as that directory.

## Why the old page was blank

On GitHub, `js/main.js` imported:

```js
import { initNav } from '../js copy/nav.js';
import { initReveal } from '../js copy/reveal.js';
import { initPlan } from '../js copy/plan.js';
import { initWaitlist } from '../js copy/waitlist.js';
```

There is no `js copy` folder. The module failed, so no `is-in` class was added,
and `motion.css` kept every `[data-reveal]` element at `opacity: 0`. The nav and
footer showed; the main section looked blank.

This copy imports the files that exist:

```js
import { initNav } from './nav.js';
import { initReveal } from './reveal.js';
import { initPlan } from './plan.js';
import { initWaitlist } from './waitlist.js';
```

`main.js` also adds `is-in` if one step throws, so a later error cannot blank
the whole page.

## Files

| File | Owns |
| --- | --- |
| `index.html` | The scrolling landing page and its static preview. |
| `app.html` | The app shell: day card, to-do card, connections and account. |
| `signin.html` | The sign-in, create-account and reset card. |
| `billing.html` | The membership page and Stripe checkout. |
| `css/tokens.css` | Colour, type, layout and motion tokens. |
| `css/base.css` | Reset, Schibsted Grotesk, buttons, utilities. |
| `css/nav.css` | The landing page bar. |
| `css/hero.css` | The landing hero and preview window. |
| `css/steps.css` | How it works. |
| `css/plan.css` | The detailed plan section. |
| `css/reading.css` | What it reads. |
| `css/privacy.css` | Privacy and permissions. |
| `css/closing.css` | Early access and footer. |
| `css/mascot.css` | The Blumi ring and faces. |
| `css/today.css` | The app screen. |
| `css/signin.css` | The sign-in screen. |
| `css/billing.css` | The membership screen. |
| `css/glass.css` | Liquid glass surfaces, controls and the theme switch. |
| `css/theme.css` | The dark theme for every page. |
| `js/config.js` | Public Supabase URL and key. |
| `js/account.js` | Supabase Auth over REST, PKCE, password, reset, OAuth. |
| `js/main.js` | Boots the landing page. |
| `js/today.js` | Sources, plan, connections and rendering. |
| `js/signin.js` | The sign-in form and modes. |
| `js/billing.js` | Membership check and Stripe link. |
| `js/mascot.js` | Builds Blumi, blinks and faces. |
| `js/theme.js` | Applies and saves the light or dark theme. |
| `js/liquid-glass.js` | Prebuilt bundle: the `liquid-glass-surface` element. |
| `js/nav.js`, `reveal.js`, `plan.js`, `waitlist.js` | Landing page behaviour. |
| `BOOSTERS.md` | Accelerator, fellowship and credit programs, with dates. |
| `PLAN-2027-2030.md` | The multi-year plan, gates and risks. |
| `REDDIT-POSTS.md` | Reddit drafts and the posting notes. |

## Honest notes

- A sample day is shown when signed out or before any app is connected. It is
  not a real plan.
- The app reads message subjects and metadata, not full email bodies.
- The app is read-only. It does not send, move or delete anything.
- The to-do actions open Gmail or hide the item. There is no draft writer and no
  calendar write in this build.
- A new to-do made in the app stays in this browser.
- The Composio app links and the Hugging Face plan need their secrets. Without
  them the app shows the sample day and a message. Neither was tested with real
  accounts in this build.
