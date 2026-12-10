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

// -----------------------------------------------------------------------------
// Daily sources: read today's items from every connected app.
// Uses Composio's proxy, so each request is the provider's own REST API.
// -----------------------------------------------------------------------------

type SourceEvent = {
  id: string | null;
  title: string;
  start: string | null;
  end: string | null;
  allDay: boolean;
  source: string;
  link?: string;
};

type SourceTask = { id: string; title: string; date: string | null; source: string };

type SourceMessage = { id: string; title: string; from: string; source: string };

type SourceResult = {
  events?: SourceEvent[];
  tasks?: SourceTask[];
  messages?: SourceMessage[];
  note?: string;
};

// `urls` lists equivalent addresses; the next one is tried if the first is refused.
async function proxyGet(
  composioKey: string,
  accountId: string,
  userId: string,
  urls: string | string[],
  query: [string, string][] = [],
  headers: [string, string][] = [],
): Promise<any> {
  let failure = "";

  for (const endpoint of [urls].flat()) {
    const response = await fetch(
      "https://backend.composio.dev/api/v3.1/tools/execute/proxy",
      {
        method: "POST",
        headers: { "x-api-key": composioKey, "Content-Type": "application/json" },
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify({
          connected_account_id: accountId,
          user_id: userId,
          endpoint,
          method: "GET",
          parameters: [
            ...query.map(([name, value]) => ({ name, value, type: "query" })),
            ...headers.map(([name, value]) => ({ name, value, type: "header" })),
          ],
        }),
      },
    );

    const result = await response.json().catch(() => ({}));

    // Slack answers 200 with ok:false when it refuses a request.
    if (response.ok && result.status < 400 && result.data?.ok !== false) {
      return result.data ?? {};
    }

    failure = String(
      result.data?.error?.message ?? result.data?.error ?? result.data?.err ??
        result.error?.message ?? `status ${result.status ?? response.status}`,
    );
    console.error("Proxy request failed:", endpoint, failure);
  }

  throw new Error(failure.slice(0, 160));
}

type Reader = (
  get: (
    urls: string | string[],
    query?: [string, string][],
    headers?: [string, string][],
  ) => Promise<any>,
  day: { date: string; timeMin: string; timeMax: string },
) => Promise<SourceResult>;

