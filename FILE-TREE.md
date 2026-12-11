<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Blumi — a plan for today</title>
  <meta name="description" content="Blumi reads your calendar, tasks, mail and messages, then writes one calm plan for today. It protects your best hour, moves what can wait, and tells you why.">
  <meta name="theme-color" content="#ffffff">
  <meta name="color-scheme" content="light">
  <meta property="og:title" content="Blumi — a plan for today">
  <meta property="og:description" content="One calm plan for today, from everything you have.">
  <meta property="og:type" content="website">
  <link rel="icon" type="image/svg+xml" href="assets/favicon.svg">
  <link rel="preload" href="assets/fonts/schibsted-grotesk.woff2" as="font" type="font/woff2" crossorigin>

  <script>document.documentElement.classList.add('js')</script>

  <link rel="stylesheet" href="css/tokens.css">
  <link rel="stylesheet" href="css/base.css">
  <link rel="stylesheet" href="css/motion.css">
  <link rel="stylesheet" href="css/nav.css">
  <link rel="stylesheet" href="css/hero.css">
  <link rel="stylesheet" href="css/steps.css">
  <link rel="stylesheet" href="css/plan.css">
  <link rel="stylesheet" href="css/reading.css">
  <link rel="stylesheet" href="css/privacy.css">
  <link rel="stylesheet" href="css/closing.css">
  <link rel="stylesheet" href="css/mascot.css">
  <link rel="stylesheet" href="css/glass.css">
  <link rel="stylesheet" href="css/theme.css">
  <script>
    try {
      var t = localStorage.getItem('blumi-theme');
      if (t === 'dark' || t === 'light') document.documentElement.dataset.theme = t;
    } catch (error) {}
  </script>
</head>

