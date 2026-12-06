'use strict';
// A small "Getting started" card on Today. It works out what you have done from your own data,
// stays until everything is done or you hide it, and never blocks anything.
function gettingStarted(){
  const s=state.settings;
  if(!s.onboarded||s.checklistOff)return null;
  const items=[
    ['Choose your top tasks for today',state.tasks.some(t=>t.top)],
    ['Check off a task',state.tasks.some(t=>t.done)],
    ['Write a daily page',state.entries.length>0,'typewriter'],
    ['Add a template or a habit',state.nodes.some(n=>n.template)||state.habits.length>0,'community'],
    ['Save your notes to an account',Account.signedIn,'settings']];
  if(items.every(i=>i[1])){s.checklistOff=true;save();return null}
  const left=items.filter(i=>!i[1]).length;
  return el('details',{className:'soft start',open:true},
    el('summary',{textContent:`Getting started · ${items.length-left} of ${items.length}`}),
    el('ul',{className:'start-list'},...items.map(([text,done,to])=>{
      const li=el('li',{className:done?'done':''},icon(done?'check':'plus'),el('span',{className:'start-text',textContent:text}));
      if(!done&&to)li.append(btn('Open',()=>go(to),{className:'muted'}));
      return li;
    })),
    btn('Hide this',()=>{s.checklistOff=true;save();render()},{className:'muted'}));
}