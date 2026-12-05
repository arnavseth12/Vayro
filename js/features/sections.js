'use strict';
// vayro starts simple. These sections can be switched on or off; hiding one never deletes anything.
const SECTIONS=[
  ['habits','Habits and routines','Small things you repeat'],
  ['reset','Weekly reset','A short review once a week'],
  ['goals','Goals and projects','Bigger things, broken into steps'],
  ['notes','Notes and folders','Pages for anything you want to keep'],
  ['areas','Life areas','Sort notes into Home, Health, Money and more'],
  ['classes','Classes','A weekly class schedule for students']];
const shows=id=>!!state.settings.show[id];
function setShow(id,on){state.settings.show[id]=on;save()}
function sectionPicker(redraw){
  return el('div',{className:'picker'},...SECTIONS.map(([id,name,about])=>{
    const b=btn('',()=>{setShow(id,!shows(id));redraw()},{className:'pick'});
    b.setAttribute('aria-pressed',shows(id));
    b.append(el('strong',{textContent:name}),el('span',{className:'muted',textContent:about}));return b;
  }));
}
