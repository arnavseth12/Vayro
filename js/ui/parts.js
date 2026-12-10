
'use strict';

// Small pieces shared by the planner screens.
function toast(message, undo) {
  $('#toast')?.remove();

  const box = el(
    'div',
    { id: 'toast' },
    el('span', { textContent: message })
  );

  box.setAttribute('role', 'status');

  if (undo) {
    box.append(btn('Undo', () => {
      box.remove();
      undo();
    }));
  }

  document.body.append(box);
  setTimeout(() => box.remove(), 6000);
}

// Returns trimmed text, or '' if cancelled or left empty.
const ask = (question, value = '') =>
  (prompt(question, value) || '').trim();

// A text box that adds on Enter or the button.
function adder(placeholder, onAdd, { redraw = true } = {}) {
  const input = field(placeholder, '', () => {});

  const add = () => {
    const v = input.value.trim();
    if (!v) return;

    onAdd(v);
    input.value = '';

    if (redraw) {
      render();
      $(`[aria-label="${CSS.escape(placeholder)}"]`)?.focus();
    }
  };

  input.onkeydown = e => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      add();
    }
  };

  return el('div', { className: 'adder' }, input, btn('Add', add));
}

function datePicker(text, value, onPick) {
  const d = el('input', { type: 'date', value });
  d.setAttribute('aria-label', text);

  // Typing a year fires early (0002, 0020...), so wait for a real one.
  d.onchange = () => {
    if (d.value >= '2000') onPick(d.value);
  };

  return d;
}

function taskRow(i, {
  star = true,
  redraw = render,
  showTime = false,
  goal = true
} = {}) {
  const box = el('input', {
    type: 'checkbox',
    checked: i.done
  });

  box.setAttribute('aria-label', 'Done: ' + i.title);
  box.onchange = () => {
    setDone(i, box.checked);
    redraw();
  };

  // The box stays 24px, but the whole 44px square is easy to hit.
  const hit = el('label', { className: 'checkhit' }, box);

  const title = el('span', {
    className: 'tasktitle',
    textContent: i.title
  });

  const row = el(
    'div',
    { className: 'task' + (i.done ? ' done' : '') },
    hit,
    ...(showTime && i.time
      ? [el('span', { className: 'time', textContent: clock(i.time) })]
      : []),
    title
  );

  const parent = goal && i.goalId && state.goals.find(g => g.id === i.goalId);
  if (parent) {
    title.append(el('span', {
      className: 'muted',
      textContent: ' · ' + parent.title
    }));
  }

  if (i.page) {
    row.append(iconBtn(
      'note',
      'Open note: ' + (i.page.title || 'Untitled'),
      () => openPage(i.page.id)
    ));
  }

  if (star && !i.done) {
    const s = iconBtn(
      'star',
      i.top ? 'Remove from top tasks' : 'Make a top task',
      () => toggleTop(i)
    );

    s.classList.add('star');
    if (i.top) s.classList.add('filled');
    row.append(s);
  }

  const menu = el(
    'details',
    { className: 'more' },
    el('summary', { title: 'More' }, icon('more')),
    el(
      'div',
      {},
      btn('Rename', () => {
        const t = ask('Rename task', i.title);

        if (t) {
          if (i.task) i.task.title = t;
          else i.block.text = t;
          changed(i);
          redraw();
        }
      }),
      btn('Today', () => {
        setDate(i, dayKey());
        redraw();
      }),
      btn('Tomorrow', () => {
        setDate(i, dayKey(addDays(new Date(), 1)));
        redraw();
      }),
      datePicker('Pick a date', i.date, v => {
        setDate(i, v);
        redraw();
      }),
      ...timeControl(i, redraw),
      ...(i.task
        ? [btn('Anytime (no date)', () => {
            setDate(i, '');
            redraw();
          })]
        : []),
      btn('Drop', () => drop(i))
    )
  );

  row.append(menu);
  return row;
}

// Applied with a button so the list doesn't redraw while you're still typing.
function timeControl(i, redraw) {
  const input = el('input', { type: 'time', value: i.time });
  input.setAttribute('aria-label', 'Time for ' + i.title);

  const set = v => {
    source(i).time = v;
    changed(i);
    redraw();
  };

  return [
    input,
    btn('Set time', () => set(input.value)),
    ...(i.time ? [btn('Clear time', () => set(''))] : [])
  ];
}

