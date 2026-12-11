# Blumi billing setup

The site uses a Stripe Payment Link. Stripe hosts the card page. A Supabase
webhook writes the subscription. The app reads that row before it opens.

## 1. Stripe

Use **Test mode** first.

1. Create a product with a recurring price of **$9 a month**.
2. Create a **Payment Link** for that price.
3. In the Payment Link settings, set the after-payment redirect to:

   ```text
   https://YOUR-SITE/billing.html?success=1
   ```

4. Copy the Payment Link. It looks like:

   ```text
   https://buy.stripe.com/test_...
   ```

5. Add a webhook endpoint:

   ```text
   https://YOUR-PROJECT.supabase.co/functions/v1/stripe-webhook
   ```

   Send these events:

   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.payment_failed`

6. Copy the webhook signing secret. It starts with `whsec_`.

## 2. Put the link in the site

Open `js/config.js` and set:

```js
stripePaymentLink: 'https://buy.stripe.com/test_...'
```

The billing page adds the signed-in user id and email to the link. Stripe sends
the user id back in the webhook.

## 3. Database

Run this SQL in the Supabase SQL editor, or run `supabase db push`:

```text
supabase/migrations/20261211000000_subscriptions.sql
```

It creates `public.subscriptions`. A user can read only their own row. Only the
service role can write.

## 4. Deploy the webhook

```shell
cd ~/Downloads/VAYRO

supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...

supabase functions deploy stripe-webhook --no-verify-jwt
```

If the project is not linked yet:

```shell
supabase link --project-ref YOUR_PROJECT_REF
```

## 5. Test

1. Open the site and create an account.
2. The billing page opens.
3. Click **Start subscription**.
4. Pay with `4242 4242 4242 4242`, any future date and any CVC.
5. Stripe returns to `billing.html?success=1`.
6. The page waits for the webhook, then opens the app.

If the page keeps waiting, check the Stripe webhook delivery log and the
Supabase function log. The `subscriptions` table must have a row with
`status = active`.

## Local test

Stripe cannot reach `127.0.0.1`. Use the Stripe CLI to forward events:

```shell
stripe listen --forward-to https://YOUR-PROJECT.supabase.co/functions/v1/stripe-webhook
```

Use the `whsec_` value printed by that command as `STRIPE_WEBHOOK_SECRET` while
you test locally.

## Notes

- The webhook is the source of truth. Do not mark a user as paid in the browser.
- The app checks the row before it loads. If the check itself fails, the app
  stays open, so a database outage does not lock out paying users.
- Use live keys and a live Payment Link only after the test flow works.
