
'use strict';

let wrapOpen = false;

const clock = t => {
  const [h, min] = t.split(':').map(Number);
  return new Date(2000, 0, 1, h, min).toLocaleTimeString(
    undefined,
    { hour: 'numeric', minute: '2-digit' }
  );
};

// Events and timed tasks for a day, in one list by time.
function timeline(d, items = itemsOn(dayKey(d))) {
  return [
    ...eventsOn(d).map(e => ({
      time: e.time || '',
      row: () => eventRow(e)
    })),
    ...items
      .filter(i => i.time)
      .map(i => ({
        time: i.time,
        row: () => taskRow(i, { showTime: true })
      }))
  ].sort((a, b) => a.time.localeCompare(b.time));
}

const SECTION_ICONS = {
  'Your top 3': 'star',
  'Coming up': 'clock',
  'Also today': 'check',
  'Daily habits': 'repeat'
};

const section = (title, ...children) =>
  el(
    'section',
    { className: 'today-block' },
    el('h2', {}, icon(SECTION_ICONS[title]), title),
    ...children
  );

const hint = text =>
  el('p', { className: 'muted', textContent: text });

// The header's sun travels from 6 AM to 10 PM.
function dayArc(now) {
  const part = Math.min(
    1,
    Math.max(
      0,
      (now.getHours() + now.getMinutes() / 60 - 6) / 16
    )
  );

  const sun = el('span', {
    className:
      'sun' + (now.getHours() >= 19 || now.getHours() < 6 ? ' moon' : '')
  });

  sun.style.left = 6 + part * 88 + '%';
  sun.style.bottom = Math.sin(part * Math.PI) * 28 + 8 + 'px';

  const arc = el('div', { className: 'arc' }, sun);
  arc.setAttribute('aria-hidden', 'true');
  return arc;
}


// -----------------------------------------------------------------------------
// AI Daily Overview
// -----------------------------------------------------------------------------

const DAILY_OVERVIEW_STORAGE_KEY = 'vayro-daily-overview-v1';

function emptyDailyOverviewState(date = '') {
  return {
    date,
    plan: null,
    loading: false,
    error: '',
    calendarNotice: '',
    applied: false,
    taskCount: 0,
    eventCount: 0,
    calendarItems: [],
    windowClosed: false
  };
}

function restoreDailyOverviewState(date) {
  const empty = emptyDailyOverviewState(date);

  try {
    const saved = JSON.parse(
      localStorage.getItem(DAILY_OVERVIEW_STORAGE_KEY) || 'null'
    );

    if (
      !saved ||
      saved.date !== date ||
      !saved.plan ||
      !Array.isArray(saved.plan.blocks)
    ) {
      return empty;
    }

    return {
      ...empty,
      ...saved,
      date,
      loading: false,
      error: '',
      calendarItems: Array.isArray(saved.calendarItems)
        ? saved.calendarItems
        : []
    };
  } catch (error) {
    console.warn('Could not restore Daily Overview:', error);
    return empty;
  }
}

function persistDailyOverviewState() {
  if (!dailyOverviewState.plan) return;

  try {
    localStorage.setItem(
      DAILY_OVERVIEW_STORAGE_KEY,
      JSON.stringify({
        date: dailyOverviewState.date,
        plan: dailyOverviewState.plan,
        applied: dailyOverviewState.applied,
        taskCount: dailyOverviewState.taskCount,
        eventCount: dailyOverviewState.eventCount,
        calendarItems: dailyOverviewState.calendarItems,
        windowClosed: dailyOverviewState.windowClosed,
        calendarNotice: dailyOverviewState.calendarNotice
      })
    );
  } catch (error) {
    console.warn('Could not save Daily Overview:', error);
  }
}

let dailyOverviewState = emptyDailyOverviewState();

async function callPlanDay(config, accessToken, body) {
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
    const error = new Error(
      result.error || `Request failed (${response.status}).`
    );

    error.status = response.status;
    throw error;
  }

  return result;
}