<body id="top">
  <a class="skip-link" href="#main">Skip to content</a>

  <header class="nav" id="nav">
    <div class="nav__inner">
      <a class="brand" href="#top" aria-label="Blumi, back to top">
        <span class="brand__tile" aria-hidden="true"><span data-mascot data-size="21"></span></span>
        <span>Blumi</span>
      </a>

      <nav class="nav__links" aria-label="Main">
        <a class="nav__link" href="#how">How it works</a>
        <a class="nav__link" href="#plan">The plan</a>
        <a class="nav__link" href="#reading">What it reads</a>
        <a class="nav__link" href="#privacy">Privacy</a>
      </nav>

      <div class="nav__actions">
        <div class="theme-switch" role="group" aria-label="Theme">
          <button class="theme-switch__btn" type="button" data-set-theme="light" aria-pressed="true" aria-label="Light theme">
            <svg aria-hidden="true"><use href="assets/icons.svg#i-sun"></use></svg>
          </button>
          <button class="theme-switch__btn" type="button" data-set-theme="dark" aria-pressed="false" aria-label="Dark theme">
            <svg aria-hidden="true"><use href="assets/icons.svg#i-moon"></use></svg>
          </button>
        </div>
        <a class="btn btn--primary btn--small" href="app.html">Open Blumi</a>
        <button class="nav__burger" id="navBurger" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="navSheet">
          <span></span><span></span><span></span>
        </button>
      </div>
    </div>

    <div class="nav__sheet" id="navSheet">
      <div class="nav__sheet-inner">
        <a class="nav__sheet-link" href="#how">How it works</a>
        <a class="nav__sheet-link" href="#plan">The plan</a>
        <a class="nav__sheet-link" href="#reading">What it reads</a>
        <a class="nav__sheet-link" href="#privacy">Privacy</a>
        <a class="btn btn--primary btn--block" href="app.html">Open Blumi</a>
      </div>
    </div>
  </header>

  <main id="main">

    <!-- ==================================================================
         Hero
         ================================================================== -->
    <section class="hero" aria-labelledby="heroTitle">
      <div class="wrap hero__copy">
        <h1 class="hero__title" id="heroTitle" data-reveal>
          <span>A plan for the one day</span>
          <span>in front of you.</span>
        </h1>

        <p class="hero__sub" data-reveal style="--delay: 60ms">
          Blumi reads your calendar, tasks, mail and messages, then writes one calm
          plan for today. It protects your best hour, moves what can wait, and tells
          you why.
        </p>

        <div class="hero__actions" data-reveal style="--delay: 120ms">
          <a class="btn btn--primary" href="app.html">
            Start Blumi
            <svg aria-hidden="true"><use href="assets/icons.svg#i-arrow"></use></svg>
          </a>
          <a class="hero__link" href="#plan">
            See the full day
            <svg aria-hidden="true"><use href="assets/icons.svg#i-arrow-down"></use></svg>
          </a>
        </div>

        <p class="hero__meta" data-reveal style="--delay: 180ms">$9 a month · cancel any time</p>
      </div>

      <div class="wrap demo-wrap">
        <div class="demo" data-reveal style="--delay: 220ms">
          <div class="demo__bar">
            <span class="demo__brand">
              <span data-mascot data-size="19"></span>
              Blumi
            </span>
            <span class="demo__meta">Today · Preview</span>
          </div>

          <div class="demo__screen">
            <div class="today">
              <header class="today__head">
                <div>
                  <p class="today__date">Thursday 10 December</p>
                  <p class="today__title">Today</p>
                </div>
                <p class="today__status">
                  <svg aria-hidden="true"><use href="assets/icons.svg#i-refresh"></use></svg>
                  <span>
                    <strong>Replanned at 12:04</strong>
                    <span>Standup moved to 10:30</span>
                  </span>
                </p>
              </header>

              <div class="today__summary">
                <span>9 blocks</span>
                <span>5h 15m planned</span>
                <span>1 change today</span>
              </div>

              <div class="today__body">
                <ol class="today__list">
                  <li class="today__row">
                    <time datetime="2026-12-10T08:30">08:30</time>
                    <span class="today__rail" aria-hidden="true"><i></i></span>
                    <div>
                      <p class="today__rowtitle">Deep work — pitch deck</p>
                      <p class="today__why">Your best hour, and the deck is due at 14:00.</p>
                    </div>
                    <span class="today__dur">90 min</span>
                  </li>

                  <li class="today__row today__row--moved">
                    <time datetime="2026-12-10T10:30">10:30</time>
                    <span class="today__rail" aria-hidden="true"><i></i></span>
                    <div>
                      <p class="today__rowtitle">Standup</p>
                      <p class="today__why">Moved from 10:00. The deep work block stays whole.</p>
                    </div>
                    <span class="today__dur">15 min</span>
                  </li>

                  <li class="today__row">
                    <time datetime="2026-12-10T13:30">13:30</time>
                    <span class="today__rail" aria-hidden="true"><i></i></span>
                    <div>
                      <p class="today__rowtitle">Q1 summary — first pass</p>
                      <p class="today__why">One clear hour before the 14:00 send.</p>
                    </div>
                    <span class="today__dur">60 min</span>
                  </li>

                  <li class="today__row">
                    <time datetime="2026-12-10T15:30">15:30</time>
                    <span class="today__rail" aria-hidden="true"><i></i></span>
                    <div>
                      <p class="today__rowtitle">Review with Sam</p>
                      <p class="today__why">The Meet link is ready.</p>
                    </div>
                    <span class="today__dur">30 min</span>
                  </li>
                </ol>

                <aside class="today__aside" aria-label="Why this day is ordered this way">
                  <p class="today__aside-label">Why this order</p>

                  <div class="today__fact">
                    <p class="today__fact-head">Best hour <span>08:30</span></p>
                    <p>Your first clear hour goes to the pitch deck.</p>
                  </div>
                  <div class="today__fact">
                    <p class="today__fact-head">Protected <span>90 min</span></p>
                    <p>The deep work block stays whole.</p>
                  </div>
                  <div class="today__fact">
                    <p class="today__fact-head">Moved <span>1</span></p>
                    <p>Standup moved to 10:30, after the deep work.</p>
                  </div>
                </aside>
              </div>

              <footer class="today__foot">
                <span>A preview of a real day. No calendar is connected.</span>
                <a href="#plan">
                  See the full day
                  <svg aria-hidden="true"><use href="assets/icons.svg#i-arrow"></use></svg>
                </a>
              </footer>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ==================================================================
         How it works
         ================================================================== -->
    <section class="section steps" id="how" aria-labelledby="howTitle">
      <div class="wrap">
        <div class="steps__head">
          <h2 class="h2" id="howTitle" data-reveal>It reads, decides, and keeps the day current.</h2>
          <p class="steps__lead" data-reveal style="--delay: 60ms">
            No new inbox. No setup ritual. Connect the apps you already use, and Blumi
            does the joining up.
          </p>
        </div>

        <ol class="steps__grid">
          <li class="step" data-reveal>
            <span class="step__num" aria-hidden="true">01</span>
            <h3>Connect</h3>
            <p>
              Give Blumi read access to the calendar, tasks, mail and messages you
              already use. Nothing is written, sent or deleted.
            </p>
            <p class="step__facts">Calendar · Tasks · Mail · Messages</p>
          </li>

          <li class="step" data-reveal style="--delay: 60ms">
            <span class="step__num" aria-hidden="true">02</span>
            <h3>It works out the day</h3>
            <p>
              Deadlines, meetings, travel time and the hours you actually have. Blumi
              picks the work that fits today and leaves the rest for later.
            </p>
            <p class="step__facts">Deadlines · Meetings · Travel · Buffer</p>
          </li>

          <li class="step" data-reveal style="--delay: 120ms">
            <span class="step__num" aria-hidden="true">03</span>
            <h3>It writes the plan</h3>
            <p>
              One order for the day, with buffer and breaks, and a reason under each
              block. The plan is one page you can keep.
            </p>
            <p class="step__facts">One plan · Reasons · Breaks</p>
          </li>

          <li class="step" data-reveal style="--delay: 180ms">
            <span class="step__num" aria-hidden="true">04</span>
            <h3>It re-plans</h3>
            <p>
              When a meeting moves, the plan moves with it. One line says what changed
              and why, so the rest of the day stays clear.
            </p>
            <p class="step__facts">Moves · Reasons · No rework</p>
          </li>
        </ol>
      </div>
    </section>

    <!-- ==================================================================
         The plan
         ================================================================== -->
    <section class="section plan" id="plan" aria-labelledby="planTitle">
      <div class="wrap plan__grid">
        <div class="plan__intro">
          <h2 class="h2" id="planTitle" data-reveal>Every block has a reason.</h2>
          <p class="lead" data-reveal style="--delay: 60ms">
            Not a list with times. A real order, with buffer, breaks, and a note on why
            each block is there.
          </p>

          <div class="plan__note" data-reveal style="--delay: 120ms">
            <p class="plan__note-label">One change</p>
            <p>Standup moved to 10:30. The deep work block stays whole.</p>
          </div>

          <button class="plan__replay" id="planReplay" type="button" data-reveal style="--delay: 180ms">
            <svg aria-hidden="true"><use href="assets/icons.svg#i-replay"></use></svg>
            Replay the day
          </button>
        </div>

        <liquid-glass-surface class="glass-shell glass-shell--window" radius="24" blur="0.02" displacement="64" saturation="190" aberration="2.4" over-light="false">
        <div class="plan__window" id="planWindow" data-reveal style="--delay: 80ms">
          <header class="plan__top">
            <div>
              <p class="plan__date">Thursday 10 December</p>
              <h3>Today</h3>
            </div>
            <div class="plan__status">
              <svg aria-hidden="true"><use href="assets/icons.svg#i-refresh"></use></svg>
              <span>
                <strong>Replanned at 12:04</strong>
                Standup moved to 10:30
              </span>
            </div>
          </header>

          <div class="plan__summary">
            <span>9 blocks</span>
            <span>5h 15m planned</span>
            <span>1 change today</span>
          </div>

          <ol class="timeline" id="timeline">
            <li class="tl" style="--i: 0">
              <time class="tl__time" datetime="2026-12-10T08:00">08:00</time>
              <span class="tl__rail"><i class="tl__dot"></i></span>
              <div class="tl__body">
                <p class="tl__title">Morning reset</p>
                <p class="tl__why"><span>10 min</span> A slow start, before the first meeting.</p>
              </div>
            </li>

            <li class="tl tl--focus" style="--i: 1">
              <time class="tl__time" datetime="2026-12-10T08:30">08:30</time>
              <span class="tl__rail"><i class="tl__dot"></i></span>
              <div class="tl__body">
                <p class="tl__title">Deep work — pitch deck</p>
                <p class="tl__why"><span>90 min</span> Your best hour, and the deck is due at 14:00.</p>
              </div>
            </li>

            <li class="tl tl--moved" style="--i: 2">
              <time class="tl__time" datetime="2026-12-10T10:30">10:30</time>
              <span class="tl__rail"><i class="tl__dot"></i></span>
              <div class="tl__body">
                <p class="tl__title">Standup</p>
                <p class="tl__why">
                  <span>15 min</span> Moved from 10:00. I kept the deep work whole.
                  <span class="tl__flag">moved</span>
                </p>
              </div>
            </li>

            <li class="tl" style="--i: 3">
              <time class="tl__time" datetime="2026-12-10T11:00">11:00</time>
              <span class="tl__rail"><i class="tl__dot"></i></span>
              <div class="tl__body">
                <p class="tl__title">Inbox, once</p>
                <p class="tl__why"><span>30 min</span> One pass, then out.</p>
              </div>
            </li>

            <li class="tl tl--break tl--optional" style="--i: 4">
              <time class="tl__time" datetime="2026-12-10T12:30">12:30</time>
              <span class="tl__rail"><i class="tl__dot"></i></span>
              <div class="tl__body">
                <p class="tl__title">Lunch away from the desk</p>
                <p class="tl__why"><span>45 min</span> Protected.</p>
              </div>
            </li>

            <li class="tl tl--focus" style="--i: 5">
              <time class="tl__time" datetime="2026-12-10T13:30">13:30</time>
              <span class="tl__rail"><i class="tl__dot"></i></span>
              <div class="tl__body">
                <p class="tl__title">Q1 summary — first pass</p>
                <p class="tl__why"><span>60 min</span> One clear hour before the 14:00 send.</p>
              </div>
            </li>

            <li class="tl tl--break tl--optional" style="--i: 6">
              <time class="tl__time" datetime="2026-12-10T15:00">15:00</time>
              <span class="tl__rail"><i class="tl__dot"></i></span>
              <div class="tl__body">
                <p class="tl__title">Walk outside</p>
                <p class="tl__why"><span>20 min</span> You keep skipping this one.</p>
              </div>
            </li>

            <li class="tl" style="--i: 7">
              <time class="tl__time" datetime="2026-12-10T15:30">15:30</time>
              <span class="tl__rail"><i class="tl__dot"></i></span>
              <div class="tl__body">
                <p class="tl__title">Review with Sam</p>
                <p class="tl__why"><span>30 min</span> The Meet link is ready.</p>
              </div>
            </li>

            <li class="tl tl--optional" style="--i: 8">
              <time class="tl__time" datetime="2026-12-10T16:30">16:30</time>
              <span class="tl__rail"><i class="tl__dot"></i></span>
              <div class="tl__body">
                <p class="tl__title">Close the day</p>
                <p class="tl__why"><span>15 min</span> Write down what is left, then stop.</p>
              </div>
            </li>
          </ol>

          <footer class="plan__foot">
            <p>A preview of a real day. No calendar is connected on this page.</p>
          </footer>
        </div>
        </liquid-glass-surface>
      </div>
    </section>

    <!-- ==================================================================
         What it reads
         ================================================================== -->
    <section class="section reading" id="reading" aria-labelledby="readingTitle">
      <div class="wrap reading__grid">
        <div class="reading__intro">
          <h2 class="h2" id="readingTitle" data-reveal>Only what you connect.</h2>
          <p class="lead" data-reveal style="--delay: 60ms">
            Blumi starts with read access. It never writes, sends or deletes anything
            until you allow it, app by app.
          </p>
          <a class="text-link" href="#privacy" data-reveal style="--delay: 120ms">
            How access works
            <svg aria-hidden="true"><use href="assets/icons.svg#i-arrow"></use></svg>
          </a>
        </div>

        <div class="reading__table" data-reveal style="--delay: 80ms">
          <div class="reading__head" aria-hidden="true">
            <span></span>
            <span>App</span>
            <span>What Blumi reads</span>
            <span>Access</span>
          </div>

          <ul class="reading__list">
            <li class="reading__row">
              <svg class="reading__icon" aria-hidden="true"><use href="assets/icons.svg#i-calendar"></use></svg>
              <span class="reading__name">Google Calendar</span>
              <span class="reading__what">Meetings, travel time and the gaps between them</span>
              <span class="reading__access">Read</span>
            </li>
            <li class="reading__row">
              <svg class="reading__icon" aria-hidden="true"><use href="assets/icons.svg#i-mail"></use></svg>
              <span class="reading__name">Gmail</span>
              <span class="reading__what">Deadlines, requests and replies that change the day</span>
              <span class="reading__access">Read</span>
            </li>
            <li class="reading__row">
              <svg class="reading__icon" aria-hidden="true"><use href="assets/icons.svg#i-task"></use></svg>
              <span class="reading__name">Google Tasks</span>
              <span class="reading__what">Due dates and the things you keep moving</span>
              <span class="reading__access">Read</span>
            </li>
            <li class="reading__row">
              <svg class="reading__icon" aria-hidden="true"><use href="assets/icons.svg#i-message"></use></svg>
              <span class="reading__name">Slack</span>
              <span class="reading__what">Asks, updates and the promises you made in chat</span>
              <span class="reading__access">Read</span>
            </li>
            <li class="reading__row">
              <svg class="reading__icon" aria-hidden="true"><use href="assets/icons.svg#i-message"></use></svg>
              <span class="reading__name">Microsoft Teams</span>
              <span class="reading__what">The same, for teams that live in Teams</span>
              <span class="reading__access">Read</span>
            </li>
            <li class="reading__row">
              <svg class="reading__icon" aria-hidden="true"><use href="assets/icons.svg#i-mail"></use></svg>
              <span class="reading__name">Outlook</span>
              <span class="reading__what">Mail and calendar for Microsoft accounts</span>
              <span class="reading__access">Read</span>
            </li>
            <li class="reading__row">
              <svg class="reading__icon" aria-hidden="true"><use href="assets/icons.svg#i-task"></use></svg>
              <span class="reading__name">ClickUp</span>
              <span class="reading__what">Tasks, owners and dates</span>
              <span class="reading__access">Read</span>
            </li>
            <li class="reading__row">
              <svg class="reading__icon" aria-hidden="true"><use href="assets/icons.svg#i-video"></use></svg>
              <span class="reading__name">Google Meet</span>
              <span class="reading__what">Links and start times</span>
              <span class="reading__access">Read</span>
            </li>
            <li class="reading__row">
              <svg class="reading__icon" aria-hidden="true"><use href="assets/icons.svg#i-message"></use></svg>
              <span class="reading__name">WhatsApp Business</span>
              <span class="reading__what">Client messages and appointments</span>
              <span class="reading__access">Read</span>
            </li>
          </ul>

          <p class="reading__note">
            More apps are on the way. The first wave covers calendar, tasks, mail, chat
            and meetings.
          </p>
        </div>
      </div>
    </section>

    <!-- ==================================================================
         Privacy
         ================================================================== -->
    <section class="section privacy" id="privacy" aria-labelledby="privacyTitle">
      <div class="wrap privacy__grid">
        <div class="privacy__intro">
          <h2 class="h2" id="privacyTitle" data-reveal>Read access first.</h2>
          <p class="lead" data-reveal style="--delay: 60ms">
            Write access is off until you allow it, app by app. Blumi is built to plan
            from your day, not to act in it.
          </p>

          <div class="privacy__list" data-reveal style="--delay: 120ms">
            <div class="privacy__item">
              <svg aria-hidden="true"><use href="assets/icons.svg#i-check"></use></svg>
              <div>
                <h3>You pick the apps</h3>
                <p>Disconnect one and Blumi loses access to it.</p>
              </div>
            </div>
            <div class="privacy__item">
              <svg aria-hidden="true"><use href="assets/icons.svg#i-check"></use></svg>
              <div>
                <h3>Write access is opt-in</h3>
                <p>By default, nothing is sent, moved or deleted for you.</p>
              </div>
            </div>
            <div class="privacy__item">
              <svg aria-hidden="true"><use href="assets/icons.svg#i-check"></use></svg>
              <div>
                <h3>The plan can leave with you</h3>
                <p>Export or delete your data from the app.</p>
              </div>
            </div>
          </div>
        </div>

        <div class="permission" data-reveal style="--delay: 80ms">
          <div class="permission__head">
            <h3>Permissions</h3>
            <span>3 apps connected</span>
          </div>

          <div class="permission__rows">
            <div class="permission__row">
              <svg aria-hidden="true"><use href="assets/icons.svg#i-calendar"></use></svg>
              Google Calendar
              <span class="permission__value">Read</span>
            </div>
            <div class="permission__row">
              <svg aria-hidden="true"><use href="assets/icons.svg#i-mail"></use></svg>
              Gmail
              <span class="permission__value">Read</span>
            </div>
            <div class="permission__row">
              <svg aria-hidden="true"><use href="assets/icons.svg#i-task"></use></svg>
              Google Tasks
              <span class="permission__value">Read</span>
            </div>
            <div class="permission__row permission__row--write">
              <svg aria-hidden="true"><use href="assets/icons.svg#i-lock"></use></svg>
              Write access
              <span class="permission__value">Off</span>
            </div>
          </div>

          <p class="permission__foot">Change this at any time in Settings.</p>
        </div>
      </div>
    </section>

    <!-- ==================================================================
         Early access
         ================================================================== -->
    <section class="access" id="access" aria-labelledby="accessTitle">
      <div class="wrap access__inner">
        <h2 class="access__title" id="accessTitle" data-reveal>Get the first plan.</h2>
        <p class="access__lead" data-reveal style="--delay: 60ms">
          Blumi is in a private build. Leave your email and we will send one note when
          it is ready to try.
        </p>

        <div class="access__formwrap" id="accessFormWrap" data-reveal style="--delay: 120ms">
          <form class="access__form" id="accessForm" novalidate>
            <label class="visually-hidden" for="accessEmail">Your email</label>
            <input class="access__input" id="accessEmail" name="email" type="email"
                   inputmode="email" autocomplete="email" aria-describedby="accessError accessFine"
                   placeholder="you@example.com" required>
            <button class="btn btn--primary" type="submit">Join the list</button>
          </form>
          <p class="access__error" id="accessError" role="alert"></p>
          <p class="access__fine" id="accessFine">One email when it is ready. This form is a preview, so nothing is sent yet.</p>

          <div class="access__done" aria-live="polite">
            <span class="access__check">
              <svg aria-hidden="true"><use href="assets/icons.svg#i-check"></use></svg>
            </span>
            <span>
              <strong>You are on the list</strong>
              <small>This is a preview form. Nothing was sent or stored.</small>
            </span>
          </div>
        </div>
      </div>
    </section>
  </main>

  <footer class="footer">
    <div class="wrap footer__inner">
      <div class="footer__brand">
        <a class="brand" href="#top" aria-label="Blumi, back to top">
          <span class="brand__tile brand__tile--small" aria-hidden="true"><span data-mascot data-size="19"></span></span>
          <span>Blumi</span>
        </a>
        <span class="footer__tag">One plan for today.</span>
      </div>

      <nav class="footer__links" aria-label="Footer">
        <a href="#how">How it works</a>
        <a href="#plan">The plan</a>
        <a href="#reading">What it reads</a>
        <a href="#privacy">Privacy</a>
      </nav>

      <p class="footer__copyright">© 2026 Blumi</p>
    </div>
  </footer>

  <script src="js/theme.js"></script>
  <script type="module" src="js/liquid-glass.js"></script>
  <script type="module" src="js/main.js"></script>
</body>
</html>
