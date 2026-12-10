'use strict';

// Integrations are grouped by what they hold. Calendar and tasks come first.
const VAYRO_INTEGRATIONS = [
  { id: 'google_calendar', name: 'Google Calendar', group: 'calendar' },
  { id: 'outlook', name: 'Outlook', group: 'calendar' },
  { id: 'google_tasks', name: 'Google Tasks', group: 'tasks' },
  { id: 'clickup', name: 'ClickUp', group: 'tasks' },
  { id: 'gmail', name: 'Gmail', group: 'messages' },
  { id: 'slack', name: 'Slack', group: 'messages' },
  { id: 'teams', name: 'Microsoft Teams', group: 'messages' },
  { id: 'google_meet', name: 'Google Meet', group: 'more' },
  { id: 'whatsapp_business', name: 'WhatsApp Business', group: 'more' }
];

const CONNECTION_GROUPS = [
  ['calendar', 'Calendar'],
  ['tasks', 'Tasks'],
  ['messages', 'Messages']
];

async function integrationRequest(body) {
  if (!Account.signedIn) {
    throw new Error('Sign in to VAYRO first.');
  }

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
        apikey: config.key,
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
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
  const box = el('div', { className: 'connections' });
  const gmailResults = el('div', { className: 'integration-results' });
  const rows = new Map();

  const status = el('span', {
    className: 'muted',
    role: 'status',
    textContent: 'Checking your connections...'
  });

  const refreshButton = btn('Refresh', refreshStatuses, {
    className: 'connect-refresh'
  });

  async function refreshStatuses() {
    if (!Account.signedIn) {
      status.textContent = 'Sign in to manage connections.';

      for (const row of rows.values()) {
        row.state.textContent = 'Sign in to connect';
        row.state.title = 'AI planning and connections need a free account.';
        row.button.textContent = 'Connect';
        row.button.disabled = true;
        if (row.scanButton) row.scanButton.disabled = true;
      }

      return;
    }

    status.textContent = 'Checking your connections...';

    try {
      const result = await integrationRequest({
        action: 'integration_status'
      });

      const integrations = Array.isArray(result.integrations)
        ? result.integrations
        : [];

      for (const provider of VAYRO_INTEGRATIONS) {
        const row = rows.get(provider.id);
        const info = integrations.find(item => item.id === provider.id);

        row.state.className = 'connect-state';

        if (!info) {
          row.state.textContent = 'Unavailable';
          row.button.textContent = 'Unavailable';
          row.button.disabled = true;

          if (row.scanButton) row.scanButton.disabled = true;
          continue;
        }

        if (info.error) {
          row.state.textContent = 'Not available';
          row.state.title = info.error;
          row.button.textContent = 'Unavailable';
          row.button.disabled = true;

        } else if (!info.configured) {
          row.state.textContent = 'Setup needed';
          row.state.title =
            "Add this provider's Auth Config ID to Supabase Edge Function secrets.";
          row.button.textContent = 'Setup required';
          row.button.disabled = true;

        } else if (info.connected) {
          row.state.textContent = 'Connected';
          row.state.className = 'connect-state ok';
          row.button.textContent = 'Connected';
          row.button.disabled = true;

        } else {
          row.state.textContent = 'Not connected';
          row.button.textContent = 'Connect';
          row.button.disabled = false;
        }

        if (row.scanButton) {
          row.scanButton.disabled = !info.connected;
        }
      }

      status.textContent = 'Connections updated.';

    } catch (error) {
      console.error('Integration status error:', error);
      status.textContent = error.message;
    }
  }

  async function connectIntegration(providerId) {
    const row = rows.get(providerId);

    if (!row) return;

    // Open the tab immediately to avoid popup blockers.
    const authTab = window.open('about:blank', '_blank');

    if (!authTab) {
      status.textContent =
        'Popup blocked. Allow popups for VAYRO and try again.';
      return;
    }

    authTab.opener = null;

    row.button.disabled = true;
    row.button.textContent = 'Connecting...';
    status.textContent = 'Preparing connection...';

    try {
      const result = await integrationRequest({
        action: 'connect_integration',
        provider: providerId
      });

      if (result.connected) {
        authTab.close();
        status.textContent = 'This account is already connected.';
        await refreshStatuses();
        return;
      }

      if (!result.redirect_url) {
        throw new Error('No authorization URL was returned.');
      }

      authTab.location.replace(result.redirect_url);

      status.textContent =
        'Finish authorization in the new tab, then return here and refresh.';

    } catch (error) {
      console.error('Integration connection error:', error);

      if (!authTab.closed) {
        authTab.close();
      }

      status.textContent = error.message;
      row.button.disabled = false;
      row.button.textContent = 'Try again';
    }
  }

  async function scanGmail() {
    const gmailRow = rows.get('gmail');

    if (gmailRow?.scanButton) {
      gmailRow.scanButton.disabled = true;
      gmailRow.scanButton.textContent = 'Searching...';
    }

    gmailResults.replaceChildren();
    status.textContent = 'Searching recent matching Inbox messages...';

    try {
      const result = await integrationRequest({
        action: 'gmail_scan'
      });

      if (!Array.isArray(result.emails) || !result.emails.length) {
        gmailResults.append(
          el('p', {
            className: 'muted',
            textContent: 'No matching emails were found in the last 30 days.'
          })
        );

        status.textContent = 'Gmail scan completed.';
        return;
      }

      gmailResults.append(
        el('h4', {
          className: 'integration-results-title',
          textContent: `Found ${result.count} matching emails`
        })
      );

      for (const email of result.emails) {
        const subject = email.subject || 'No subject';
        const sender = email.sender || 'Unknown sender';

        const parsedDate = email.date
          ? new Date(email.date)
          : null;

        const dateLabel =
          parsedDate && !Number.isNaN(parsedDate.getTime())
            ? parsedDate.toLocaleString()
            : 'Date unavailable';

        const addButton = btn(
          'Add as VAYRO task',
          () => {
            addTask(`Review email: ${subject}`, dayKey(), false);

            addButton.disabled = true;
            addButton.textContent = 'Added to tasks';

            toast('Email added as a task in VAYRO.');
          }
        );

        const emailCard = el(
          'div',
          { className: 'integration-email' },
          el('strong', { textContent: subject }),
          el('p', { className: 'muted', textContent: `From: ${sender}` }),
          el('p', { className: 'muted', textContent: dateLabel })
        );

        if (email.snippet) {
          emailCard.append(
            el('p', { className: 'muted', textContent: email.snippet })
          );
        }

        emailCard.append(addButton);
        gmailResults.append(emailCard);
      }

      status.textContent =
        'Gmail scan completed. Review the results before adding tasks.';

    } catch (error) {
      console.error('Gmail scan error:', error);

      gmailResults.append(
        el('p', {
          className: 'muted',
          role: 'alert',
          textContent: error.message
        })
      );

      status.textContent = error.message;

    } finally {
      if (gmailRow?.scanButton) {
        gmailRow.scanButton.disabled = false;
        gmailRow.scanButton.textContent = 'Scan recent school emails';
      }
    }
  }

  function providerRow(provider) {
    const state = el('span', {
      className: 'connect-state',
      textContent: 'Checking...'
    });

    const button = btn('Checking...', () => connectIntegration(provider.id), {
      className: 'primary',
      disabled: true
    });

    const row = el(
      'div',
      { className: 'integration-row' },
      el(
        'div',
        { className: 'integration-name' },
        el('strong', { textContent: provider.name }),
        state
      ),
      button
    );

    const item = el('div', { className: 'integration-item' }, row);

    let scanButton = null;

    if (provider.id === 'gmail') {
      scanButton = btn('Scan recent school emails', scanGmail, {
        disabled: true
      });

      item.append(
        el(
          'div',
          { className: 'integration-extra' },
          scanButton,
          el('p', {
            className: 'muted',
            textContent:
              'Searches matching Inbox messages from the last 30 days. ' +
              'Vayro reads message metadata, not full email bodies, and ' +
              'does not send, delete or modify messages.'
          })
        )
      );
    }

    rows.set(provider.id, { state, button, scanButton });

    return item;
  }

  const groups = CONNECTION_GROUPS.map(([id, title]) => {
    const list = VAYRO_INTEGRATIONS.filter(provider => provider.group === id);
    if (!list.length) return null;

    return el(
      'section',
      { className: 'connect-group' },
      el('h4', { textContent: title }),
      ...list.map(providerRow)
    );
  }).filter(Boolean);

  const more = el(
    'details',
    { className: 'connect-more' },
    el('summary', { textContent: 'More' }),
    ...VAYRO_INTEGRATIONS
      .filter(provider => provider.group === 'more')
      .map(providerRow)
  );

  box.append(
    el('p', {
      className: 'muted',
      textContent: 'Connect the services you use. Each connection is authorized separately.'
    }),
    el('div', { className: 'connect-top' }, status, refreshButton),
    ...groups,
    more,
    gmailResults
  );

  refreshStatuses();

  return box;
}