function localEventForAI(event, key) {
  return {
    id: event.event?.id || null,
    title: event.title || 'Untitled event',
    start: event.time ? `${key}T${event.time}:00` : null,
    end: event.end ? `${key}T${event.end}:00` : null,
    allDay: !event.time,
    source: 'VAYRO'
  };
}

async function generateDailyOverview(key) {
  if (dailyOverviewState.loading) return;

  dailyOverviewState = emptyDailyOverviewState(key);
  dailyOverviewState.loading = true;

  render();

  try {
    if (!Account.signedIn) {
      throw new Error('Sign in to VAYRO to generate your daily plan.');
    }

    const config = Account.config();
    const accessToken = await Account.token();

    if (!accessToken) {
      throw new Error('Please sign in again.');
    }

    // Get today's Google Calendar events.
    const start = fromKey(key);
    start.setHours(0, 0, 0, 0);

    const end = addDays(start, 1);
    end.setHours(0, 0, 0, 0);

    let googleEvents = [];

    try {
      const calendarResult = await callPlanDay(
        config,
        accessToken,
        {
          action: 'calendar_events',
          timeMin: start.toISOString(),
          timeMax: end.toISOString()
        }
      );

      googleEvents = Array.isArray(calendarResult.events)
        ? calendarResult.events
        : [];

    } catch (error) {
      if (error.status === 401) throw error;

      dailyOverviewState.calendarNotice =
        'Google Calendar could not be read. VAYRO will still use your local tasks and events.';
    }

    // Read VAYRO events and classes.
    const localEvents = eventsOn(fromKey(key)).map(event =>
      localEventForAI(event, key)
    );

    // Avoid duplicating events created through VAYRO.
    const linkedGoogleIds = new Set(
      state.events
        .map(event => event.googleCalendarId)
        .filter(Boolean)
    );

    const uniqueGoogleEvents = googleEvents
      .filter(event => !linkedGoogleIds.has(event.id))
      .map(event => ({
        id: event.id || null,
        title: event.title || 'Untitled event',
        start: event.start || null,
        end: event.end || null,
        allDay: !!event.allDay,
        source: 'Google Calendar'
      }));

    const events = [
      ...localEvents,
      ...uniqueGoogleEvents
    ].slice(0, 100);

    // Find unfinished tasks due today, overdue, or undated.
    const candidates = allItems()
      .filter(item =>
        !item.done &&
        (!item.date || item.date <= key)
      )
      .sort((a, b) =>
        Number(!!b.top) - Number(!!a.top) ||
        (a.date || '9999').localeCompare(b.date || '9999')
      )
      .slice(0, 40);

    const tasks = candidates.map(item => ({
      id: String(item.id),
      title: String(item.title || 'Untitled task'),
      date: item.date || null,
      time: item.time || '',
      fixedTime: !!item.time,
      top: !!item.top,
      goal: item.goalId
        ? state.goals.find(goal => goal.id === item.goalId)?.title || ''
        : ''
    }));

    dailyOverviewState.taskCount = tasks.length;
    dailyOverviewState.eventCount = events.length;
    dailyOverviewState.calendarItems = events;

    const current = new Date();

    const now =
      `${String(current.getHours()).padStart(2, '0')}:` +
      `${String(current.getMinutes()).padStart(2, '0')}`;

    const dayEnd =
      `${String(state.settings.dayEnd || '18').padStart(2, '0')}:00`;

    // Do not ask the AI to schedule into an expired time window.
    if (now >= dayEnd) {
      dailyOverviewState.windowClosed = true;

      dailyOverviewState.plan = {
        blocks: [],
        note:
          `Your VAYRO day is set to end at ${clock(dayEnd)}. ` +
          `It is now ${clock(now)}, so today's planning window has passed. ` +
          'Change your day-end time in Settings to plan later into the evening.'
      };

      persistDailyOverviewState();
      return;
    }

    // Generate the AI plan.
    const plan = await callPlanDay(
      config,
      accessToken,
      {
        tasks,
        events,
        now,
        dayEnd,
        date: key,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
      }
    );

    if (!plan || !Array.isArray(plan.blocks)) {
      throw new Error(
        'The AI response did not contain a valid schedule.'
      );
    }

    plan.blocks = plan.blocks.filter(
      block => block && typeof block === 'object'
    );

    plan.note =
      typeof plan.note === 'string'
        ? plan.note.trim()
        : '';

    dailyOverviewState.plan = plan;
    persistDailyOverviewState();

  } catch (error) {
    console.error('Daily Overview error:', error);

    dailyOverviewState.error =
      error.message || 'The Daily Overview could not be generated.';

  } finally {
    dailyOverviewState.loading = false;
    render();
  }
}

