'use strict';
function onboard(step){
  step=Math.min(Math.max(Math.trunc(step)||0,0),STEPS.length-1);
  $('.overlay')?.remove();
  const w=el('div',{className:'wrap'}), o=el('div',{className:'overlay'},w);
  o.setAttribute('role','dialog');o.setAttribute('aria-label','Setup');
  document.body.append(o);
  // The step is saved so a refresh resumes where you were.
  state.settings.step=step;save();
  const draw=()=>{
    const scroll=o.scrollTop;
    const bar=el('div');bar.style.width=(step+1)/STEPS.length*100+'%';
    w.replaceChildren(el('div',{className:'muted',textContent:`Step ${step+1} of ${STEPS.length} · ${STEPS[step].name}`}),el('div',{className:'progress'},bar));
    STEPS[step].draw(w,draw);
    const last=step===STEPS.length-1;
    w.append(el('div',{className:'nav'},...(step?[btn('← Back',()=>onboard(step-1))]:[]),
      btn(last?(STEPS[step].finish||'Start writing'):'Continue',()=>last?finish():onboard(step+1),{className:'primary'}),
      ...(step===0&&!sandbox&&adminOn()?[btn('Admin',()=>{o.remove();go('admin')},{className:'muted'})]:[]),
      ...(last?[]:[btn('Skip this step',()=>onboard(step+1)),btn('Finish later',later)])));
    o.scrollTop=scroll;
  };
  // Closes setup but keeps the "Finish setup" card on Today.
  const later=()=>{
    const first=!state.settings.onboarded;state.settings.onboarded=true;state.settings.step=Math.max(step,1);o.remove();
    if(first)view={name:'today'};save();render();
  };
  const finish=()=>{
    const s=state.settings;
    s.onboarded=true;s.step=0;o.remove();
    view={name:'today'};save();render();
    if(sandbox)toast('Setup finished. Look around, or exit test mode.');
  };
  draw();
}
