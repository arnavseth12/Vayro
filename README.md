# vayro

A calm daily planner: Today, day and week planner, quick capture, habits and routines, goals, life areas and weekly reset. It starts simple; switch on notes, goals, life areas or classes in Settings > Customize. Pick templates on the Community page.

## Quick start

vayro has no packages to install. You only need [Node.js](https://nodejs.org) 18 or newer. From the folder that contains this README, run:

```bash
node server/server.js
```

Then open http://127.0.0.1:3000 in your browser.

## Run it
- Quickest: double-click `index.html`.
- With remote save: install Node.js, run `node server/server.js` in this folder, open http://127.0.0.1:3000,
  then Settings > Remote save > Turn on remote save.

## Daily page
A typewriter for writing about your day. There is no delete or paste. Sound can be turned off.
Saved pages appear in the gallery. Photos are stored in this browser (IndexedDB): they are included in
JSON backups but are **not** copied by remote save.

## Admin and test mode
Open **Settings > Admin** (or open `index.html#admin`) and create a login. There is no default password.
Test mode lets you try onboarding, any setup step or sample data without saving or syncing anything.
The login is stored only in this browser and is not real security: it does not protect or encrypt your data.

## Accounts (sign up and sign in)

vayro uses **Supabase** for accounts. It stores emails and password hashes, handles Google, Apple and GitHub sign-in, and holds each person's saved planner. Nothing else runs on your side: the app stays plain files.

1. Create a free project at supabase.com.
2. In **SQL Editor**, paste and run `supabase/schema.sql`. This creates the table and the rules that let each person see only their own notes.
3. In **Project Settings > API**, copy the Project URL and the `anon` (publishable) key into `js/config.js`. Never use the `service_role` key.
4. In **Authentication > URL Configuration**, set Site URL to where vayro is served (for example `http://localhost:3000`) and add the same address under Redirect URLs. Add your real address when you deploy.
5. In **Authentication > Providers**, switch on Email, then each of Google, Apple and GitHub you want. Each shows the callback URL to paste into that provider's developer console. Remove any provider you do not enable from `providers` in `js/config.js`.
6. Run `node server/server.js` and open http://localhost:3000. The last setup step now creates real accounts.

Good to know:
- Email confirmation is on by default. For quick testing you can turn it off under Authentication > Providers > Email.
- Google, Apple, GitHub and email links need vayro opened from a web address, not a file. Email and password also works from a file.
- Apple needs a paid Apple Developer account. Start with Google and GitHub.
- Supabase's built-in email sender is limited to a few emails an hour. Add your own SMTP before inviting many testers.
- Notes and daily pages save to the account. Photos stay in the browser for now.
- Before sharing publicly, set `adminTools:false` in `js/config.js`, add a privacy page, and follow each provider's official sign-in button rules.
- Signing in on a browser that holds another account's notes downloads a backup and clears them first.
- The Admin screen can point a browser at a different Supabase project for testing without editing files.

## Remote save
Notes save in the browser first, then copy to the server about 2 seconds later.
There are no accounts yet; a random sync code identifies your workspace. Treat it like a password.

By default the server only accepts connections from the same computer. To reach it from other devices,
host it somewhere with HTTPS and a disk that persists, and set `HOST=0.0.0.0`.
Never send the sync code over plain http across a network. Data is stored unencrypted in `server/data/`.

Settings: `PORT`, `HOST`, `vayro_DATA`, `vayro_MAX_WORKSPACES` (default 5; anyone who can reach the
server can create a workspace until the limit is reached). This is a personal-use server, not ready for public sign-ups.

When accounts are added: replace the sync code in `script.js` (`request`) and `server/server.js` (`api`).

## Folders
- `script.js` remote saving
- `assets/typewriter/` typewriter picture layers (key positions are in `js/data/typewriter-layout.js`)
- `css/` styles
- `js/core/` data and helpers
- `js/admin/` local admin login and test mode
- `js/data/` themes and templates (add a template here)
- `js/editor/` block editor and slash commands
- `js/features/` planner, sections, goals, routines, classes, backup
- `js/views/` screens (today, inbox, week, habits, reset...)
- `js/ui/` theme, sidebar, search
- `js/onboarding/` setup steps
- `server/` sync server

## Seeing an old version?
The bottom of the sidebar should say **vayro 2.0**. If not, stop the old server (Ctrl+C), start it again from inside this `vayro` folder, and hard-refresh (Ctrl+Shift+R, or Cmd+Shift+R on a Mac).
If you copied files into your own layout, copy everything, including `assets/typewriter/`.
