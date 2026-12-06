'use strict';
let wrapOpen=false;
const clock=t=>{const [h,min]=t.split(':').map(Number);return new Date(2000,0,1,h,min).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})};
// Events and timed tasks for a day, in one list by time.
function timeline(d,items=itemsOn(dayKey(d))){
  return [...eventsOn(d).map(e=>({time:e.time||'',row:()=>eventRow(e)})),
    ...items.filter(i=>i.time).map(i=>({time:i.time,row:()=>taskRow(i,{showTime:true})}))]
    .sort((a,b)=>a.time.localeCompare(b.time));
}
const SECTION_ICONS={'Your top 3':'star','Coming up':'clock','Also today':'check','Daily habits':'repeat'};
const section=(title,...children)=>el('section',{className:'today-block'},el('h2',{},icon(SECTION_ICONS[title]),title),...children);
const hint=text=>el('p',{className:'muted',textContent:text});
// The header's sun travels from 6 AM to 10 PM.
function dayArc(now){
  const part=Math.min(1,Math.max(0,(now.getHours()+now.getMinutes()/60-6)/16));
  const sun=el('span',{className:'sun'+(now.getHours()>=19||now.getHours()<6?' moon':'')});
  sun.style.left=6+part*88+'%';sun.style.bottom=Math.sin(part*Math.PI)*28+8+'px';
  const arc=el('div',{className:'arc'},sun);arc.setAttribute('aria-hidden','true');return arc;
}

function today_(m){
  const s=state.settings, now=new Date(), key=dayKey(), hour=now.getHours();
  const greeting=`Good ${hour<12?'morning':hour<18?'afternoon':'evening'}${s.userName?', '+s.userName:''}`;
  m.append(el('header',{className:'hero'},el('div',{},el('div',{className:'kicker',textContent:now.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})}),el('h1',{textContent:'Today'}),el('p',{className:'lead',textContent:greeting+'.'})),dayArc(now)));
  if(s.step>0)m.append(btn('Finish setup →',()=>onboard(s.step),{className:'nudge'}));
  const gs=gettingStarted();if(gs)m.append(gs);
  const priorities=peekWeek(weekKey()).priorities.filter(Boolean);
  if(priorities.length)m.append(el('p',{className:'focusline'},el('strong',{textContent:'This week: '}),priorities.join(' · ')));

  const items=itemsOn(key), top=items.filter(i=>i.top), full=top.length>=MAX_TOP;
  const topRows=top.map((i,n)=>{const row=taskRow(i,{showTime:true});row.dataset.rank=n+1;return row});
  m.append(section('Your top 3',...topRows,...(full?[]:[adder(top.length?'Add another top task':'What matters most today?',v=>addTask(v,key,true))])));

  // Sections below only appear when they have something to show.
  const coming=timeline(now,items.filter(i=>!i.top));
  if(coming.length)m.append(section('Coming up',...coming.map(x=>x.row())));
  const rest=items.filter(i=>!i.time&&!i.top);
  if(rest.length||full)m.append(section('Also today',...rest.map(i=>taskRow(i)),...(full?[adder('Add a task for today',v=>addTask(v,key))]:[])));

  if(shows('habits')){
    const habits=habitsOn(now), routines=routinesOn(now);
    if(habits.length||routines.length)m.append(section('Daily habits',
      el('div',{className:'chips habits'},...habits.map(h=>{const b=btn(h.name,()=>{toggleHabit(h);render()},{className:'habit'});b.setAttribute('aria-pressed',!!h.log[key]);return b})),
      ...routines.map(r=>routineCard(r))));
    else if(!state.habits.length&&!state.routines.length)m.append(btn('+ Add a daily habit',()=>go('habits'),{className:'nudge'}));
  }
  m.append(btn('+ Quick capture',quickCapture,{className:'capturebar'}));
  const wrote=state.entries.some(e=>e.date===key);
  m.append(btn(wrote?'Today\'s page is saved. View gallery →':state.draft?'Finish your daily page →':'Write about today on the typewriter →',()=>go(wrote&&!state.draft?'journal':'typewriter'),{className:'nudge'}));

  const old=leftovers();
  if(old.length)m.append(rollover(old,'From earlier'));
  const open=items.filter(i=>!i.done), evening=hour>=Number(s.dayEnd);
  if(open.length&&(wrapOpen||evening&&s.wrapped!==key))m.append(rollover(open,'Wrap up your day',true),
    btn('Leave the rest for now',()=>{wrapOpen=false;s.wrapped=key;save();render()}));
  else if(open.length)m.append(btn('Wrap up my day',()=>{wrapOpen=true;render()},{className:'nudge'}));
  else if(items.length)m.append(el('p',{className:'lead',textContent:'All done for today. Go enjoy your evening.'}));
  if(shows('reset')&&[5,6,0].includes(now.getDay())&&!peekWeek(dayKey(resetWeeks().plan)).resetDone)m.append(btn('Take a few minutes for your weekly reset →',()=>go('reset'),{className:'nudge'}));
}