function applyDailyOverview(key) {
  const plan = dailyOverviewState.plan;

  if (!plan || dailyOverviewState.applied) return;

  const itemMap = new Map(
    allItems().map(item => [String(item.id), item])
  );

  let changedCount = 0;

  for (const block of plan.blocks || []) {
    if (!block || block.id == null) continue;

    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(block.start || '')) {
      continue;
    }

    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(block.end || '')) {
      continue;
    }

    if (block.end <= block.start) continue;

    const item = itemMap.get(String(block.id));

    if (!item) continue;

    const underlying = item.task || item.block;

    if (!underlying || underlying.time) continue;

    if (item.task) {
      item.task.date = key;
      item.task.time = block.start;

    } else if (item.block) {
      item.block.due = key;
      item.block.time = block.start;

      if (item.page) {
        item.page.updated = Date.now();
      }
    }

    changedCount++;
  }

  if (changedCount) {
    save();
  }

  dailyOverviewState.applied = true;
  persistDailyOverviewState();

  toast(
    changedCount
      ? `${changedCount} task times added to your planner.`
      : 'No task times needed updating. Your original tasks were left unchanged.'
  );

  render();
}

function overviewEventTime(event) {
  if (event.allDay) return 'All day';

  const show = value => {
    if (!value) return '';

    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? ''
      : date.toLocaleTimeString(undefined, {
          hour: 'numeric',
          minute: '2-digit'
        });
  };

  const start = show(event.start);
  const end = show(event.end);

  return start && end
    ? `${start} – ${end}`
    : start || 'Time TBD';
}

