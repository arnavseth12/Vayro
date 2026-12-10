
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

const LIMIT = 2;

// -----------------------------------------------------------------------------
// VAYRO integrations — all provider credentials stay in Supabase secrets.
// -----------------------------------------------------------------------------

const INTEGRATION_CONFIGS = {
  google_calendar: {
    name: "Google Calendar",
    toolkit: "googlecalendar",
    env: "COMPOSIO_GOOGLE_AUTH_CONFIG_ID",
  },
  gmail: {
    name: "Gmail",
    toolkit: "gmail",
    env: "COMPOSIO_GMAIL_AUTH_CONFIG_ID",
  },
  google_tasks: {
    name: "Google Tasks",
    toolkit: "googletasks",
    env: "COMPOSIO_GOOGLETASKS_AUTH_CONFIG_ID",
  },
  google_meet: {
    name: "Google Meet",
    toolkit: "googlemeet",
    env: "COMPOSIO_GOOGLEMEET_AUTH_CONFIG_ID",
  },
  slack: {
    name: "Slack",
    toolkit: "slack",
    env: "COMPOSIO_SLACK_AUTH_CONFIG_ID",
  },
  outlook: {
    name: "Outlook",
    toolkit: "microsoft_365",
    env: "COMPOSIO_MICROSOFT_365_AUTH_CONFIG_ID",
  },
  teams: {
    name: "Microsoft Teams",
    toolkit: "microsoft_teams",
    env: "COMPOSIO_MICROSOFT_TEAMS_AUTH_CONFIG_ID",
  },
  clickup: {
    name: "ClickUp",
    toolkit: "clickup",
    env: "COMPOSIO_CLICKUP_AUTH_CONFIG_ID",
  },
  whatsapp_business: {
    name: "WhatsApp Business",
    toolkit: "whatsapp",
    env: "COMPOSIO_WHATSAPP_AUTH_CONFIG_ID",
  },
} as const;

type IntegrationKey = keyof typeof INTEGRATION_CONFIGS;

