'use strict';
const VIEWS={today:today_,day,inbox,week,goals,areas,habits,reset,page,calendar,community,typewriter,journal,settings,admin};
function render(){
  closeMenu();applyTheme();renderSide();
  const m=el('div',{className:'wrap'});$('#main').replaceChildren(m);VIEWS[view.name](m);
}
addEventListener('keydown',e=>{
  if($('.overlay'))return;
  const mod=e.ctrlKey||e.metaKey;
  if(mod&&e.key.toLowerCase()==='k'){e.preventDefault();palette();return}
  if(view.name==='typewriter'){
    // Start typing anywhere on the daily page and it lands on the paper.
    if(!mod&&!e.altKey&&e.key.length===1&&!e.target.closest('input,textarea,select,button,summary'))$('#typeinput')?.focus();
    return;
  }
  // C captures from anywhere you aren't already typing.
  if(!mod&&!e.altKey&&e.key.toLowerCase()==='c'&&!e.target.closest('input,textarea,select,[contenteditable="true"]')){e.preventDefault();quickCapture()}
});
addEventListener('mousedown',e=>{if(menu&&!menu.box.contains(e.target))closeMenu()});
navigator.storage?.persist?.().catch(()=>{});
if(state.settings.straight&&get(state.settings.last))view={name:'page',id:state.settings.last};
render();
if(!state.settings.onboarded&&!(adminOn()&&location.hash==='#admin')){
  // New visitors see sign-up first (when accounts are set up), then setup.
  if(Account.configured()&&!Account.signedIn&&!state.settings.gateDone)gate();else onboard(state.settings.step||0);
}
setInterval(checkReminders,5000);
if(adminOn()&&location.hash==='#admin'&&!$('.overlay'))go('admin');
Sync.start();
// Follows sign-in changes (this tab, other tabs, or an expired session).
let lastUser=Account.user?.id||'';
Account.subscribe('app',async()=>{
  const now=Account.user?.id||'';
  if(now===lastUser)return;
  lastUser=now;
  if(now)await afterSignIn();
  else if(Sync.info.mode==='cloud'){Sync.disconnect();renderSide();toast('Signed out. Your notes stay in this browser.')}
});
if(Account.signedIn&&Sync.info.mode!=='cloud')afterSignIn();
// Back from a Google/Apple/GitHub sign-in or an email link?
Account.init().then(async r=>{
  if(r.error)toast(r.error);else if(r.info)toast(r.info);
  if(r.signedIn){lastUser=Account.user.id;await afterSignIn();if(r.flow==='recover')passwordDialog(true)}
});