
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

const LIMIT = 1;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
  }

  if (req.method !== "POST") {
    return json({ error: "Method not allowed." }, 405);
  }

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    // Authenticate the VAYRO user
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

    const body = await req.json();

    // ACTION 1: Connect Google Calendar through Composio
    if (body.action === "connect_google") {
      const composioKey = Deno.env.get("COMPOSIO_API_KEY");
      const authConfigId = Deno.env.get(
        "COMPOSIO_GOOGLE_AUTH_CONFIG_ID"
      );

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
        }
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        console.error("Composio error:", response.status, result);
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


// ACTION: Read today's Google Calendar events
if (body.action === "calendar_events") {
  const composioKey = Deno.env.get("COMPOSIO_API_KEY");
  const authConfigId = Deno.env.get("COMPOSIO_GOOGLE_AUTH_CONFIG_ID");

  if (!composioKey || !authConfigId) {
    return json({ error: "Missing Composio configuration." }, 500);
  }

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

  // Find this user's active Google Calendar connection
  const accountsUrl = new URL(
    "https://backend.composio.dev/api/v3.1/connected_accounts"
  );

  accountsUrl.searchParams.set("user_ids", user.id);
  accountsUrl.searchParams.set("auth_config_ids", authConfigId);
  accountsUrl.searchParams.set("toolkit_slugs", "googlecalendar");
  accountsUrl.searchParams.set("statuses", "ACTIVE");
  accountsUrl.searchParams.set("limit", "10");

  const accountsResponse = await fetch(accountsUrl, {
    headers: {
      "x-api-key": composioKey,
    },
  });

  const accounts = await accountsResponse.json();

  if (!accountsResponse.ok) {
    console.error("Composio accounts error:", accounts);
    return json({ error: "Could not check calendar connection." }, 502);
  }

  const account = accounts.items?.find(
    (item: any) =>
      item.status === "ACTIVE" &&
      item.toolkit?.slug?.toLowerCase() === "googlecalendar" &&
      item.auth_config?.id === authConfigId
  );

  if (!account) {
    return json({
      error: "Google Calendar is not connected. Connect it first.",
    }, 409);
  }

  // Fetch events through Composio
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
    }
  );

  const execution = await eventsResponse.json();

  if (!eventsResponse.ok || execution.successful === false || execution.error) {
    console.error("Calendar events error:", execution);
    return json({ error: "Could not retrieve calendar events." }, 502);
  }

  const payload = execution.data?.data ?? execution.data ?? execution;
  const rawEvents = payload.items ?? [];

  // Return only the event details VAYRO needs
  const events = rawEvents
    .filter((event: any) => event.status !== "cancelled")
    .map((event: any) => ({
      id: event.id,
      title: event.summary || "Untitled event",
      start: event.start?.dateTime || event.start?.date || null,
      end: event.end?.dateTime || event.end?.date || null,
      allDay: !!event.start?.date && !event.start?.dateTime,
    }));

  return json({
    success: true,
    count: events.length,
    events,
  });
}


    // ACTION 2: Generate an AI daily plan
    const hfToken = Deno.env.get("HF_TOKEN");
    const model = Deno.env.get("HF_MODEL");

    if (!hfToken || !model) {
      return json({ error: "Missing Hugging Face secrets." }, 500);
    }

    const {
      tasks = [],
      events = [],
      now = "09:00",
      dayEnd = "18:00",
    } = body;

    if (
      !Array.isArray(tasks) ||
      tasks.length > 40 ||
      !Array.isArray(events) ||
      events.length > 100
    ) {
      return json({ error: "Invalid planner data." }, 400);
    }

    const adminKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!adminKey) {
      return json({ error: "Missing Supabase service key." }, 500);
    }

    const admin = createClient(url, adminKey);
    const day = new Date().toISOString().slice(0, 10);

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
      "https://router.huggingface.co/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${hfToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          max_tokens: 1500,
          temperature: 0.2,
          messages: [
            {
              role: "system",
              content: `You plan one person's day.
Schedule tasks between now and dayEnd.
Never overlap fixed events.
Prioritize important tasks.
Leave short breaks.
Return ONLY valid JSON:
{"blocks":[{"id":"task id or null","title":"...","start":"HH:MM","end":"HH:MM"}],"note":"one short sentence"}`,
            },
            {
              role: "user",
              content: JSON.stringify({
                now,
                dayEnd,
                events,
                tasks,
              }),
            },
          ],
        }),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Hugging Face error:", errorText);
      return json({ error: "Hugging Face request failed." }, 502);
    }

    const result = await response.json();
    const text = result.choices?.[0]?.message?.content ?? "";

    const cleaned = text
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();

    const plan = JSON.parse(cleaned);

    if (!Array.isArray(plan.blocks)) {
      return json({ error: "Invalid AI plan format." }, 502);
    }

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