function dailyOverviewPanel(key) {
  if (dailyOverviewState.date !== key) {
    dailyOverviewState = restoreDailyOverviewState(key);
  }

  const panel = el(
    'section',
    { className: 'today-block daily-overview' },

    el(
      'h2',
      {},
      icon('calendar'),
      ' Daily overview'
    ),

    el('p', {
      className: 'muted',
      textContent:
        'Your tasks and meetings, arranged into a realistic plan for today.'
    })
  );

  const hasPlan = !!dailyOverviewState.plan;
  const hasBlocks = !!(
    dailyOverviewState.plan?.blocks?.length
  );

  const cannotPlanToday =
    !!dailyOverviewState.windowClosed;

  const generate = btn(
    dailyOverviewState.loading
      ? 'Planning your day...'
      : hasBlocks
        ? 'Plan generated'
        : cannotPlanToday
          ? 'Planning window ended'
          : hasPlan
            ? 'Try generating again'
            : 'Generate my day with AI',

    () => generateDailyOverview(key),

    { className: 'primary' }
  );

  generate.disabled =
    dailyOverviewState.loading ||
    hasBlocks ||
    cannotPlanToday;

  panel.append(generate);

  if (dailyOverviewState.calendarNotice) {
    panel.append(
      hint(dailyOverviewState.calendarNotice)
    );
  }

  if (dailyOverviewState.error) {
    panel.append(
      el('p', {
        className: 'muted',
        role: 'alert',
        textContent: dailyOverviewState.error
      })
    );
  }

  const plan = dailyOverviewState.plan;

  if (!plan) return panel;

  const blocks = (
    Array.isArray(plan.blocks)
      ? plan.blocks
      : []
  )
    .filter(block =>
      block && typeof block === 'object'
    )
    .sort((a, b) =>
      String(a.start || '').localeCompare(
        String(b.start || '')
      )
    );

  if (plan.note) {
    panel.append(
      el('p', {
        className: 'lead',
        textContent: plan.note
      })
    );
  }

  panel.append(
    hint(
      `Reviewed ${dailyOverviewState.taskCount} unfinished task` +
      `${dailyOverviewState.taskCount === 1 ? '' : 's'} and ` +
      `${dailyOverviewState.eventCount} calendar item` +
      `${dailyOverviewState.eventCount === 1 ? '' : 's'}.`
    )
  );

  if (!blocks.length) {
    let message;

    if (dailyOverviewState.windowClosed) {
      message =
        'No tasks were changed. Increase your day-end time in Settings if you want VAYRO to plan later into the evening.';

    } else if (
      !dailyOverviewState.taskCount &&
      !dailyOverviewState.eventCount
    ) {
      message =
        'There is nothing scheduled yet. Add a task or calendar event, then generate your overview.';

    } else if (dailyOverviewState.taskCount) {
      message =
        'The AI did not find a task that fits in the remaining time. Your tasks are unchanged; check your day-end time or adjust the task list.';

    } else {
      message =
        'Your calendar has commitments, but there are no unfinished tasks for the AI to arrange.';
    }

    panel.append(hint(message));

    if (dailyOverviewState.calendarItems.length) {
      panel.append(
        el('h3', {
          textContent: 'Calendar commitments'
        })
      );

      for (const event of dailyOverviewState.calendarItems) {
        panel.append(
          el(
            'div',
            { className: 'ev' },

            el('span', {
              className: 'muted',
              textContent: overviewEventTime(event)
            }),

            el('span', {
              textContent: event.title || 'Calendar event'
            })
          )
        );
      }
    }

  } else {
    const schedule = el('div', {
      className: 'daily-overview-schedule'
    });

    for (const block of blocks) {
      const validStart =
        /^([01]\d|2[0-3]):[0-5]\d$/.test(block.start || '');

      const validEnd =
        /^([01]\d|2[0-3]):[0-5]\d$/.test(block.end || '');

      const timeLabel =
        validStart && validEnd
          ? `${clock(block.start)} – ${clock(block.end)}`
          : validStart
            ? clock(block.start)
            : 'Flexible';

      schedule.append(
        el(
          'div',
          { className: 'ev' },

          el('span', {
            className: 'muted',
            textContent: timeLabel
          }),

          el('span', {
            textContent: block.title || 'Scheduled activity'
          })
        )
      );
    }

    panel.append(schedule);

    const hasTaskBlocks = blocks.some(
      block => block.id != null
    );

    if (
      hasTaskBlocks &&
      !dailyOverviewState.applied
    ) {
      panel.append(
        btn(
          'Apply schedule to my tasks',
          () => applyDailyOverview(key),
          { className: 'primary' }
        )
      );
    }

    if (dailyOverviewState.applied) {
      panel.append(
        hint(
          'Suggested task start times have been applied to your planner.'
        )
      );
    }
  }

  return panel;
}

// -----------------------------------------------------------------------------

// -----------------------------------------------------------------------------
// Home / Today screen
// -----------------------------------------------------------------------------

