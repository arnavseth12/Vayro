'use strict';

let settingsField = 0;

// One field, one row, with the label always visible above it.
function settingsRow(labelText, control, hint = '') {
  const id = control.id || 'setting-' + (++settingsField);

  control.id = id;

  const row = el(
    'div',
    { className: 'setting' },
    el('label', { htmlFor: id, textContent: labelText }),
    control
  );

  if (hint) {
    row.append(el('p', { className: 'muted', textContent: hint }));
  }

  return row;
}

function settingsInput(labelText, value, oninput, type = 'text') {
  const input = el('input', { type, value: value || '' });

  input.oninput = () => oninput(input.value);
  return settingsRow(labelText, input);
}

function settingsSelect(labelText, options, value, onchange) {
  const select = el(
    'select',
    {},
    ...options.map(([v, text]) => el('option', { value: v, textContent: text }))
  );

  select.value = value;
  select.onchange = () => onchange(select.value);

  return settingsRow(labelText, select);
}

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

    box.append(
      el('p', {
        className: 'muted',
        textContent: 'Server: ' + info.url
      }),

      settingsRow('Sync code', code),

      el(
        'div',
        { className: 'form' },
        btn('Show', () => {
          code.type = code.type === 'password' ? 'text' : 'password';
        }),
        btn('Copy', () => navigator.clipboard?.writeText(info.code))
      ),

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

      el(
        'div',
        { className: 'form' },
        btn('Save now', () => Sync.now(), { className: 'primary' }),
        btn('Disconnect', () => {
          Sync.disconnect();
          redraw();
        })
      )
    );

  } else {
    let url = location.protocol.startsWith('http')
      ? location.origin
      : 'http://127.0.0.1:3000';

    let code = '';

    const server = el('input', { type: 'text', value: url });
    const syncCode = el('input', { type: 'password', value: '' });

    server.oninput = () => url = server.value;
    syncCode.oninput = () => code = syncCode.value;

    box.append(
      settingsRow('Server address', server),
      settingsRow(
        'Sync code',
        syncCode,
        'Leave it empty to make a new code.'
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

    el(
      'div',
      { className: 'settings-rows' },

      settingsInput('Your name', s.userName, v => {
        s.userName = v;
        save();
      }),

      settingsSelect(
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

      el(
        'div',
        { className: 'setting check' },
        check(
          'Open straight into my last page',
          s.straight,
          v => {
            s.straight = v;
            save();
          }
        )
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
    el('div', { className: 'form' },
      btn('Run setup again', () => onboard(1)),
      btn('Admin', () => go('admin'))
    )
  );
}
