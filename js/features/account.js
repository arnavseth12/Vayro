'use strict';
// Sign-in and online saving through Supabase, using its REST API directly (no library to load).
// Passwords are only ever sent to Supabase over https. vayro never stores them.
const Account=(()=>{
  const SESSION='vayro-session-v1', PKCE='vayro-pkce-v1', OVERRIDE='vayro-config-v1';
  const PROVIDER_NAMES={google:'Google',apple:'Apple',github:'GitHub',azure:'Microsoft'};
  const read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}};
  const write=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
  const listeners={};
  const notify=()=>Object.values(listeners).forEach(fn=>{try{fn()}catch(e){console.warn(e)}});
  const webOK=()=>/^https?:$/.test(location.protocol);
  const returnUrl=()=>location.origin+location.pathname;

  // Settings come from js/config.js; the Admin screen can override them in this browser for testing.
  function config(){
    const o=read(OVERRIDE)||{}, c=typeof vayro_CONFIG==='object'?vayro_CONFIG:{};
    return {url:String(o.url||c.supabaseUrl||'').replace(/\/+$/,''),key:String(o.key||c.supabaseKey||''),
      providers:(o.providers||c.providers||[]).filter(p=>PROVIDER_NAMES[p])};
  }
  const configured=()=>{const c=config();return !!(c.url&&c.key)};
  const okUrl=u=>/^https:\/\/[^\s/]+/.test(u)||/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(u);

  let session=read(SESSION);
  if(session&&!(session.refresh_token&&session.user?.id))session=null;

  function friendly(msg,status){
    const m=String(msg||'').toLowerCase();
    if(m.includes('invalid login'))return 'That email or password is wrong.';
    if(m.includes('not confirmed'))return 'Please confirm your email first. Check your inbox for the link.';
    if(status===429||m.includes('rate limit')||m.includes('too many'))return 'Too many tries. Wait a minute and try again.';
    if(m.includes('expired')||m.includes('invalid or has'))return 'That link has expired or was already used. Please request a new one.';
    if(m.includes('provider is not enabled')||m.includes('unsupported provider'))return 'That sign-in option isn\'t switched on yet.';
    if(m.includes('same password'))return 'Choose a password different from your current one.';
    return msg||'Something went wrong. Please try again.';
  }
  async function api(path,{method='POST',body,token,query={},headers={}}={}){
    const c=config();
    if(!c.url||!c.key)throw new Error('Accounts aren\'t set up in this copy of vayro.');
    const q=new URLSearchParams(query).toString();
    let res;
    try{
      res=await fetch(c.url+path+(q?'?'+q:''),{method,body:body===undefined?undefined:JSON.stringify(body),
        headers:{apikey:c.key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers}});
    }catch(e){throw Object.assign(new Error('Can\'t reach the account service. Check your connection and try again.'),{network:true})}
    const text=await res.text();let json=null;try{json=text?JSON.parse(text):null}catch(e){}
    if(!res.ok)throw Object.assign(new Error(friendly(json?.msg||json?.error_description||json?.message||json?.error,res.status)),{status:res.status,code:json?.error_code||json?.code});
    return json;
  }

  function setSession(r){
    if(!r?.access_token||!r.refresh_token||!r.user?.id)throw new Error('The sign-in response was incomplete. Please try again.');
    session={access_token:r.access_token,refresh_token:r.refresh_token,
      expires_at:r.expires_at||Math.floor(Date.now()/1000)+(r.expires_in||3600),
      user:{id:r.user.id,email:r.user.email||'',provider:r.user.app_metadata?.provider||'email'}};
    write(SESSION,session);notify();
  }
  const drop=()=>{session=null;write(SESSION,null);notify()};
  // Another tab may sign in, out or refresh; follow it.
  addEventListener('storage',e=>{if(e.key===SESSION){session=read(SESSION);notify()}});

  let refreshing=null;
  function refresh(){
    if(refreshing)return refreshing;
    const used=session.refresh_token;
    refreshing=api('/auth/v1/token',{query:{grant_type:'refresh_token'},body:{refresh_token:used}})
      .then(r=>{setSession(r);return session.access_token})
      .catch(e=>{
        // A second tab may have refreshed already (refresh tokens are single-use). Use its session.
        const latest=read(SESSION);
        if(latest&&latest.refresh_token!==used){session=latest;return latest.access_token}
        if(e.status>=400&&e.status<500)drop(); // the session is really gone
        throw e;
      }).finally(()=>{refreshing=null});
    return refreshing;
  }
  async function token(){
    if(!session)return null;
    return session.expires_at-Date.now()/1000>60?session.access_token:refresh();
  }

  // PKCE keeps sign-in tokens out of page addresses: only a one-time code travels in the link.
  const b64url=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  async function pkce(flow){
    const verifier=b64url(crypto.getRandomValues(new Uint8Array(48)));
    const challenge=b64url(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)));
    write(PKCE,{verifier,flow,at:Date.now()});
    return challenge;
  }
  const needWeb=()=>{if(!webOK())throw new Error('Open vayro from its website address (not a file on your computer) to use this.')};

  // Runs when the page loads, in case the browser just came back from a sign-in or email link.
  async function init(){
    const url=new URL(location.href), hash=new URLSearchParams(location.hash.replace(/^#/,''));
    const err=url.searchParams.get('error_description')||hash.get('error_description');
    const code=url.searchParams.get('code');
    if(!err&&!code)return {};
    for(const k of ['code','error','error_code','error_description'])url.searchParams.delete(k);
    const keepHash=hash.has('error')||hash.has('error_description')?'':location.hash;
    history.replaceState(null,'',url.pathname+(url.search)+keepHash);
    if(err)return {error:friendly(err.replace(/\+/g,' '))};
    const saved=read(PKCE);write(PKCE,null);
    if(!saved||Date.now()-saved.at>36e5)return {info:'Link opened on a different device or browser. If you confirmed your email, you can sign in now.'};
    try{
      setSession(await api('/auth/v1/token',{query:{grant_type:'pkce'},body:{auth_code:code,code_verifier:saved.verifier}}));
      if(saved.flow==='recover')api.recovering=true;
      return {signedIn:true,flow:saved.flow};
    }catch(e){return {error:e.message}}
  }

  const flowBody=async flow=>webOK()?{code_challenge:await pkce(flow),code_challenge_method:'s256'}:{};
  const query=()=>webOK()?{redirect_to:returnUrl()}:{};

  const cloudTable='/rest/v1/vayro_workspaces';
  async function db(method,q,body,prefer){
    for(let tries=0;;tries++){
      const tk=await token();if(!tk)throw new Error('Signed out');
      try{return (await api(cloudTable,{method,token:tk,query:q,body,headers:prefer?{Prefer:prefer}:{}}))||[]}
      catch(e){if(e.status===401&&tries===0){session.expires_at=0;continue}throw e}
    }
  }
  // Same shape as the own-server transport, so Sync can use either.
  const cloud={
    async get(){
      const rows=await db('GET',{select:'data,rev',limit:'1'});
      return rows.length?{status:200,rev:rows[0].rev,data:rows[0].data}:{status:404,error:'empty'};
    },
    async put(baseRev,data){
      try{
        if(baseRev===0)return {status:200,rev:(await db('POST',{},{data,rev:1},'return=representation'))[0].rev};
        const rows=await db('PATCH',{rev:'eq.'+baseRev},{data,rev:baseRev+1,updated_at:new Date().toISOString()},'return=representation');
        if(rows.length)return {status:200,rev:rows[0].rev};
      }catch(e){if(e.status!==409)throw e}
      const remote=await cloud.get();
      return remote.status===200?{...remote,status:409}:baseRev?cloud.put(0,data):remote;
    }
  };

  return {
    PROVIDER_NAMES,config,configured,webOK,init,cloud,token,
    providers:()=>config().providers,
    get signedIn(){return !!session},
    get user(){return session?.user||null},
    get recovering(){return !!api.recovering},
    subscribe:(key,fn)=>{listeners[key]=fn},unsubscribe:key=>{delete listeners[key]},
    saveConfig({url,key,providers}){
      url=String(url||'').trim().replace(/\/+$/,'');key=String(key||'').trim();
      if(!okUrl(url))throw new Error('The project URL must start with https://');
      if(key.length<20)throw new Error('That key looks too short. Paste the anon or publishable key.');
      write(OVERRIDE,{url,key,providers});notify();
    },
    clearConfig(){write(OVERRIDE,null);notify()},
    async signUp(email,password){
      const r=await api('/auth/v1/signup',{query:query(),body:{email,password,...await flowBody('signup')}});
      if(r?.access_token){setSession(r);return {signedIn:true}}
      return {confirm:true};
    },
    async signIn(email,password){setSession(await api('/auth/v1/token',{query:{grant_type:'password'},body:{email,password}}))},
    async magicLink(email){needWeb();await api('/auth/v1/otp',{query:query(),body:{email,create_user:true,...await flowBody('magic')}})},
    async reset(email){await api('/auth/v1/recover',{query:query(),body:{email,...await flowBody('recover')}})},
    async oauth(provider){
      needWeb();
      if(!PROVIDER_NAMES[provider])throw new Error('Unknown sign-in option.');
      const c=config(), challenge=await pkce('oauth');
      location.href=c.url+'/auth/v1/authorize?'+new URLSearchParams({provider,redirect_to:returnUrl(),code_challenge:challenge,code_challenge_method:'s256'});
    },
    async updatePassword(password){await api('/auth/v1/user',{method:'PUT',token:await token(),body:{password}});api.recovering=false;notify()},
    async deleteAccount(){await api('/rest/v1/rpc/delete_my_account',{token:await token(),body:{}});drop()},
    async signOut(){
      try{if(session)await api('/auth/v1/logout',{token:session.access_token,query:{scope:'local'}})}catch(e){}
      drop();
    }
  };
})();