async function findIntegrationAccount(
  composioKey: string,
  authConfigId: string,
  toolkitSlug: string,
  userId: string,
) {
  const accountsUrl = new URL(
    "https://backend.composio.dev/api/v3.1/connected_accounts",
  );

  accountsUrl.searchParams.set("user_ids", userId);
  accountsUrl.searchParams.set("auth_config_ids", authConfigId);
  accountsUrl.searchParams.set("toolkit_slugs", toolkitSlug);
  accountsUrl.searchParams.set("statuses", "ACTIVE");
  accountsUrl.searchParams.set("limit", "10");

  const response = await fetch(accountsUrl, {
    headers: {
      "x-api-key": composioKey,
    },
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    console.error(
      "Integration account lookup failed:",
      toolkitSlug,
      result,
    );

    throw new Error("Could not check this integration's connection.");
  }

  const account = Array.isArray(result.items)
    ? result.items.find(
        (item: any) =>
          item.status === "ACTIVE" &&
          item.toolkit?.slug?.toLowerCase() === toolkitSlug &&
          item.auth_config?.id === authConfigId,
      )
    : null;

  return account || null;
}

function extractGmailPayload(root: any) {
  const queue: any[] = [root];
  const visited = new Set<any>();

  while (queue.length) {
    const current = queue.shift();

    if (
      !current ||
      typeof current !== "object" ||
      visited.has(current)
    ) {
      continue;
    }

    visited.add(current);

    if (Array.isArray(current)) {
      queue.push(...current);
      continue;
    }

    if (
      Array.isArray(current.messages) ||
      Array.isArray(current.emails)
    ) {
      return current;
    }

    for (const key of [
      "data",
      "response_data",
      "data_preview",
      "response",
    ]) {
      if (current[key]) {
        queue.push(current[key]);
      }
    }

    if (Array.isArray(current.results)) {
      queue.push(...current.results);
    }
  }

  return {};
}

async function findGoogleCalendarAccount(
  composioKey: string,
  authConfigId: string,
  userId: string,
) {
  const accountsUrl = new URL(
    "https://backend.composio.dev/api/v3.1/connected_accounts",
  );

  accountsUrl.searchParams.set("user_ids", userId);
  accountsUrl.searchParams.set("auth_config_ids", authConfigId);
  accountsUrl.searchParams.set("toolkit_slugs", "googlecalendar");
  accountsUrl.searchParams.set("statuses", "ACTIVE");
  accountsUrl.searchParams.set("limit", "10");

  const response = await fetch(accountsUrl, {
    headers: { "x-api-key": composioKey },
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    console.error("Composio connected accounts error:", response.status, result);
    throw new Error("Could not check Google Calendar connection.");
  }

  const account = result.items?.find(
    (item: any) =>
      item.status === "ACTIVE" &&
      item.toolkit?.slug?.toLowerCase() === "googlecalendar" &&
      item.auth_config?.id === authConfigId,
  );

  return account || null;
}

function localDateInTimezone(timezone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const part = (type: string) =>
    parts.find((item) => item.type === type)?.value ?? "";

  return `${part("year")}-${part("month")}-${part("day")}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
  }

  if (req.method !== "POST") {
    return json({ error: "Method not allowed." }, 405);
  }

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");

    if (!url || !anonKey) {
      console.error("Missing Supabase URL or anon key.");
      return json({ error: "Supabase is not configured correctly." }, 500);
    }

    // Authenticate the VAYRO user.
    const asUser = createClient(url, anonKey, {
      global: {
        headers: {
          Authorization: req.headers.get("Authorization") ?? "",
        },
      },
    });

    const {
      data: { user },
      error: authError,
    } = await asUser.auth.getUser();

    if (authError || !user) {
      return json({ error: "Sign in first." }, 401);
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return json({ error: "Request body must be valid JSON." }, 400);
    }

    // -----------------------------------------------------------------------------
// ACTION: Check all configured integration connections.
// -----------------------------------------------------------------------------

if (body.action === "integration_status") {
  const composioKey = Deno.env.get("COMPOSIO_API_KEY");

  const integrations = await Promise.all(
    Object.entries(INTEGRATION_CONFIGS).map(
      async ([id, integration]) => {
        const authConfigId = Deno.env.get(integration.env);

        if (!composioKey || !authConfigId) {
          return {
            id,
            name: integration.name,
            configured: false,
            connected: false,
          };
        }

        try {
          const account = await findIntegrationAccount(
            composioKey,
            authConfigId,
            integration.toolkit,
            user.id,
          );

          return {
            id,
            name: integration.name,
            configured: true,
            connected: !!account,
          };
        } catch {
          return {
            id,
            name: integration.name,
            configured: true,
            connected: false,
            error: "Could not check connection status.",
          };
        }
      },
    ),
  );

  return json({ integrations });
}

// -----------------------------------------------------------------------------
// ACTION: Create a Composio connection link for a provider.
// -----------------------------------------------------------------------------

if (body.action === "connect_integration") {
  const provider = String(body.provider || "");

  if (
    !Object.prototype.hasOwnProperty.call(
      INTEGRATION_CONFIGS,
      provider,
    )
  ) {
    return json({ error: "Unknown integration." }, 400);
  }

  const integration =
    INTEGRATION_CONFIGS[provider as IntegrationKey];

  const composioKey = Deno.env.get("COMPOSIO_API_KEY");
  const authConfigId = Deno.env.get(integration.env);

  if (!composioKey || !authConfigId) {
    return json({
      error:
        `${integration.name} needs a Composio Auth Config ID in Supabase.`,
    }, 409);
  }

  const existing = await findIntegrationAccount(
    composioKey,
    authConfigId,
    integration.toolkit,
    user.id,
  );

  if (existing) {
    return json({
      success: true,
      connected: true,
      name: integration.name,
    });
  }

  const linkResponse = await fetch(
    "https://backend.composio.dev/api/v3.1/connected_accounts/link",
    {
      method: "POST",
      headers: {
        "x-api-key": composioKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        auth_config_id: authConfigId,
        user_id: user.id,
      }),
    },
  );

  const result = await linkResponse.json().catch(() => ({}));

  if (!linkResponse.ok || !result.redirect_url) {
    console.error(
      "Integration link error:",
      provider,
      linkResponse.status,
      result,
    );

    return json({
      error: `Could not start the ${integration.name} connection.`,
    }, 502);
  }

  return json({
    success: true,
    connected: false,
    redirect_url: result.redirect_url,
  });
}

// -----------------------------------------------------------------------------
// ACTION: Search recent Gmail messages using metadata only.
// -----------------------------------------------------------------------------

if (body.action === "gmail_scan") {
  const composioKey = Deno.env.get("COMPOSIO_API_KEY");
  const authConfigId = Deno.env.get(
    "COMPOSIO_GMAIL_AUTH_CONFIG_ID",
  );

  if (!composioKey || !authConfigId) {
    return json({
      error: "Gmail is not configured in Supabase yet.",
    }, 409);
  }

  const account = await findIntegrationAccount(
    composioKey,
    authConfigId,
    "gmail",
    user.id,
  );

  if (!account) {
    return json({
      error: "Connect Gmail in VAYRO Settings first.",
    }, 409);
  }

  // Search only the inbox and only the last 30 days.
  // This tool call requests metadata, not full email bodies.
  const query =
    "in:inbox newer_than:30d " +
    "{homework assignment project quiz test exam deadline due class course essay presentation meeting appointment interview}";

  const gmailResponse = await fetch(
    "https://backend.composio.dev/api/v3.1/tools/execute/GMAIL_FETCH_EMAILS",
    {
      method: "POST",
      headers: {
        "x-api-key": composioKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        connected_account_id: account.id,
        user_id: user.id,
        version: "latest",
        arguments: {
          user_id: "me",
          query,
          max_results: 25,
          include_payload: false,
          verbose: false,
        },
      }),
    },
  );

  const execution = await gmailResponse.json().catch(() => ({}));

  if (
    !gmailResponse.ok ||
    execution.successful === false ||
    execution.error
  ) {
    console.error("Gmail scan failed:", execution);

    return json({
      error: "Gmail could not retrieve your messages.",
    }, 502);
  }

  const payload = extractGmailPayload(execution);

  const messages = Array.isArray(payload.messages)
    ? payload.messages
    : Array.isArray(payload.emails)
      ? payload.emails
      : [];

  const emails = messages.slice(0, 25).map((message: any) => ({
    id: String(
      message.messageId ??
      message.id ??
      "",
    ),
    subject: String(
      message.subject ??
      message.headers?.Subject ??
      "No subject",
    ),
    sender: String(
      message.sender ??
      message.from ??
      message.headers?.From ??
      "Unknown sender",
    ),
    date: String(
      message.messageTimestamp ??
      message.internalDate ??
      message.date ??
      "",
    ),
    snippet: String(
      message.snippet ??
      message.preview ??
      "",
    ).slice(0, 320),
  }));

  return json({
    success: true,
    count: emails.length,
    emails,
  });
}

    // ACTION 1: Create a Google Calendar connection through Composio.
    if (body.action === "connect_google") {
      const composioKey = Deno.env.get("COMPOSIO_API_KEY");
      const authConfigId = Deno.env.get("COMPOSIO_GOOGLE_AUTH_CONFIG_ID");

      if (!composioKey || !authConfigId) {
        return json({ error: "Missing Composio secrets." }, 500);
      }

      const response = await fetch(
        "https://backend.composio.dev/api/v3.1/connected_accounts/link",
        {
          method: "POST",
          headers: {
            "x-api-key": composioKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            auth_config_id: authConfigId,
            user_id: user.id,
          }),
        },
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        console.error("Composio connect error:", response.status, result);
        return json({
          error: "Composio could not create the connection.",
        }, 502);
      }

      if (!result.redirect_url) {
        return json({ error: "Missing connection URL." }, 502);
      }

      return json({
        redirect_url: result.redirect_url,
        connected_account_id: result.connected_account_id,
      });
    }

    // These actions both require the existing Google Calendar auth config.
    if (
      body.action === "calendar_events" ||
      body.action === "create_calendar_event"
    ) {
      const composioKey = Deno.env.get("COMPOSIO_API_KEY");
      const authConfigId = Deno.env.get("COMPOSIO_GOOGLE_AUTH_CONFIG_ID");

      if (!composioKey || !authConfigId) {
        return json({ error: "Missing Composio configuration." }, 500);
      }

      let account: any;
      try {
        account = await findGoogleCalendarAccount(
          composioKey,
          authConfigId,
          user.id,
        );
      } catch (error) {
        console.error("Google Calendar account lookup failed:", error);
        return json({
          error: "Could not check Google Calendar connection.",
        }, 502);
      }

      if (!account) {
        return json({
          error: "Google Calendar is not connected. Connect it first.",
        }, 409);
      }

      // ACTION 2: Read Google Calendar events for a date range.
      if (body.action === "calendar_events") {
        const timeMin = Date.parse(body.timeMin);
        const timeMax = Date.parse(body.timeMax);

        if (
          !Number.isFinite(timeMin) ||
          !Number.isFinite(timeMax) ||
          timeMax <= timeMin ||
          timeMax - timeMin > 48 * 60 * 60 * 1000
        ) {
          return json({ error: "Invalid calendar date range." }, 400);
        }

        const eventsResponse = await fetch(
          "https://backend.composio.dev/api/v3.1/tools/execute/GOOGLECALENDAR_EVENTS_LIST",
          {
            method: "POST",
            headers: {
              "x-api-key": composioKey,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              connected_account_id: account.id,
              user_id: user.id,
              arguments: {
                calendarId: "primary",
                timeMin: new Date(timeMin).toISOString(),
                timeMax: new Date(timeMax).toISOString(),
                singleEvents: true,
                orderBy: "startTime",
                maxResults: 100,
              },
            }),
          },
        );

        const execution = await eventsResponse.json().catch(() => ({}));

        if (
          !eventsResponse.ok ||
          execution.successful === false ||
          execution.error
        ) {
          console.error("Calendar events error:", execution);
          return json({
            error: "Could not retrieve calendar events.",
          }, 502);
        }

        const payload =
          execution.data?.data?.response_data ??
          execution.data?.response_data ??
          execution.data?.data ??
          execution.data ??
          execution;

        const rawEvents = Array.isArray(payload.items)
          ? payload.items
          : Array.isArray(payload.events)
            ? payload.events
            : [];

        const events = rawEvents
          .filter((event: any) => event.status !== "cancelled")
          .map((event: any) => ({
            id: event.id ?? null,
            title: event.summary || event.title || "Untitled event",
            start:
              event.start?.dateTime ||
              event.start?.date ||
              event.start_time ||
              null,
            end:
              event.end?.dateTime ||
              event.end?.date ||
              event.end_time ||
              null,
            allDay: !!event.start?.date && !event.start?.dateTime,
          }));

        return json({
          success: true,
          count: events.length,
          events,
        });
      }

      // ACTION 3: Create an event in Google Calendar.
      if (body.action === "create_calendar_event") {
        const title = String(body.title ?? "").trim();
        const date = String(body.date ?? "");
        const startTime = String(body.startTime ?? "");
        const endTime = String(body.endTime ?? "");
        const timezone = String(body.timezone ?? "");

        const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date);
        const parsedDate = validDate
          ? new Date(`${date}T12:00:00Z`)
          : null;
        const validStart = /^([01]\d|2[0-3]):[0-5]\d$/.test(startTime);
        const validEnd = /^([01]\d|2[0-3]):[0-5]\d$/.test(endTime);

        if (
          !title ||
          title.length > 200 ||
          !parsedDate ||
          Number.isNaN(parsedDate.getTime()) ||
          parsedDate.toISOString().slice(0, 10) !== date ||
          !validStart ||
          !validEnd ||
          endTime <= startTime ||
          !timezone
        ) {
          return json({ error: "Invalid event details." }, 400);
        }

        try {
          new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format();
        } catch {
          return json({ error: "Invalid timezone." }, 400);
        }

        const createResponse = await fetch(
          "https://backend.composio.dev/api/v3.1/tools/execute/GOOGLECALENDAR_CREATE_EVENT",
          {
            method: "POST",
            headers: {
              "x-api-key": composioKey,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              connected_account_id: account.id,
              user_id: user.id,
              arguments: {
                calendar_id: "primary",
                summary: title,
                start_datetime: `${date}T${startTime}:00`,
                end_datetime: `${date}T${endTime}:00`,
                timezone,
              },
            }),
          },
        );

        const execution = await createResponse.json().catch(() => ({}));

        if (
          !createResponse.ok ||
          execution.successful === false ||
          execution.error
        ) {
          console.error(
            "Google Calendar create event error:",
            createResponse.status,
            execution,
          );

          if ([401, 403].includes(createResponse.status)) {
            return json({
              error:
                "Google Calendar needs event-creation permission. Reconnect with calendar write access.",
            }, 403);
          }

          return json({
            error: "Google Calendar could not create this event.",
          }, 502);
        }

        const payload =
          execution.data?.data?.response_data ??
          execution.data?.response_data ??
          execution.data?.data ??
          execution.data ??
          execution;

        const createdEvent = payload.event ?? payload;
        const googleEventId = createdEvent.id ?? createdEvent.event_id ?? null;

        if (!googleEventId) {
          console.error(
            "Composio create event response did not include an event ID:",
            execution,
          );
          return json({
            error:
              "Google may have created the event, but VAYRO did not receive its event ID. Check Google Calendar before retrying.",
          }, 502);
        }

        return json({
          success: true,
          event: {
            id: googleEventId,
            title: createdEvent.summary ?? title,
          },
        });
      }
    }

    // ACTION 4: Generate an AI daily plan with Groq.
    const groqKey = Deno.env.get("GROQ_API_KEY");
    const model = Deno.env.get("GROQ_MODEL");

    if (!groqKey || !model) {
      return json({ error: "Missing Groq secrets." }, 500);
    }

    const {
      tasks = [],
      events = [],
      now = "09:00",
      dayEnd = "18:00",
      timezone = "UTC",
      date = "",
    } = body;

    if (
      !Array.isArray(tasks) ||
      tasks.length > 40 ||
      !Array.isArray(events) ||
      events.length > 100
    ) {
      return json({ error: "Invalid planner data." }, 400);
    }

    let today: string;
    try {
      today = localDateInTimezone(String(timezone));
    } catch {
      return json({ error: "Invalid planner timezone." }, 400);
    }

    // The Home page plans the current local day only.
    if (date && date !== today) {
      return json({
        error: "Refresh VAYRO and generate the plan for today's date.",
      }, 400);
    }

    if (
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(now)) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(dayEnd))
    ) {
      return json({ error: "Invalid planner time range." }, 400);
    }

    // Do not spend an AI request when the planning window has ended.
if (String(now) >= String(dayEnd)) {
  return json({
    blocks: [],
    note:
      `Your configured day ends at ${dayEnd}. ` +
      "There is no time remaining in today's planning window. " +
      "Update your day-end time in VAYRO Settings to plan later."
  });
}

    const adminKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!adminKey) {
      return json({ error: "Missing Supabase service key." }, 500);
    }

    const admin = createClient(url, adminKey);

    // Use the user's local date for the daily usage allowance.
    const day = today;

    const { data: row, error: dbError } = await admin
      .from("plan_runs")
      .select("n")
      .eq("user_id", user.id)
      .eq("day", day)
      .maybeSingle();

    if (dbError) {
      console.error("Plan counter error:", dbError);
      return json({ error: "Could not check daily limit." }, 500);
    }

    if ((row?.n ?? 0) >= LIMIT) {
      return json({
        error: "One AI plan per day on the free plan.",
      }, 429);
    }

    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${groqKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          max_completion_tokens: 2000,
          reasoning_effort: "low",
          include_reasoning: false,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content: `You are VAYRO's daily planning assistant.

Create a realistic, organized daily schedule for the provided local date and timezone.

Rules:
- Schedule tasks between now and dayEnd.
- Treat calendar events as fixed commitments. Never overlap them.
- Treat tasks with fixedTime=true as fixed commitments too. Preserve their time.
- Prioritize top tasks, urgent work, and tasks due today.
- Overdue tasks may be scheduled today when they fit.
- Undated tasks may be scheduled if there is room.
- Do not schedule tasks due on a future date.
- Leave short breaks between focused work sessions.
- Do not invent tasks, meetings, or deadlines.
- Use each task's original ID exactly. Use null for breaks or event-only blocks.
- A block's start and end must be valid 24-hour HH:MM values.
- Do not overlap any blocks with fixed events or with each other.
- If a task cannot reasonably fit, leave it out.
- Return ONLY valid JSON in this exact general format:

{
  "blocks": [
    {
      "id": "task id or null",
      "title": "Task title or break description",
      "start": "HH:MM",
      "end": "HH:MM"
    }
  ],
  "note": "One short sentence explaining the plan."
}`,
            },
            {
              role: "user",
              content: JSON.stringify({
                date: today,
                timezone,
                now,
                dayEnd,
                events,
                tasks,
              }),
            },
          ],
        }),
      },
    );

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Groq API error:", response.status, errorText);
      return json({
        error: `Groq request failed (${response.status}). Check Supabase logs.`,
      }, 502);
    }

    const result = await response.json();
    const content = result.choices?.[0]?.message?.content ?? "";

    if (typeof content !== "string" || !content.trim()) {
      console.error("Groq returned an empty response:", result);
      return json({ error: "Groq returned an empty AI response." }, 502);
    }

    const cleaned = content
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();

    let plan: any;

    try {
      plan = JSON.parse(cleaned);
    } catch (parseError) {
      console.error(
        "Could not parse Groq response:",
        parseError,
        cleaned.slice(0, 1000),
      );
      return json({
        error: "Groq returned an invalid plan. Please try again.",
      }, 502);
    }

    if (!Array.isArray(plan.blocks) || plan.blocks.length > 100) {
      return json({ error: "Invalid AI plan format." }, 502);
    }

    // Confirm the model returned well-formed time blocks before storing usage.
    const validBlocks = plan.blocks.every((block: any) =>
      block &&
      typeof block.title === "string" &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(block.start || "") &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(block.end || "") &&
      block.end > block.start &&
      (block.id === null || typeof block.id === "string")
    );

    if (!validBlocks) {
      return json({ error: "The AI returned invalid schedule times." }, 502);
    }

    // Empty plans should not consume the daily AI allowance.
if (plan.blocks.length === 0) {
  const note =
    typeof plan.note === "string" && plan.note.trim()
      ? plan.note.trim()
      : tasks.length > 0
        ? "I couldn't fit any tasks into the remaining planning window. Your tasks have not been changed."
        : events.length > 0
          ? "Your calendar has commitments, but there are no unfinished tasks to arrange."
          : "There are no unfinished tasks or calendar events to schedule yet. Add an item and try again.";

  return json({
    blocks: [],
    note
  });
}

    // Save the user's daily AI usage.
    const { error: saveError } = await admin
      .from("plan_runs")
      .upsert({
        user_id: user.id,
        day,
        n: (row?.n ?? 0) + 1,
      });

    if (saveError) {
      console.error("Plan counter save error:", saveError);
      return json({ error: "Could not save plan usage." }, 500);
    }

    return json(plan);

  } catch (error) {
    console.error("Plan function error:", error);
    return json({
      error: "Something went wrong creating your plan.",
    }, 500);
  }
});
