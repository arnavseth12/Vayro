'use strict';
// Sign up, sign in and account screens. Used by setup, Settings and the Admin screen.
const EMAIL_OK=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// After any successful sign-in: start saving to the account and pull down notes if this is a known account.
async function afterSignIn(){
  if(sandbox||!Account.signedIn)return false;
  const ok=await Sync.connectCloud(Account.user.id);
  if(!ok){await Account.signOut();return false}
  const setup=$('.overlay[aria-label="Setup"]');
  // Signed in from the welcome screen: carry on into setup (a known account skips it, below).
  if(!state.settings.onboarded&&setup?.dataset.gate){setup.remove();onboard(state.settings.step||0);return true}
  if(state.settings.onboarded&&setup){setup.remove();view={name:'today'};render();toast('Signed in. Your notes are here.')}
  else if(!state.settings.onboarded&&!setup)onboard(0);
  else renderSide();
  return true;
}

function authForm({mode='up',onChange=()=>{},split=false}={}){
  const box=el('div',{className:'auth'});
  let email='', password='', busy=false, screen=split&&Account.providers().length?'choose':'email';
  const note=el('p',{className:'auth-msg',role:'status'});
  const say=(t,bad)=>{note.textContent=t||'';note.className='auth-msg'+(bad?' error':'')};
  const guard=()=>{
    if(sandbox){say('Test mode: sign-in is switched off so your real account is not touched.',true);return false}
    if(!Account.configured()){say('Accounts are not switched on in this copy of Vayro yet. See "Accounts" in the README.',true);return false}
    return true;
  };
  async function run(fn,done){
    if(busy||!guard())return;
    busy=true;say('One moment…');box.querySelectorAll('button,input').forEach(x=>x.disabled=true);
    try{
      const r=await fn();
      if(Account.signedIn&&!sandbox){if(await afterSignIn()){onChange();return}else{say('You are still signed out.',true)}}
      else say(done?.(r)||'',false);
    }catch(e){say(e.message,true)}
    finally{busy=false;if(box.isConnected)box.querySelectorAll('button,input').forEach(x=>x.disabled=false)}
  }
  const emailOK=()=>{if(!EMAIL_OK.test(email.trim())){say('Enter a valid email address.',true);return false}return true};
  const tabs=()=>el('div',{className:'chips',role:'group'},
    ...[['up','Create account'],['in','Sign in']].map(([m,t])=>{const b=btn(t,()=>{mode=m;say('');draw()});b.setAttribute('aria-pressed',mode===m);return b}));

  function draw(){
    box.replaceChildren();
    if(Account.signedIn){box.append(accountPanel(onChange));return}
    const providers=Account.providers();
    box.append(tabs());
    if(providers.length&&screen==='choose'){
      box.append(el('div',{className:'auth-providers'},...providers.map(p=>btn((mode==='up'?'Sign up with ':'Sign in with ')+Account.PROVIDER_NAMES[p],()=>run(()=>Account.oauth(p)),{className:'provider provider-'+p})),
        btn('Continue with email',()=>{screen='email';say('');draw()},{className:'provider'})),note);
      if(!Account.webOK())box.append(el('p',{className:'muted',textContent:'Google, Apple and email links need Vayro opened from a web address (for example http://localhost:3000), not as a file.'}));
      return;
    }
    if(providers.length&&!split){
      box.append(el('div',{className:'auth-providers'},...providers.map(p=>btn((mode==='up'?'Sign up with ':'Sign in with ')+Account.PROVIDER_NAMES[p],()=>run(()=>Account.oauth(p)),{className:'provider provider-'+p}))));
      if(!Account.webOK())box.append(el('p',{className:'muted',textContent:'Google, Apple and email links need Vayro opened from a web address (for example http://localhost:3000), not as a file.'}));
      box.append(el('p',{className:'auth-or muted',textContent:'or use your email'}));
    }
    if(split&&providers.length)box.append(btn('← Other ways to sign up',()=>{screen='choose';say('');draw()},{className:'muted'}));
    // Live checklist: only rules that are really enforced.
    const rule=text=>{const li=el('li',{},icon('check'),el('span',{textContent:text}));return li};
    const r8=rule('8 or more characters'), rMail=rule('A valid email address');
    const rules=el('ul',{className:'rules'},rMail,r8);
    const upd=()=>{r8.dataset.ok=password.length>=8;rMail.dataset.ok=EMAIL_OK.test(email.trim())};
    const e=field('Email',email,v=>{email=v;upd()},'email'), p=field(mode==='up'?'Password (8 or more characters)':'Password',password,v=>{password=v;upd()},'password');
    e.autocomplete='email';p.autocomplete=mode==='up'?'new-password':'current-password';
    const submit=el('button',{type:'submit',className:'primary',textContent:mode==='up'?'Create account':'Sign in'});
    const form=el('form',{className:'login'},e,p,...(mode==='up'?[rules]:[]),submit);
    upd();
    form.onsubmit=ev=>{
      ev.preventDefault();
      if(!emailOK())return;
      if(mode==='up'){
        if(password.length<8)return say('Use at least 8 characters.',true);
        run(()=>Account.signUp(email.trim(),password),r=>r.confirm?'Almost done. We sent a link to '+email.trim()+'. Open it to confirm, then come back and sign in.':'');
      }else{
        if(!password)return say('Enter your password.',true);
        run(()=>Account.signIn(email.trim(),password));
      }
    };
    box.append(form,el('div',{className:'chips'},
      btn('Email me a sign-in link',()=>{if(emailOK())run(()=>Account.magicLink(email.trim()),()=>'Check '+email.trim()+' for a sign-in link.')}),
      ...(mode==='in'?[btn('Forgot password?',()=>{if(emailOK())run(()=>Account.reset(email.trim()),()=>'If that email has an account, a reset link is on its way.')})]:[])),
      note,el('p',{className:'muted',textContent:'Your email is used only to sign you in. Your password is handled by the sign-in service and is never saved by Vayro.'}));
  }
  const sub='form-'+uid();
  Account.subscribe(sub,()=>{if(!box.isConnected){Account.unsubscribe(sub);return}if(!busy)draw()});
  draw();
  return box;
}

