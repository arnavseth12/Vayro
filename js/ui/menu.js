'use strict';
// The sidebar lives behind a three-line button and slides open over the page, so it takes no room when closed.
ICON_PATHS.menu='<path d="M4 7h16M4 12h16M4 17h16"/>';
const navBtn=el('button',{type:'button',id:'menubtn',className:'menubtn'});
navBtn.append(icon('menu'));
navBtn.setAttribute('aria-label','Open menu');navBtn.setAttribute('aria-controls','side');navBtn.setAttribute('aria-expanded','false');
const navShade=el('div',{id:'menushade',className:'menushade'});
document.body.append(navBtn,navShade);
function setNav(open){
  document.body.classList.toggle('menu-open',open);
  navBtn.setAttribute('aria-expanded',open);navBtn.setAttribute('aria-label',open?'Close menu':'Open menu');
  navBtn.replaceChildren(icon(open?'close':'menu'));
}
const closeNav=()=>setNav(false);
navBtn.onclick=()=>{const open=!document.body.classList.contains('menu-open');setNav(open);if(open)$('#side button')?.focus()};
navShade.onclick=closeNav;
addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('menu-open')){closeNav();navBtn.focus()}});
// Choosing something in the menu closes it. Expanding folders and small row actions keep it open.
$('#side').addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(b&&!b.closest('.chev,.act,.addrow,.keepmenu'))closeNav();
});