const READERS: Record<IntegrationKey, Reader> = {
  google_calendar: async (get, day) => {
    const data = await get(
      "https://www.googleapis.com/calendar/v3/calendars/primary/events",
      [
        ["timeMin", day.timeMin],
        ["timeMax", day.timeMax],
        ["singleEvents", "true"],
        ["orderBy", "startTime"],
        ["maxResults", "50"],
      ],
    );

    return {
      events: (data.items ?? [])
        .filter((e: any) => e.status !== "cancelled" && e.transparency !== "transparent")
        .map((e: any) => ({
          id: e.id ?? null,
          title: e.summary || "Untitled event",
          start: e.start?.dateTime ?? e.start?.date ?? null,
          end: e.end?.dateTime ?? e.end?.date ?? null,
          allDay: !e.start?.dateTime,
          source: "Google Calendar",
          link: e.hangoutLink,
        })),
    };
  },

  outlook: async (get, day) => {
    const events = await get(
      "https://graph.microsoft.com/v1.0/me/calendarView",
      [
        ["startDateTime", day.timeMin],
        ["endDateTime", day.timeMax],
        ["$select", "id,subject,start,end,isAllDay,isCancelled,showAs,onlineMeeting"],
        ["$top", "50"],
      ],
      [["Prefer", 'outlook.timezone="UTC"']],
    );

    const since = new Date(Date.now() - 3 * 864e5).toISOString();
    const mail = await get(
      "https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages",
      [
        ["$filter", `receivedDateTime ge ${since} and isRead eq false`],
        ["$orderby", "receivedDateTime desc"],
        ["$select", "id,subject,from"],
        ["$top", "8"],
      ],
    );

    const utc = (value?: string) => (value ? `${value.slice(0, 19)}Z` : null);

    return {
      events: (events.value ?? [])
        .filter((e: any) => !e.isCancelled && e.showAs !== "free")
        .map((e: any) => ({
          id: e.id,
          title: e.subject || "Untitled event",
          start: e.isAllDay ? e.start?.dateTime?.slice(0, 10) : utc(e.start?.dateTime),
          end: e.isAllDay ? e.end?.dateTime?.slice(0, 10) : utc(e.end?.dateTime),
          allDay: !!e.isAllDay,
          source: "Outlook",
          link: e.onlineMeeting?.joinUrl,
        })),
      messages: (mail.value ?? []).map((m: any) => ({
        id: m.id,
        title: m.subject || "No subject",
        from: m.from?.emailAddress?.name ?? "",
        source: "Outlook",
      })),
    };
  },

  gmail: async (get) => {
    const base = [
      "https://gmail.googleapis.com/gmail/v1/users/me/messages",
      "https://www.googleapis.com/gmail/v1/users/me/messages",
    ];
    const list = await get(base, [
      ["q", "in:inbox is:unread newer_than:3d -category:promotions -category:social"],
      ["maxResults", "8"],
    ]);

    const messages = await Promise.all(
      (list.messages ?? []).map(async ({ id }: any) => {
        const m = await get(base.map((url) => `${url}/${id}`), [
          ["format", "metadata"],
          ["metadataHeaders", "Subject"],
          ["metadataHeaders", "From"],
        ]);
        const header = (name: string) =>
          m.payload?.headers?.find((h: any) => h.name === name)?.value ?? "";

        return {
          id,
          title: header("Subject") || "No subject",
          from: header("From").replace(/\s*<.*>$/, ""),
          source: "Gmail",
        };
      }),
    );

    return { messages };
  },

  google_tasks: async (get, day) => {
    const base = [
      "https://tasks.googleapis.com/tasks/v1",
      "https://www.googleapis.com/tasks/v1",
    ];
    const lists = await get(base.map((b) => `${b}/users/@me/lists`));

    const perList = await Promise.all(
      (lists.items ?? []).slice(0, 8).map((list: any) =>
        get(base.map((b) => `${b}/lists/${list.id}/tasks`), [
          ["showCompleted", "false"],
          ["maxResults", "100"],
        ])
      ),
    );

    return {
      tasks: perList
        .flatMap((data: any) => data.items ?? [])
        .filter((t: any) => t.title && (!t.due || t.due.slice(0, 10) <= day.date))
        .map((t: any) => ({
          id: `gtask:${t.id}`,
          title: t.title,
          date: t.due ? t.due.slice(0, 10) : null,
          source: "Google Tasks",
        })),
    };
  },

  clickup: async (get, day) => {
    const base = "https://api.clickup.com/api/v2";
    const [me, teams] = await Promise.all([get(`${base}/user`), get(`${base}/team`)]);

    const perTeam = await Promise.all(
      (teams.teams ?? []).slice(0, 3).map((team: any) =>
        get(`${base}/team/${team.id}/task`, [
          ["assignees[]", String(me.user?.id)],
          ["due_date_lt", String(Date.parse(day.timeMax))],
          ["include_closed", "false"],
          ["subtasks", "true"],
        ])
      ),
    );

    return {
      tasks: perTeam
        .flatMap((data: any) => data.tasks ?? [])
        .map((t: any) => ({
          id: `clickup:${t.id}`,
          title: t.name,
          date: t.due_date ? new Date(Number(t.due_date)).toISOString().slice(0, 10) : null,
          source: "ClickUp",
        })),
    };
  },

  slack: async (get) => {
    const after = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10);
    const data = await get("https://slack.com/api/search.messages", [
      ["query", `to:me after:${after}`],
      ["count", "8"],
      ["sort", "timestamp"],
    ]);

    return {
      messages: (data.messages?.matches ?? []).map((m: any) => ({
        id: `${m.channel?.id}:${m.ts}`,
        title: String(m.text ?? "").slice(0, 140) || "Message",
        from: m.username ?? "",
        source: "Slack",
      })),
    };
  },

  teams: async (get) => {
    const data = await get("https://graph.microsoft.com/v1.0/me/chats", [
      ["$expand", "lastMessagePreview"],
      ["$top", "20"],
    ]);
    const since = Date.now() - 3 * 864e5;

    return {
      messages: (data.value ?? [])
        .filter((c: any) => Date.parse(c.lastMessagePreview?.createdDateTime) > since)
        .slice(0, 8)
        .map((c: any) => ({
          id: c.id,
          title: String(c.lastMessagePreview.body?.content ?? "")
            .replace(/<[^>]*>/g, " ").trim().slice(0, 140) || "Message",
          from: c.lastMessagePreview.from?.user?.displayName ?? c.topic ?? "",
          source: "Microsoft Teams",
        })),
    };
  },

  google_meet: async () => ({
    note: "Meet links arrive with your Google Calendar events.",
  }),

  whatsapp_business: async () => ({
    note: "Connected. WhatsApp has no way to read past messages, so nothing is added to the plan.",
  }),
};

async function readDaySources(
  userId: string,
  day: { date: string; timeMin: string; timeMax: string },
) {
  const composioKey = Deno.env.get("COMPOSIO_API_KEY");
  const events: SourceEvent[] = [];
  const tasks: SourceTask[] = [];
  const messages: SourceMessage[] = [];
  const sources: { name: string; ok: boolean; detail: string }[] = [];

  if (!composioKey) return { events, tasks, messages, sources };

  await Promise.all(
    (Object.keys(INTEGRATION_CONFIGS) as IntegrationKey[]).map(async (key) => {
      const integration = INTEGRATION_CONFIGS[key];
      const authConfigId = Deno.env.get(integration.env);
      if (!authConfigId) return;

      try {
        const account = await findIntegrationAccount(
          composioKey,
          authConfigId,
          integration.toolkit,
          userId,
        );
        if (!account) return;

        const result = await READERS[key](
          (urls, query, headers) =>
            proxyGet(composioKey, account.id, userId, urls, query, headers),
          day,
        );

        events.push(...(result.events ?? []));
        tasks.push(...(result.tasks ?? []));
        messages.push(...(result.messages ?? []));

        const counts = [
          result.events && `${result.events.length} events`,
          result.tasks && `${result.tasks.length} tasks`,
          result.messages && `${result.messages.length} messages`,
        ].filter(Boolean).join(", ");

        sources.push({ name: integration.name, ok: true, detail: result.note ?? counts });
      } catch (error) {
        console.error("Source failed:", key, error);
        sources.push({
          name: integration.name,
          ok: false,
          detail: error instanceof Error ? error.message : "Could not read.",
        });
      }
    }),
  );

  return { events, tasks, messages, sources };
}

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

