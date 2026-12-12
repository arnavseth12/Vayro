'use strict';

/* Public settings for the Blumi page. The URL and the publishable key are
   meant to be public. Never put a service_role key in this file. */
window.VAYRO_CONFIG = {
  supabaseUrl: 'https://hnjnslzdwavqptcmpjyw.supabase.co',
  supabaseKey: 'sb_publishable_82kY06zNOqxGROB7IKEZvg_xlVRD62O',
  providers: ['google'],
  stripePaymentLink: '',
  /* Yearly Stripe Payment Link. Leave empty until the yearly price exists. */
  stripeAnnualLink: '',
  /* Free trial days on the Stripe price. Set 0 to hide the trial copy. */
  trialDays: 7
};
