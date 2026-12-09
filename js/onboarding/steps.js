'use strict';
// Each step: {name, draw(container, redraw), finish?}. Add, remove or reorder steps here.
let themeFilter='All', justDone='', accountSeen=false;
const heading=(w,title,sub)=>w.append(el('h1',{textContent:title}),el('p',{className:'lead',textContent:sub}));
const chips=(options,current,pick)=>el('div',{className:'chips'},...options.map(o=>{const b=btn(o,()=>pick(o));b.setAttribute('aria-pressed',current.includes(o));return b}));

// What people want Vayro for. Picking one switches on the sections it needs; "tag" feeds template suggestions.
const INTENTS=[
  ['Classes and assignments',['classes'],'Track classes and dates'],
  ['Daily routines',['habits'],''],
  ['Habits',['habits'],'Stay focused'],
  ['Bigger goals',['goals'],''],
  ['Notes and reading',['notes'],'Take notes'],
  ['Writing and research',['notes'],'Write papers'],
  ['Journaling',[],''],
  ['A weekly review',['reset'],'']];
const STAGES=['High school','College','Work','Something else'];
const SUGGEST={
  'High school':['Finish homework','Study for the next test','Pack my bag','Review today\'s notes'],
  'College':['Read chapter 3','Start the assignment due soonest','Email my professor','Review today\'s notes'],
  'Work':['Reply to important emails','Prepare for the next meeting','Finish one key task','Plan tomorrow'],
  'Something else':['Tidy for 10 minutes','Go for a walk','Call someone I miss','Plan tomorrow']};
const START_HABITS=['Drink water','Read for 10 minutes','Tidy for 10 minutes','Walk outside'];

function applyIntents(){
  const s=state.settings, picked=INTENTS.filter(i=>s.intents.includes(i[0]));
  s.goals=[...new Set(picked.map(i=>i[2]).filter(Boolean))];
  const want=new Set(picked.flatMap(i=>i[1]));
  if(s.load==='Packed')want.add('reset');
  for(const k of ['classes','habits','goals','notes','reset'])s.show[k]=want.has(k)||(!s.intents.length&&s.show[k]);
  if(s.show.notes)s.open.notes=true;
  save();
}
// A small, real-looking Today card in the current theme.
function miniToday(){
  const rows=[['Finish the lab outline',true],['Email my professor',false],['Read chapter 3',false]];
  const card=el('div',{className:'ob-mini'},el('div',{className:'kicker',textContent:new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})}),
    el('strong',{textContent:'Today'}),
    ...rows.map(([t,d])=>el('div',{className:'ob-row'+(d?' done':'')},el('span',{className:'ob-box'},...(d?[icon('check')]:[])),el('span',{textContent:t}))));
  card.setAttribute('aria-hidden','true');return card;
}
const inkLine=(w,text)=>w.append(el('p',{className:'muted',textContent:text}));

