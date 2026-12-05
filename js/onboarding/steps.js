'use strict';
// Each step: draw(container, redraw). Add, remove or reorder steps here.
let themeFilter='All';
const heading=(w,title,sub)=>w.append(el('h1',{textContent:title}),el('p',{className:'lead',textContent:sub}));
const chips=(options,current,pick)=>el('div',{className:'chips'},...options.map(o=>{const b=btn(o,()=>pick(o));b.setAttribute('aria-pressed',current.includes(o));return b}));

const STEPS=[
{name:'Welcome',draw(w,redraw){
  heading(w,'Welcome to vayro','A calm daily planner. It starts simple, and you add only what you want.');
  w.append(el('h3',{textContent:'What should we call you?'}),field('Your first name (optional)',state.settings.userName,v=>{state.settings.userName=v;save()}),
    ...(sandbox?[el('p',{className:'muted',textContent:'Import and remote save are hidden in test mode.'})]:[el('details',{},el('summary',{textContent:'I already use vayro'}),el('h3',{textContent:'Sign in'}),authForm({mode:'in',onChange:redraw}),el('h3',{textContent:'Or bring a backup'}),el('p',{},importButton()),
      el('details',{},el('summary',{textContent:'Advanced: my own server'}),syncPanel(redraw)))]));
}},
{name:'Look',draw(w,redraw){
  heading(w,'Make it yours','Pick a color mood. You can change it any time.');
  w.append(chips(['All',...new Set(THEMES.map(t=>t.group))],[themeFilter],g=>{themeFilter=g;redraw()}),themeGrid(redraw,themeFilter),
    el('details',{},el('summary',{textContent:'Fine-tune accent, font and size'}),lookControls(redraw)));
}},
{name:'Sections',draw(w,redraw){
  heading(w,'Keep it simple','Today, Week, Inbox and Community are always here. Switch on anything else you want.');
  w.append(sectionPicker(redraw));
}},
{name:'First tasks',draw(w,redraw){
  heading(w,'What matters today?','Add up to three. You can also leave this empty.');
  const top=itemsOn(dayKey()).filter(i=>i.top);
  w.append(...top.map((i,n)=>el('div',{textContent:`${n+1}. ${i.title}`})));
  if(top.length<MAX_TOP)w.append(adder('A top task for today',v=>{addTask(v,dayKey(),true);redraw()},{redraw:false}));
}},
{name:'Account',finish:'Start writing',draw(w,redraw){
  heading(w,`Save your notes${state.settings.userName?', '+state.settings.userName:''}`,'Make a free account to keep your planner safe and open it on any device. Or skip this and sign up later in Settings.');
  w.append(authForm({mode:'up',onChange:redraw}),
    el('p',{className:'muted',textContent:'Press C any time to save a thought. Visit Community when you want a template.'}));
}}];
