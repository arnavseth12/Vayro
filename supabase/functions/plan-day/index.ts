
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
  }

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const token = Deno.env.get("HF_TOKEN")!;
    const model = Deno.env.get("HF_MODEL")!;
    const composioKey = Deno.env.get("COMPOSIO_API_KEY");

if (!composioKey) {
  return json({ error: "Missing Composio API key." }, 500);
}

    if (!token || !model) {
      return json({ error: "Missing Hugging Face secrets." }, 500);
    }

    const asUser = createClient(url, anonKey, {
      global: {
        headers: {
          Authorization: req.headers.get("Authorization") ?? "",
        },
      },
    });

    const { data: { user }, error: authError } =
      await asUser.auth.getUser();

    if (authError || !user) {
      return json({ error: "Sign in first." }, 401);
    }


// Read the requested action
const body = await req.json().catch(() => ({}));

// CONNECT GOOGLE CALENDAR
if (body.action === "connect_google") {
  const composioKey = Deno.env.get("COMPOSIO_API_KEY");
  const authConfigId = Deno.env.get("COMPOSIO_GOOGLE_AUTH_CONFIG_ID");

  if (!composioKey || !authConfigId) {
    return json({ error: "Missing Composio configuration." }, 500);
  }

  const response = await fetch(
    "https://backend.composio.dev/api/v3.1/connected_accounts/link",
    {
      method: "POST",
      headers: {
        "x-api-key": composioKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        auth_config_id: authConfigId,
        user_id: user.id
      })
    }
  );

  const result = await response.json();

  if (!response.ok) {
    console.error("Composio error:", result);
    return json({ error: "Could not connect Google Calendar." }, 502);
  }

  return json({
    redirect_url: result.redirect_url
  });
}


    const admin = createClient(
      url,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const day = new Date().toISOString().slice(0, 10);

    const { data: row } = await admin
      .from("plan_runs")
      .select("n")
      .eq("user_id", user.id)
      .eq("day", day)
      .maybeSingle();

    if ((row?.n ?? 0) >= 1) {
      return json({ error: "One AI plan per day on the free plan." }, 429);
    }

const {
  tasks = [],
  events = [],
  now = "09:00",
  dayEnd = "18:00",
} = body;

    if (!Array.isArray(tasks) || tasks.length > 40) {
      return json({ error: "Invalid tasks." }, 400);
    }

    const r = await fetch(
      "https://router.huggingface.co/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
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
              content: JSON.stringify({ now, dayEnd, events, tasks }),
            },
          ],
        }),
      }
    );

    if (!r.ok) {
      const errorText = await r.text();
      console.error("Hugging Face error:", errorText);
      return json({ error: "Hugging Face request failed." }, 502);
    }

    const result = await r.json();
    const text = result.choices?.[0]?.message?.content ?? "";

    const cleaned = text
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();

    const plan = JSON.parse(cleaned);

    if (!Array.isArray(plan.blocks)) {
      return json({ error: "Invalid AI plan format." }, 502);
    }

    await admin.from("plan_runs").upsert({
      user_id: user.id,
      day,
      n: (row?.n ?? 0) + 1,
    });

    return json(plan);

  } catch (error) {
    console.error("Plan function error:", error);
    return json({ error: "Something went wrong creating your plan." }, 500);
  }
});