// Gentle rollover: each unfinished task gets a choice, with no red alarms.
function rollover(items, title, wrap = false) {
  const tomorrow = dayKey(addDays(new Date(), 1));

  return el(
    'section',
    { className: 'soft' },
    el('h2', { textContent: title }),
    el('p', {
      className: 'muted',
      textContent: wrap
        ? 'Nice work showing up. What should happen to the rest?'
        : 'These didn\'t happen yet, and that\'s okay. What would you like to do with each?'
    }),
    ...items.map(i =>
      el(
        'div',
        { className: 'leftover' },
        el(
          'div',
          {},
          el('strong', { textContent: i.title }),
          el('span', {
            className: 'muted',
            textContent: wrap ? '' : ' · ' + niceDate(i.date)
          })
        ),
        el(
          'div',
          { className: 'chips' },
          btn(wrap ? 'Tomorrow' : 'Do today', () => {
            setDate(i, wrap ? tomorrow : dayKey());
            render();
          }),
          el(
            'label',
            {},
            'Reschedule ',
            datePicker('Reschedule ' + i.title, '', v => {
              setDate(i, v);
              render();
            })
          ),
          ...(i.task
            ? [btn('Keep on the list', () => {
                setDate(i, '');
                render();
              })]
            : []),
          btn('Drop', () => drop(i)),
          btn('Done', () => {
            setDone(i, true);
            render();
          })
        )
      )
    )
  );
}

function eventRow(e) {
  const row = el(
    'div',
    { className: 'ev' },
    el('span', {
      className: 'muted',
      textContent: e.time
        ? clock(e.time) + (e.end ? ' – ' + clock(e.end) : '')
        : 'All day'
    }),
    el('span', { textContent: e.title })
  );

  row.style.borderColor = e.color || 'var(--accent)';

  // Google Calendar events are linked to a remote event ID.
  // Don't offer a local-only edit/delete action for those events.
  if (e.event?.googleCalendarLinked) {
    row.append(el('span', {
      className: 'muted',
      textContent: 'Google Calendar'
    }));
  } else if (e.event) {
    row.append(
      iconBtn('edit', 'Rename event', () => {
        const t = ask('Rename event', e.title);

        if (t) {
          e.event.title = t;
          save();
          render();
        }
      }),
      iconBtn('close', 'Remove event', () => {
        const at = state.events.indexOf(e.event);
        state.events.splice(at, 1);
        save();
        render();

        toast('Event removed', () => {
          state.events.splice(at, 0, e.event);
          save();
          render();
        });
      })
    );
  }

  return row;
}

// Add a local event by default, or create it in Google Calendar too.
function eventForm(date, { syncGoogle = false } = {}) {
  const v = {
    title: '',
    date,
    time: '',
    end: ''
  };

  const status = el('p', {
    className: 'muted',
    role: 'status',
    textContent: syncGoogle
      ? 'Events created here will also be added to Google Calendar.'
      : 'This event will be saved in VAYRO.'
  });

  const titleInput = field('Event name', '', x => v.title = x);
  const dateInput = field('Event date', v.date, x => v.date = x, 'date');
  const startInput = field('Start time', '', x => v.time = x, 'time');
  const endInput = field('End time', '', x => v.end = x, 'time');

  const submit = btn(
    syncGoogle ? 'Add to Google Calendar' : 'Add event',
    async () => {
      const title = v.title.trim();

      if (!title) return toast('Give the event a name.');
      if (!v.date || !/^\d{4}-\d{2}-\d{2}$/.test(v.date)) {
        return toast('Choose a valid event date.');
      }

      if (v.end && v.time && v.end <= v.time) {
        return toast('The event ends before it starts.');
      }

      if (syncGoogle && (!v.time || !v.end)) {
        return toast('Enter both a start and end time.');
      }

      submit.disabled = true;
      status.textContent = syncGoogle
        ? 'Adding event to Google Calendar...'
        : 'Saving event...';

      try {
        let extra = {};

        if (syncGoogle) {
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
              body: JSON.stringify({
                action: 'create_calendar_event',
                title,
                date: v.date,
                startTime: v.time,
                endTime: v.end,
                timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
              })
            }
          );

          const result = await response.json().catch(() => ({}));

          if (!response.ok || !result.success) {
            throw new Error(result.error || 'Google Calendar request failed.');
          }

          if (!result.event?.id) {
            throw new Error(
              'Google Calendar did not return an event ID. Check your calendar before retrying.'
            );
          }

          extra = {
            googleCalendarLinked: true,
            googleCalendarId: result.event.id
          };
        }

        addEvent(title, v.date, v.time, v.end, extra);

        toast(
          syncGoogle
            ? 'Event successfully added to Google Calendar!'
            : 'Event added to VAYRO.'
        );

        render();

      } catch (error) {
        console.error('Event creation error:', error);
        status.textContent = error.message;
        toast(error.message);

      } finally {
        submit.disabled = false;
      }
    }
  );

  return el(
    'details',
    {},
    el('summary', {
      textContent: syncGoogle
        ? 'Add an event to Google Calendar'
        : 'Add an event'
    }),
    el(
      'div',
      { className: 'form' },
      titleInput,
      dateInput,
      startInput,
      endInput,
      submit,
      status
    )
  );
}
