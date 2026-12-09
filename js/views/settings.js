
'use strict';

// Remote save settings
function syncPanel(redraw) {
  const info = Sync.info;
  const box = el('div');

  if (sandbox) {
    box.append(
      el('p', {
        className: 'muted',
        textContent: 'Remote save is paused and locked in test mode.'
      })
    );
    return box;
  }

  if (info.code) {
    const code = el('input', {
      type: 'password',
      value: info.code,
      readOnly: true
    });

    code.setAttribute('aria-label', 'Sync code');

    box.append(
      el('p', {
        className: 'muted',
        textContent: 'Server: ' + info.url
      }),
      code,

      btn('Show', () => {
        code.type = code.type === 'password' ? 'text' : 'password';
      }),

      btn('Copy', () => navigator.clipboard?.writeText(info.code)),

      el('p', {
        className: 'muted',
        textContent: 'Photos on daily pages stay in this browser and are not remote saved. Use a JSON backup to move them.'
      }),

      el('p', {
        className: 'muted',
        textContent: 'Keep this code private. Anyone who has it can read and change your notes. Use it with the same server address to load your notes on another device.'
      }),

      el('p', {
        className: 'muted sync-status',
        textContent: 'Remote save: ' + info.message
      }),

      btn('Save now', () => Sync.now(), {
        className: 'primary'
      }),

      btn('Disconnect', () => {
        Sync.disconnect();
        redraw();
      })
    );

  } else {
    let url = location.protocol.startsWith('http')
      ? location.origin
      : 'http://127.0.0.1:3000';

    let code = '';

    box.append(
      el('div', { className: 'form' },
        field('Server address', url, v => url = v),
        field(
          'Sync code (leave empty to make a new one)',
          '',
          v => code = v,
          'password'
        )
      ),

      btn('Turn on remote save', () => {
        if (!/^https?:\/\//.test(url.trim())) {
          return alert('The server address must start with http:// or https://');
        }

        if (code.trim() && code.trim().length < 32) {
          return alert('A sync code is at least 32 characters.');
        }

        Sync.connect(url, code.trim() || Sync.newCode());
        redraw();

      }, {
        className: 'primary'
      }),

      el('p', {
        className: 'muted',
        textContent: 'Needs the vayro server (see README.md).'
      })
    );
  }

  return box;
}


// Google Calendar connections through Composio

function connectionsPanel() {
  const box = el('div', { className: 'account' });

  const status = el('p', {
    className: 'muted',
    role: 'status',
    textContent: 'Connect your Google Calendar to let VAYRO plan around your events.'
  });

  const connect = btn('Connect Google Calendar', async () => {
    if (!Account.signedIn) {
      status.textContent = 'Please sign in to VAYRO first.';
      return;
    }

    // Open the new tab immediately to avoid popup blockers.
    const authTab = window.open('about:blank', '_blank');

    if (!authTab) {
      status.textContent = 'Popup blocked. Please allow popups for VAYRO and try again.';
      return;
    }

    // Prevent the new page from controlling the original tab.
    authTab.opener = null;

    connect.disabled = true;
    connect.textContent = 'Connecting...';
    status.textContent = 'Preparing Google Calendar connection...';

    try {
      const config = Account.config();
      const accessToken = await Account.token();

      if (!accessToken) {
        throw new Error('Please sign in again.');
      }

      const response = await fetch(
        `${config.url}/functions/v1/plan-day`,
        {
          method: 'POST',
          headers: {
            'apikey': config.key,
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            action: 'connect_google'
          })
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Connection failed.');
      }

      if (!result.redirect_url) {
        throw new Error('No connection URL received.');
      }

      // Send the new tab to Google's authorization flow.
      authTab.location.replace(result.redirect_url);

      status.textContent = 'Google Calendar authorization opened in a new tab.';

    } catch (error) {
      console.error('Google Calendar connection error:', error);

      if (!authTab.closed) {
        authTab.close();
      }

      status.textContent = error.message;
      connect.disabled = false;
      connect.textContent = 'Try again';
    }

  }, {
    className: 'primary'
  });


const checkCalendar = btn("Check today's calendar", async () => {
  try {
    checkCalendar.disabled = true;
    status.textContent = "Reading your calendar...";

    const config = Account.config();
    const accessToken = await Account.token();

    const start = new Date();
    start.setHours(0, 0, 0, 0);

    const end = new Date(start);
    end.setDate(end.getDate() + 1);

    const response = await fetch(
      `${config.url}/functions/v1/plan-day`,
      {
        method: "POST",
        headers: {
          "apikey": config.key,
          "Authorization": `Bearer ${accessToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          action: "calendar_events",
          timeMin: start.toISOString(),
          timeMax: end.toISOString()
        })
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Calendar request failed.");
    }

    status.textContent = result.count
      ? `${result.count} events found today: ${result.events.slice(0, 3).map(e => e.title).join(", ")}`
      : "Calendar connected! No events found today.";

  } catch (error) {
    status.textContent = error.message;
  } finally {
    checkCalendar.disabled = false;
  }
}, { className: "primary" });

box.append(connect, checkCalendar, status);
return box;
}



// Settings screen
let themesOpen = false;

function settings(m) {
  const s = state.settings;

  m.append(
    el('h1', {
      textContent: 'Settings'
    }),

    // Customize
    el('h3', {
      textContent: 'Customize'
    }),

    el('p', {
      className: 'muted',
      textContent: 'Show only what you use. Hiding a section keeps everything in it.'
    }),

    sectionPicker(render),

    el('details', {
      open: themesOpen,
      ontoggle() {
        themesOpen = this.open;
      }
    },
      el('summary', {
        textContent: 'Theme and look: ' + s.theme
      }),

      themeGrid(render),
      lookControls(render)
    ),

    // Personal settings
    el('h3', {
      textContent: 'You'
    }),

    field('Your name', s.userName, v => {
      s.userName = v;
      save();
    }),

    ' ',

    choose(
      'Offer day wrap-up from',
      [
        ['16', '4 PM'],
        ['18', '6 PM'],
        ['20', '8 PM'],
        ['22', '10 PM']
      ],
      s.dayEnd,
      v => {
        s.dayEnd = v;
        save();
      }
    ),

    el('p', {},
      check(
        'Open straight into my last page',
        s.straight,
        v => {
          s.straight = v;
          save();
        }
      )
    ),

    // Connections
    el('h3', {
      textContent: 'Connections'
    }),

    connectionsPanel(),

    // Remote save
    el('h3', {
      textContent: 'Remote save'
    }),

    syncPanel(render),

    // Backup
    el('h3', {
      textContent: 'Backup'
    }),

    el('div', {
      className: 'form'
    },
      btn('Export backup (JSON)', exportJSON, {
        className: 'primary'
      }),

      btn('Export notes (Markdown)', exportMarkdown)
    ),

    el('p', {},
      importButton()
    ),

    // Other settings
    btn('Run setup again', () => onboard(1)),
    ' ',
    btn('Admin', () => go('admin'))
  );
}