// After signing out or deleting the account, go back to the landing page. The flag tells it nobody is signed in.
function leaveToLanding(){
  try{localStorage.setItem('vayro-account','0')}catch(e){}
  location.href='./';
}

function accountPanel(onChange=()=>{}){
  const u=Account.user, info=Sync.info, box=el('div',{className:'soft account'});
  const how=u.provider&&u.provider!=='email'?(Account.PROVIDER_NAMES[u.provider]||u.provider):'email and password';
  box.append(el('h3',{textContent:'Signed in'}),el('p',{textContent:u.email||'Your account'}),el('p',{className:'muted',textContent:'Signed in with '+how+'.'}),
    el('p',{className:'muted sync-status',textContent:'Online save: '+(info.mode==='cloud'?info.message:'starting…')}),
    el('p',{className:'muted',textContent:'Notes, tasks and daily pages save to your account. Photos stay in this browser for now. Use a JSON backup to move them.'}));
  const out=btn('Sign out',async()=>{await Account.signOut();leaveToLanding()});
  box.append(el('div',{className:'chips'},btn('Save now',()=>Sync.now(),{className:'primary'}),
    ...((u.provider||'email')==='email'?[btn('Change password',()=>passwordDialog())]:[]),out,
    btn('Delete my account…',async()=>{
      if(prompt('This permanently deletes your account and the notes saved online. Notes already in this browser stay here.\n\nType DELETE to continue.')!=='DELETE')return;
      try{await Account.deleteAccount();Sync.disconnect({forget:true});leaveToLanding()}
      catch(e){alert('Could not delete the account: '+e.message)}
    })));
  return box;
}

