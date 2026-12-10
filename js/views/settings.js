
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


// -----------------------------------------------------------------------------
// VAYRO Integrations
// -----------------------------------------------------------------------------

const VAYRO_INTEGRATIONS = [
  {
    id: "google_calendar",
    name: "Google Calendar",
    description: "Your calendar events and daily schedule."
  },
  {
    id: "gmail",
    name: "Gmail",
    description: "Find school-related emails and turn them into tasks."
  },
  {
    id: "google_tasks",
    name: "Google Tasks",
    description: "Bring your Google Tasks into VAYRO."
  },
  {
    id: "google_meet",
    name: "Google Meet",
    description: "Access authorized meeting information."
  },
  {
    id: "slack",
    name: "Slack",
    description: "Connect workspace messages and tasks."
  },
  {
    id: "outlook",
    name: "Outlook",
    description: "Connect Microsoft 365 mail and productivity data."
  },
  {
    id: "teams",
    name: "Microsoft Teams",
    description: "Connect authorized Teams messages and meetings."
  },
  {
    id: "clickup",
    name: "ClickUp",
    description: "Bring project tasks and deadlines into VAYRO."
  },
  {
    id: "whatsapp_business",
    name: "WhatsApp Business",
    description: "Connect a WhatsApp Business account."
  }
];

async function integrationRequest(body) {
  if (!Account.signedIn) {
    throw new Error("Sign in to VAYRO first.");
  }

  const config = Account.config();
  const accessToken = await Account.token();

  if (!accessToken) {
    throw new Error("Please sign in again.");
  }

  const response = await fetch(
    `${config.url}/functions/v1/plan-day`,
    {
      method: "POST",
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    }
  );

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      result.error || `Integration request failed (${response.status}).`
    );
  }

  return result;
}

