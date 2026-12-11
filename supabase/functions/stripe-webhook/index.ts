/*
  stripe-webhook — records a Stripe subscription for one Blumi user.

  Stripe sends the event. We verify the signature, then write the status to
  public.subscriptions. The app reads that row before it opens.

  Secrets:
    STRIPE_WEBHOOK_SECRET
    SUPABASE_URL
    SUPABASE_SERVICE_ROLE_KEY
*/

import { createClient } from "npm:@supabase/supabase-js@2";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const encoder = new TextEncoder();

function hex(buffer: ArrayBuffer) {
  return [...new Uint8Array(buffer)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i += 1) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

async function verifyStripeSignature(payload: string, header: string, secret: string) {
  const parts = header.split(",").map((part) => part.trim());
  const timestamp = parts.find((part) => part.startsWith("t="))?.slice(2);
  const signatures = parts
    .filter((part) => part.startsWith("v1="))
    .map((part) => part.slice(3));

  if (!timestamp || !signatures.length) return false;

  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > 300) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`${timestamp}.${payload}`),
  );
  const expected = hex(digest);

  return signatures.some((signature) => safeEqual(signature, expected));
}

const admin = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  { auth: { persistSession: false } },
);

type SubscriptionRow = {
  user_id: string;
  stripe_customer_id?: string | null;
  stripe_subscription_id?: string | null;
  status: string;
  price_id?: string | null;
  current_period_end?: string | null;
  cancel_at_period_end?: boolean;
};

async function save(row: SubscriptionRow) {
  const { error } = await admin.from("subscriptions").upsert(
    { ...row, updated_at: new Date().toISOString() },
    { onConflict: "user_id" },
  );

  if (error) throw error;
}

async function findUser(customerId?: string | null, subscriptionId?: string | null) {
  if (!customerId && !subscriptionId) return null;

  const filters = [];
  if (customerId) filters.push(`stripe_customer_id.eq.${customerId}`);
  if (subscriptionId) filters.push(`stripe_subscription_id.eq.${subscriptionId}`);

  const { data, error } = await admin
    .from("subscriptions")
    .select("user_id")
    .or(filters.join(","))
    .maybeSingle();

  if (error) throw error;
  return data?.user_id ?? null;
}

function periodEnd(subscription: any) {
  const value =
    subscription.current_period_end ??
    subscription.items?.data?.[0]?.current_period_end ??
    null;

  return value ? new Date(Number(value) * 1000).toISOString() : null;
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return json({ error: "Method not allowed." }, 405);
  }

  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  if (!secret) {
    console.error("Missing STRIPE_WEBHOOK_SECRET");
    return json({ error: "Webhook is not set up." }, 500);
  }

  const body = await request.text();
  const signature = request.headers.get("stripe-signature") ?? "";

  if (!(await verifyStripeSignature(body, signature, secret))) {
    return json({ error: "Invalid signature." }, 400);
  }

  let event: any;
  try {
    event = JSON.parse(body);
  } catch {
    return json({ error: "Invalid JSON." }, 400);
  }

  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object;

      if (session.mode === "subscription" && session.client_reference_id) {
        await save({
          user_id: session.client_reference_id,
          stripe_customer_id: session.customer ?? null,
          stripe_subscription_id: session.subscription ?? null,
          status: "active",
          price_id: null,
          current_period_end: null,
          cancel_at_period_end: false,
        });
      }
    }

    if (
      event.type === "customer.subscription.created" ||
      event.type === "customer.subscription.updated" ||
      event.type === "customer.subscription.deleted"
    ) {
      const subscription = event.data.object;
      const customerId =
        typeof subscription.customer === "string"
          ? subscription.customer
          : subscription.customer?.id ?? null;

      const userId =
        subscription.metadata?.user_id ??
        (await findUser(customerId, subscription.id));

      if (userId) {
        await save({
          user_id: userId,
          stripe_customer_id: customerId,
          stripe_subscription_id: subscription.id,
          status: subscription.status ?? "inactive",
          price_id: subscription.items?.data?.[0]?.price?.id ?? null,
          current_period_end: periodEnd(subscription),
          cancel_at_period_end: Boolean(subscription.cancel_at_period_end),
        });
      }
    }

    if (event.type === "invoice.payment_failed") {
      const invoice = event.data.object;
      const customerId =
        typeof invoice.customer === "string"
          ? invoice.customer
          : invoice.customer?.id ?? null;
      const userId = await findUser(customerId, null);

      if (userId) {
        await save({
          user_id: userId,
          stripe_customer_id: customerId,
          status: "past_due",
        });
      }
    }
  } catch (error) {
    console.error("Stripe webhook failed:", error);
    return json({ error: "Could not save the subscription." }, 500);
  }

  return json({ received: true });
});
