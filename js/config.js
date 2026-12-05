'use strict';
// Settings for your own deployment. Fill in after creating a Supabase project (see README, "Accounts").
// The URL and public key are meant to be public. NEVER put a secret or service_role key in this file.
const LUMA_CONFIG={
  supabaseUrl:'https://hnjnslzdwavqptcmpjyw.supabase.co',            // e.g. https://abcdxyz.supabase.co
  supabaseKey:'sb_publishable_82kY06zNOqxGROB7IKEZvg_xlVRD62O',            // the project's anon (or publishable) key
  providers:['google','apple','github'], // only list providers you have switched on in Supabase: google, apple, github, azure (Microsoft)
  adminTools:true            // set to false before sharing Luma with testers, to hide the local Admin screen
};