function today_(m) {
  const s = state.settings;
  const now = new Date();
  const key = dayKey();
  const hour = now.getHours();

  const greeting =
    `Good ${hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}` +
    `${s.userName ? ', ' + s.userName : ''}`;

  m.append(
    el(
      'header',
      { className: 'hero' },
      el(
        'div',
        {},
        el('div', {
          className: 'kicker',
          textContent: now.toLocaleDateString(undefined, {
            weekday: 'long',
            month: 'long',
            day: 'numeric'
          })
        }),
        el('h1', { textContent: 'Today' }),
        el('p', { className: 'lead', textContent: greeting + '.' })
      ),
      dayArc(now)
    )
  );

  // The AI-generated schedule sits directly below the greeting.
  m.append(dailyOverviewPanel(key));

  if (s.step > 0) {
    m.append(btn('Finish setup →', () => onboard(s.step), {
      className: 'nudge'
    }));
  }

  const gs = gettingStarted();
  if (gs) m.append(gs);

  const priorities = peekWeek(weekKey()).priorities.filter(Boolean);
  if (priorities.length) {
    m.append(
      el(
        'p',
        { className: 'focusline' },
        el('strong', { textContent: 'This week: ' }),
        priorities.join(' · ')
      )
    );
  }

  const items = itemsOn(key);
  const top = items.filter(i => i.top);
  const full = top.length >= MAX_TOP;

  const topRows = top.map((i, n) => {
    const row = taskRow(i, { showTime: true });
    row.dataset.rank = n + 1;
    return row;
  });

  m.append(
    section(
      'Your top 3',
      ...topRows,
      ...(full
        ? []
        : [adder(
            top.length ? 'Add another top task' : 'What matters most today?',
            v => addTask(v, key, true)
          )])
    )
  );

  // Sections below only appear when they have something to show.
  const coming = timeline(now, items.filter(i => !i.top));
  if (coming.length) {
    m.append(section('Coming up', ...coming.map(x => x.row())));
  }

  const rest = items.filter(i => !i.time && !i.top);
  if (rest.length || full) {
    m.append(
      section(
        'Also today',
        ...rest.map(i => taskRow(i)),
        ...(full ? [adder('Add a task for today', v => addTask(v, key))] : [])
      )
    );
  }

  // Calendar event creation is available directly from the Home page.
  m.append(
    el(
      'section',
      { className: 'today-block' },
      el('h2', { textContent: 'Calendar' }),
      eventForm(key, { syncGoogle: true })
    )
  );

  if (shows('habits')) {
    const habits = habitsOn(now);
    const routines = routinesOn(now);

    if (habits.length || routines.length) {
      m.append(
        section(
          'Daily habits',
          el(
            'div',
            { className: 'chips habits' },
            ...habits.map(h => {
              const b = btn(h.name, () => {
                toggleHabit(h);
                render();
              }, { className: 'habit' });

              b.setAttribute('aria-pressed', !!h.log[key]);
              return b;
            }),
            ...routines.map(r => routineCard(r))
          )
        )
      );
    } else if (!state.habits.length && !state.routines.length) {
      m.append(btn('+ Add a daily habit', () => go('habits'), {
        className: 'nudge'
      }));
    }
  }

  m.append(btn('+ Quick capture', quickCapture, {
    className: 'capturebar'
  }));

  const wrote = state.entries.some(e => e.date === key);
  m.append(btn(
    wrote
      ? 'Today\'s page is saved. View gallery →'
      : state.draft
        ? 'Finish your daily page →'
        : 'Write about today on the typewriter →',
    () => go(wrote && !state.draft ? 'journal' : 'typewriter'),
    { className: 'nudge' }
  ));

  const old = leftovers();
  if (old.length) m.append(rollover(old, 'From earlier'));

  const open = items.filter(i => !i.done);
  const evening = hour >= Number(s.dayEnd);

  if (open.length && (wrapOpen || evening && s.wrapped !== key)) {
    m.append(
      rollover(open, 'Wrap up your day', true),
      btn('Leave the rest for now', () => {
        wrapOpen = false;
        s.wrapped = key;
        save();
        render();
      })
    );
  } else if (open.length) {
    m.append(btn('Wrap up my day', () => {
      wrapOpen = true;
      render();
    }, { className: 'nudge' }));
  } else if (items.length) {
    m.append(el('p', {
      className: 'lead',
      textContent: 'All done for today. Go enjoy your evening.'
    }));
  }

  if (
    shows('reset') &&
    [5, 6, 0].includes(now.getDay()) &&
    !peekWeek(dayKey(resetWeeks().plan)).resetDone
  ) {
    m.append(btn(
      'Take a few minutes for your weekly reset →',
      () => go('reset'),
      { className: 'nudge' }
    ));
  }
}