const STEPS=[
{name:'Welcome',draw(w,redraw){
  heading(w,'Plan today in a minute.','Vayro is a calm daily planner. A few questions, and it is set up for you.');
  // Appears as soon as a name is typed and moves on to the next step.
  const go=btn('Continue',()=>{
    // Go straight to the next step with the same onboard(step) call the account code uses.
    const next=STEPS.findIndex(x=>x.name==='Welcome')+1;
    state.settings.step=next;save();onboard(next);
  },{className:'primary'});
  go.hidden=!state.settings.userName.trim();
  w.append(miniToday(),el('h3',{textContent:'What should we call you?'}),field('Your first name (optional)',state.settings.userName,v=>{state.settings.userName=v;save();go.hidden=!v.trim()}),
    el('div',{className:'form'},go),
    ...(sandbox?[el('p',{className:'muted',textContent:'Import and sign-in are hidden in test mode.'})]:[el('details',{},el('summary',{textContent:'I already use Vayro'}),el('h3',{textContent:'Sign in'}),authForm({mode:'in',onChange:redraw}),el('h3',{textContent:'Or bring a backup'}),el('p',{},importButton()),
      el('details',{},el('summary',{textContent:'Advanced: my own server'}),syncPanel(redraw)))]));
}},
{name:'Focus',draw(w,redraw){
  heading(w,'What brings you here?','Pick as many as you like. Vayro only shows what you need.');
  const s=state.settings;
  w.append(chips(INTENTS.map(i=>i[0]),s.intents,name=>{
    s.intents=s.intents.includes(name)?s.intents.filter(x=>x!==name):[...s.intents,name];applyIntents();redraw();
  }),el('p',{className:'muted',textContent:s.intents.length?'Nice. You can change this any time in Settings.':'Not sure yet? Skip this and add things later.'}));
}},
{name:'Your week',draw(w,redraw){
  const s=state.settings;
  heading(w,'Tell us about your week','This helps us suggest the right things. Nothing here is permanent.');
  w.append(el('h3',{textContent:'What are you mostly doing right now?'}),chips(STAGES,[s.stage],v=>{s.stage=v;save();redraw()}),
    el('h3',{textContent:'How busy are your days?'}),chips(['Light','Steady','Packed'],[s.load],v=>{s.load=v;applyIntents();redraw()}),
    s.load==='Packed'?el('p',{className:'muted',textContent:'A short weekly reset helps on packed weeks, so we switched it on.'}):el('span'));
}},
{name:'Look',draw(w,redraw){
  heading(w,'Make it yours','Pick a color mood. The card shows how Today will look.');
  w.append(miniToday(),chips(['All',...new Set(THEMES.map(t=>t.group))],[themeFilter],g=>{themeFilter=g;redraw()}),themeGrid(redraw,themeFilter),
    el('details',{},el('summary',{textContent:'Fine-tune accent, font and size'}),lookControls(redraw)));
}},
{name:'First day',draw(w,redraw){
  const s=state.settings, key=dayKey();
  heading(w,'Plan your first day','Add up to three things that matter today, then check one off.');
  const top=state.tasks.filter(t=>t.date===key&&t.top);
  w.append(el('div',{className:'ob-tasks'},...top.map(t=>{
    const b=btn('',()=>{t.done=!t.done;justDone=t.done?t.id:'';save();redraw()},{className:'ob-task'+(t.done?' done':'')+(justDone===t.id?' just':'')});
    b.setAttribute('aria-pressed',t.done);b.append(el('span',{className:'ob-box'},...(t.done?[icon('check')]:[])),el('span',{textContent:t.title}));return b;
  })));
  if(top.length<MAX_TOP){
    w.append(adder('A top task for today',v=>{addTask(v,key,true);redraw()},{redraw:false}),el('p',{className:'muted',textContent:'Or tap one to add it:'}),
      chips(SUGGEST[s.stage]||SUGGEST['Something else'],[],v=>{if(!state.tasks.some(t=>t.date===key&&t.title===v)){addTask(v,key,true);redraw()}}));
  }
  if(top.length&&!top.some(t=>t.done))w.append(el('p',{className:'muted',textContent:'Tap a task to check it off. It feels good.'}));
}},
{name:'Your Vayro',draw(w,redraw){
  const s=state.settings, on=SECTIONS.filter(x=>shows(x[0])).map(x=>x[1]);
  heading(w,'Here\'s your Vayro','Built from your answers. Add anything below with one tap.');
  w.append(el('h3',{textContent:'Ready for you'}),el('div',{className:'chips ob-have'},...['Today','Week','Inbox','Community',...on].map(t=>el('span',{className:'ob-tag',textContent:t}))));
  const goals=s.goals, picks=TEMPLATES.filter(t=>t.goals.some(g=>goals.includes(g)));
  const ids=(picks.length?picks.map(t=>t.id):s.stage==='Work'?['project','habits','weekly']:['weekly','habits','cornell']).slice(0,3);
  w.append(el('h3',{textContent:'Suggested templates'}),el('div',{className:'ob-cards'},...ids.map(id=>TEMPLATES.find(t=>t.id===id)).filter(Boolean).map(t=>{
    const have=installed(t);
    return el('div',{className:'ob-card'},el('div',{},icon(t.icon),el('strong',{textContent:' '+t.title})),el('p',{className:'muted',textContent:t.desc}),
      have?el('span',{className:'ob-tag',textContent:'Added'}):btn('Add',()=>{installTemplate(t);redraw()},{className:'primary'}));
  })));
  if(shows('habits')){
    w.append(el('h3',{textContent:'Small habits to start'}),el('div',{className:'chips'},...START_HABITS.map(h=>{
      const have=state.habits.some(x=>same(x.name,h)), b=btn(have?h+' · added':h,()=>{if(!have){addHabit(h);redraw()}});b.setAttribute('aria-pressed',have);return b;
    })));
  }
}},
{name:'Daily page',draw(w,redraw){
  const key=dayKey(), done=state.entries.some(e=>e.date===key);
  heading(w,'Try your daily page','Write one line about today. The typewriter has no backspace, so it is just you and your thoughts.');
  const note=el('p',{className:'muted',role:'status',textContent:done?'Saved as today\'s page. You can see it in the gallery.':''});
  const sound=btn('',()=>{state.settings.typeSound=!TypeSound.on;save();paint();TypeSound.play()},{className:'with-icon'});
  // The first paint builds the button; later ones blur the icon over to the new state.
  const paint=()=>{
    const name=TypeSound.on?'soundOn':'soundOff', text=TypeSound.on?' Sound on':' Sound off';
    if(sound.firstChild){swapIcon(sound,name);sound.lastChild.textContent=text}
    else sound.replaceChildren(icon(name),el('span',{textContent:text}));
  };
  paint();
  const ta=el('textarea',{className:'ob-paper',rows:4,placeholder:'Today I want to…',maxLength:400,disabled:done});
  ta.setAttribute('aria-label','Daily page');
  ta.addEventListener('keydown',e=>{if(e.key==='Backspace'||e.key==='Delete'){e.preventDefault();TypeSound.play('stuck');note.textContent='No backspace. Keep going; mistakes are part of it.'}});
  ta.addEventListener('input',()=>{const v=ta.value;TypeSound.play(v.endsWith('\n')?'return':v.endsWith(' ')?'space':'key')});
  w.append(ta,el('div',{className:'chips'},sound,btn(done?'Saved':'Keep this page',()=>{
    if(done||!ta.value.trim())return;
    state.entries.unshift({id:uid(),date:key,created:Date.now(),text:ta.value,photos:[]});save();redraw();
  },{className:'primary',disabled:done})),note);
}},
{name:'Reminders',draw(w,redraw){
  const s=state.settings, h=Number(s.dayEnd), label=h===12?'12 PM':h>12?(h-12)+' PM':h+' AM';
  heading(w,'A gentle end to the day','When should Vayro offer to wrap up your day?');
  w.append(el('div',{className:'ob-notify'},icon('moon'),el('div',{},el('strong',{textContent:'Wrap up your day'}),el('div',{className:'muted',textContent:`It's ${label}. Move what's left to tomorrow.`}))),
    choose('Offer wrap-up from',[['16','4 PM'],['18','6 PM'],['20','8 PM'],['22','10 PM']],s.dayEnd,v=>{s.dayEnd=v;save();redraw()}));
  inkLine(w,'Vayro only reminds you while it is open, and it never asks to send notifications to your device.');
}},
{name:'Save',draw(w,redraw){
  heading(w,`Keep your notes safe${state.settings.userName?', '+state.settings.userName:''}`,'A free account saves your planner online and opens it on any device. You can also do this later in Settings.');
  w.append(authForm({mode:'up',split:true,onChange:redraw}));
}},
{name:'A note',finish:'Start my day',draw(w){
  const name=state.settings.userName.trim();
  const svg=(box,inner,cls)=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox',box);s.setAttribute('class',cls);s.setAttribute('aria-hidden','true');s.innerHTML=inner;return s};
  const sprig=svg('0 0 120 150','<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path pathLength="1" d="M60 146 C57 112 63 78 60 18"/><path pathLength="1" d="M60 104 C38 100 26 86 24 66 C44 68 58 82 60 104Z"/><path pathLength="1" d="M60 80 C82 76 94 62 96 44 C76 46 62 58 60 80Z"/><path pathLength="1" d="M60 52 C44 48 36 38 36 24 C50 26 59 36 60 52Z"/><path pathLength="1" d="M60 28 C72 24 80 16 80 6 C70 8 62 16 60 28Z"/></g>','ob-sprig');
  const sign=svg('0 0 170 56','<path pathLength="1" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M6 38 C16 8 28 6 26 30 C24 50 38 14 50 22 C58 28 46 44 58 38 C70 32 74 22 84 28 C94 34 80 46 104 36 C126 28 140 40 164 34"/>','ob-sign');
  w.append(el('h1',{textContent:'You\'re all set'}),el('article',{className:'ob-note'},sprig,
    el('p',{className:'ob-hello',textContent:'Hello'+(name?', '+name:'')+','}),
    ...FOUNDER.lines.map(l=>el('p',{textContent:l})),
    el('div',{className:'ob-sig'},sign,el('div',{className:'ob-name',textContent:FOUNDER.name||FOUNDER.role}),...(FOUNDER.name?[el('div',{className:'muted',textContent:FOUNDER.role})]:[]))),
    el('p',{className:'muted',textContent:'Press C any time to save a thought. Today will keep a short checklist until you have tried everything.'}));
}}];