function connectionsPanel() {
  const box = el("div", {
    className: "account"
  });

  const status = el("p", {
    className: "muted",
    role: "status",
    textContent: "Checking your integrations..."
  });

  const cards = el("div", {
    className: "integration-list"
  });

  const gmailResults = el("div", {
    className: "integration-results"
  });

  const rows = new Map();

  // Build the provider cards.
  for (const provider of VAYRO_INTEGRATIONS) {
    const providerStatus = el("p", {
      className: "muted",
      textContent: "Checking connection..."
    });

    const connectButton = btn(
      "Checking...",
      () => connectIntegration(provider.id),
      {
        className: "primary",
        disabled: true
      }
    );

    const children = [
      el("strong", {
        textContent: provider.name
      }),
      el("p", {
        className: "muted",
        textContent: provider.description
      }),
      providerStatus,
      connectButton
    ];

    let scanButton = null;

    if (provider.id === "gmail") {
      scanButton = btn(
        "Scan recent school emails",
        scanGmail,
        {
          className: "primary",
          disabled: true
        }
      );

      children.push(
        scanButton,
        el("p", {
          className: "muted",
          textContent:
            "Searches matching Inbox messages from the last 30 days. " +
            "VAYRO requests message metadata, not full email bodies, " +
            "and does not send, delete, or modify messages."
        })
      );
    }

    const row = el(
      "div",
      { className: "integration-row" },
      ...children
    );

    row.style.padding = "14px 0";
    row.style.borderBottom = "1px solid var(--line)";

    cards.append(row);

    rows.set(provider.id, {
      providerStatus,
      connectButton,
      scanButton
    });
  }

  async function refreshStatuses() {
    if (!Account.signedIn) {
      status.textContent = "Sign in to VAYRO to manage integrations.";
      return;
    }

    status.textContent = "Checking your integrations...";

    try {
      const result = await integrationRequest({
        action: "integration_status"
      });

      const integrations = Array.isArray(result.integrations)
        ? result.integrations
        : [];

      for (const provider of VAYRO_INTEGRATIONS) {
        const row = rows.get(provider.id);

        const info = integrations.find(
          item => item.id === provider.id
        );

        if (!info) {
          row.providerStatus.textContent =
            "Connection status unavailable.";

          row.connectButton.disabled = true;

          if (row.scanButton) {
            row.scanButton.disabled = true;
          }

          continue;
        }

        if (info.error) {
          row.providerStatus.textContent = info.error;

        } else if (!info.configured) {
          row.providerStatus.textContent =
            "Needs setup: add this provider's Auth Config ID " +
            "to Supabase Edge Function secrets.";

        } else if (info.connected) {
          row.providerStatus.textContent = "Connected to VAYRO.";

        } else {
          row.providerStatus.textContent =
            "Not connected yet.";
        }

        row.connectButton.disabled =
          !info.configured || !!info.connected;

        row.connectButton.textContent =
          info.connected
            ? "Connected"
            : info.configured
              ? "Connect"
              : "Setup required";

        if (row.scanButton) {
          row.scanButton.disabled = !info.connected;
        }
      }

      status.textContent =
        "Integration status updated.";

    } catch (error) {
      console.error("Integration status error:", error);
      status.textContent = error.message;
    }
  }

  async function connectIntegration(providerId) {
    const row = rows.get(providerId);

    if (!row) return;

    // Open the tab immediately to avoid popup blockers.
    const authTab = window.open("about:blank", "_blank");

    if (!authTab) {
      status.textContent =
        "Popup blocked. Allow popups for VAYRO and try again.";
      return;
    }

    authTab.opener = null;

    row.connectButton.disabled = true;
    row.connectButton.textContent = "Connecting...";
    status.textContent = "Preparing connection...";

    try {
      const result = await integrationRequest({
        action: "connect_integration",
        provider: providerId
      });

      if (result.connected) {
        authTab.close();
        status.textContent = "This account is already connected.";
        await refreshStatuses();
        return;
      }

      if (!result.redirect_url) {
        throw new Error("No authorization URL was returned.");
      }

      authTab.location.replace(result.redirect_url);

      status.textContent =
        "Finish authorization in the new tab, then return here and refresh connections.";

    } catch (error) {
      console.error("Integration connection error:", error);

      if (!authTab.closed) {
        authTab.close();
      }

      status.textContent = error.message;
      row.connectButton.disabled = false;
      row.connectButton.textContent = "Try again";
    }
  }

  async function scanGmail() {
    const gmailRow = rows.get("gmail");

    if (gmailRow?.scanButton) {
      gmailRow.scanButton.disabled = true;
      gmailRow.scanButton.textContent = "Searching...";
    }

    gmailResults.replaceChildren();

    status.textContent =
      "Searching recent matching Inbox messages...";

    try {
      const result = await integrationRequest({
        action: "gmail_scan"
      });

      if (!Array.isArray(result.emails) || !result.emails.length) {
        gmailResults.append(
          el("p", {
            className: "muted",
            textContent:
              "No matching emails were found in the last 30 days."
          })
        );

        status.textContent = "Gmail scan completed.";
        return;
      }

      gmailResults.append(
        el("h4", {
          textContent: `Found ${result.count} matching emails`
        })
      );

      for (const email of result.emails) {
        const subject = email.subject || "No subject";
        const sender = email.sender || "Unknown sender";

        const parsedDate = email.date
          ? new Date(email.date)
          : null;

        const dateLabel =
          parsedDate && !Number.isNaN(parsedDate.getTime())
            ? parsedDate.toLocaleString()
            : "Date unavailable";

        const addButton = btn(
          "Add as VAYRO task",
          () => {
            addTask(
              `Review email: ${subject}`,
              dayKey(),
              false
            );

            addButton.disabled = true;
            addButton.textContent = "Added to tasks";

            toast("Email added as a task in VAYRO.");
          }
        );

        const emailCard = el(
          "div",
          { className: "integration-email" },
          el("strong", {
            textContent: subject
          }),
          el("p", {
            className: "muted",
            textContent: `From: ${sender}`
          }),
          el("p", {
            className: "muted",
            textContent: dateLabel
          })
        );

        if (email.snippet) {
          emailCard.append(
            el("p", {
              className: "muted",
              textContent: email.snippet
            })
          );
        }

        emailCard.append(addButton);

        emailCard.style.padding = "12px 0";
        emailCard.style.borderBottom = "1px solid var(--line)";

        gmailResults.append(emailCard);
      }

      status.textContent =
        "Gmail scan completed. Review the results before adding tasks.";

    } catch (error) {
      console.error("Gmail scan error:", error);

      gmailResults.append(
        el("p", {
          className: "muted",
          role: "alert",
          textContent: error.message
        })
      );

      status.textContent = error.message;

    } finally {
      if (gmailRow?.scanButton) {
        gmailRow.scanButton.disabled = false;
        gmailRow.scanButton.textContent =
          "Scan recent school emails";
      }
    }
  }

  const refreshButton = btn(
    "Refresh connection status",
    refreshStatuses
  );

  box.append(
    el("p", {
      className: "muted",
      textContent:
        "Connect the services you use. Each connection is authorized separately."
    }),
    refreshButton,
    status,
    cards,
    gmailResults
  );

  refreshStatuses();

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