// Turns any event time into HH:MM on the user's own clock for `date`.
function localClock(value: unknown, timezone: string, date: string, fallback: string) {
  const text = String(value ?? "");
  if (!text.includes("T")) return fallback;

  // No offset means it is already local time.
  if (!/(Z|[+-]\d\d:?\d\d)$/.test(text)) {
    const day = text.slice(0, 10);
    return day < date ? "00:00" : day > date ? "23:59" : text.slice(11, 16);
  }

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(text));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const day = `${get("year")}-${get("month")}-${get("day")}`;

  return day < date ? "00:00" : day > date ? "23:59" : `${get("hour")}:${get("minute")}`;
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

    // ACTION: Today's events, tasks and messages from every connected app.
    if (body.action === "day_sources") {
      const timeMin = Date.parse(body.timeMin);
      const timeMax = Date.parse(body.timeMax);
      const date = String(body.date ?? "");

      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !(timeMax > timeMin) ||
        timeMax - timeMin > 48 * 60 * 60 * 1000
      ) {
        return json({ error: "Invalid date range." }, 400);
      }

      return json(await readDaySources(user.id, {
        date,
        timeMin: new Date(timeMin).toISOString(),
        timeMax: new Date(timeMax).toISOString(),
      }));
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
        account = await findIntegrationAccount(
          composioKey,
          authConfigId,
          "googlecalendar",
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
        error: `You have used all ${LIMIT} AI plans for today.`,
      }, 429);
    }

    // Give the model one simple clock: everything in the user's local time.
    const busy = events
      .filter((e: any) => !e.allDay && e.start)
      .map((e: any) => {
        const start = localClock(e.start, String(timezone), today, "00:00");
        const end = localClock(e.end, String(timezone), today, "");
        return {
          title: String(e.title ?? "Event").slice(0, 200),
          start,
          end: end > start ? end : start,
        };
      });
    const allDay = events.filter((e: any) => e.allDay).map((e: any) => String(e.title));

    const messages = [
      {
        role: "system",
        content: `You are VAYRO's daily planning assistant.

Create a realistic schedule for today. All times are the user's local 24-hour clock.

Rules:
- Schedule tasks between now and dayEnd.
- "busy" entries are fixed commitments. Never overlap them and do not repeat them as blocks.
- A task with fixedTime=true keeps its time.
- Prioritize top tasks, urgent work, and tasks due today, then overdue, then undated.
- Estimate a sensible length for each task from its title.
- Leave short breaks between focused sessions.
- Do not invent tasks, meetings, or deadlines.
- Copy each task id exactly. Use null as the id for breaks.
- Leave out a task that cannot reasonably fit.
- Return ONLY JSON: {"blocks":[{"id":"task id or null","title":"...","start":"HH:MM","end":"HH:MM"}],"note":"One short sentence explaining the plan."}`,
      },
      {
        role: "user",
        content: JSON.stringify({ date: today, now, dayEnd, busy, allDay, tasks }),
      },
    ];

    const askGroq = (extra: Record<string, unknown>) =>
      fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${groqKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          max_completion_tokens: 4000,
          response_format: { type: "json_object" },
          messages,
          ...extra,
        }),
      });

    let response = await askGroq({ reasoning_effort: "low", include_reasoning: false });
    // Some models reject the reasoning options.
    if (response.status === 400) response = await askGroq({});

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

    // Keep every usable block. Drop only the bad or overlapping ones.
    const isClock = (v: unknown) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v));
    const taken = busy.map((e: any) => [toMinutes(e.start), toMinutes(e.end)]);
    const taskIds = new Set(tasks.map((t: any) => String(t.id)));

    plan.blocks = plan.blocks
      .filter((b: any) =>
        b && typeof b.title === "string" && isClock(b.start) && isClock(b.end) &&
        b.end > b.start && b.start >= now && b.end <= dayEnd
      )
      .sort((a: any, b: any) => a.start.localeCompare(b.start))
      .filter((b: any) => {
        const [start, end] = [toMinutes(b.start), toMinutes(b.end)];
        if (taken.some(([from, to]: number[]) => start < to && end > from)) return false;
        taken.push([start, end]);
        return true;
      })
      .map((b: any) => ({
        id: taskIds.has(String(b.id)) ? String(b.id) : null,
        title: b.title,
        start: b.start,
        end: b.end,
      }));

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