// Used for "change password" and after following a reset link.
function passwordDialog(recovering=false){
  $('.overlay[aria-label="New password"]')?.remove();
  let pw='', again='';
  const note=el('p',{className:'error',role:'alert'});
  const form=el('form',{className:'login'},el('h1',{textContent:recovering?'Choose a new password':'Change password'}),
    Object.assign(field('New password (8 or more characters)','',v=>pw=v,'password'),{autocomplete:'new-password'}),
    Object.assign(field('Repeat new password','',v=>again=v,'password'),{autocomplete:'new-password'}),
    el('button',{type:'submit',className:'primary',textContent:'Save password'}),btn('Cancel',()=>o.remove()),note);
  const o=el('div',{className:'overlay'},el('div',{className:'wrap'},form));
  o.setAttribute('role','dialog');o.setAttribute('aria-label','New password');
  form.onsubmit=async e=>{
    e.preventDefault();
    if(pw.length<8)return note.textContent='Use at least 8 characters.';
    if(pw!==again)return note.textContent='The two passwords do not match.';
    try{await Account.updatePassword(pw);o.remove();toast('Password changed.')}catch(err){note.textContent=err.message}
  };
  document.body.append(o);
}

// Admin: point this browser at a Supabase project without editing files.
function accountSetup(){
  const c=Account.config(), box=el('div');
  let url=c.url, key=c.key;
  const note=el('p',{className:'muted',role:'status'});
  box.append(el('div',{className:'form'},field('Project URL (https://xxxx.supabase.co)',url,v=>url=v),field('Anon / publishable key',key,v=>key=v)),
    el('div',{className:'chips'},btn('Save for this browser',()=>{try{Account.saveConfig({url,key,providers:c.providers});note.textContent='Saved. Reload the page to apply it everywhere.'}catch(e){note.textContent=e.message}},{className:'primary'}),
      btn('Use js/config.js instead',()=>{Account.clearConfig();note.textContent='Cleared. Reload the page.'})),
    el('p',{className:'muted',textContent:Account.configured()?'Accounts are on in this browser.':'Accounts are off. Add your project URL and key here, or in js/config.js.'}),note);
  return box;
}

// The first screen a brand-new visitor sees, so sign-up is never missed. Skippable.
function gate(){
  $('.overlay')?.remove();
  const w=el('div',{className:'wrap'}), o=el('div',{className:'overlay'},w);
  o.setAttribute('role','dialog');o.setAttribute('aria-label','Setup');o.dataset.gate='1';
  const go_=()=>{state.settings.gateDone=true;save();o.remove();onboard(state.settings.step||0)};
  w.append(el('h1',{textContent:'Welcome to Vayro'}),el('p',{className:'lead',textContent:'A calm daily planner. Make a free account to save your notes online and open them on any device.'}),
    authForm({mode:'up',split:true,onChange:()=>{if(o.isConnected)go_()}}),
    el('div',{className:'nav'},btn('Continue without an account',go_,{className:'muted'})),
    el('p',{className:'muted',textContent:'Without an account, your notes stay in this browser. You can sign up later from the sidebar.'}));
  document.body.append(o);
}
// Sign in or create an account at any time (from the sidebar).
function accountDialog(reason){
  $('.overlay[aria-label="Account"]')?.remove();
  const w=el('div',{className:'wrap'}), o=el('div',{className:'overlay'},w);
  o.setAttribute('role','dialog');o.setAttribute('aria-label','Account');
  w.append(el('h1',{textContent:'Your account'}),el('p',{className:'lead',textContent:reason||'Save your notes online and open them on any device.'}),
    authForm({mode:'up',split:true,onChange:()=>o.remove()}),el('div',{className:'nav'},btn('Close',()=>o.remove())));
  document.body.append(o);
}