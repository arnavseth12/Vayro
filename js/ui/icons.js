'use strict';
// vayro's own line icons, drawn on a 24 x 24 grid. Add one here and use icon('name').
// Line weight is set in css/polish.css (--ink-w), not here, so it can follow the text beside it.
const ICON_PATHS={
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="1"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  inbox:'<path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5l2 3h4l2-3h5"/>',
  repeat:'<path d="M4 11V9a3 3 0 013-3h12M16 3l3 3-3 3M20 13v2a3 3 0 01-3 3H5M8 21l-3-3 3-3"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  moon:'<path d="M20 15A8.5 8.5 0 019 4a8.5 8.5 0 1011 11z"/>',
  people:'<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-4 2.5-6 6-6s6 2 6 6M16 5a3.2 3.2 0 010 6M17 14c2.6.4 4 2.4 4 6"/>',
  typewriter:'<path d="M7 9V3h10v6M4 9h16l1.5 11h-19zM7 13h.1M12 13h.1M17 13h.1M8 17h8"/>',
  home:'<path d="M3 11l9-8 9 8M5 10v11h14V10M10 21v-6h4v6"/>',
  work:'<path d="M2 9l10-5 10 5-10 5zM6 11.5V17c3 2.5 9 2.5 12 0v-5.5M22 9v6"/>',
  heart:'<path d="M12 20S3 14.5 3 8.5A4.7 4.7 0 0112 6a4.7 4.7 0 019 2.5C21 14.5 12 20 12 20z"/>',
  coin:'<circle cx="12" cy="12" r="9"/><path d="M15 9c-.5-1.2-1.6-1.8-3-1.8-1.7 0-3 .9-3 2.3 0 3.3 6 1.7 6 5 0 1.4-1.3 2.3-3 2.3-1.5 0-2.7-.7-3.2-2M12 5.5v13"/>',
  folder:'<path d="M3 6h6l2 2.5h10V19H3z"/>',
  file:'<path d="M6 3h9l4 4v14H6zM14 3v5h5"/>',
  note:'<path d="M5 3h14v18H5zM8 8h8M8 12h8M8 16h5"/>',
  book:'<path d="M12 6C9.5 4 6 4 3 5v14c3-1 6.5-1 9 1 2.5-2 6-2 9-1V5c-3-1-6.5-1-9 1zM12 6v14"/>',
  flask:'<path d="M9 3h6M10 3v6L4.5 19a1.5 1.5 0 001.3 2h12.4a1.5 1.5 0 001.3-2L14 9V3M7.5 15h9"/>',
  check:'<rect x="3" y="3" width="18" height="18" rx="1"/><path d="M7.5 12.5l3 3 6-7"/>',
  chart:'<path d="M3 3v18h18M8 17v-5M13 17V7M18 17v-8"/>',
  leaf:'<path d="M5 19C5 9 11 4 20 4c0 10-5 16-13 14M4 21c3-6 7-9 11-11"/>',
  grid:'<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>',
  bag:'<path d="M5 8h14l1 13H4zM8.5 10V7a3.5 3.5 0 017 0v3"/>',
  bulb:'<path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9V16h7v-2.1A6 6 0 0012 3z"/>',
  star:'<path d="M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8z"/>',
  edit:'<path d="M4 20l1-5L16 4l4 4L9 19zM14 6l4 4"/>',
  close:'<path d="M6 6l12 12M18 6L6 18"/>',
  more:'<path d="M5 12h.1M12 12h.1M19 12h.1" stroke-width="4"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  up:'<path d="M12 19V5M6 11l6-6 6 6"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="M16 16l5 5"/>',
  settings:'<path d="M3 7h11M18 7h3M3 17h3M10 17h11"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>',
  soundOn:'<path d="M4 9h4l5-4v14l-5-4H4zM16.5 9a4 4 0 010 6M19 6.5a8 8 0 010 11"/>',
  soundOff:'<path d="M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6"/>',
  image:'<rect x="3" y="4" width="18" height="16" rx="1"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M4 18l5-5 4 4 3-3 5 5"/>',
  shuffle:'<path d="M3 7h3c6 0 6 10 12 10h3M3 17h3c2 0 3.3-1.1 4.4-2.7M13.6 9.7C14.7 8.1 16 7 18 7h3M18 4l3 3-3 3M18 14l3 3-3 3"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  pin:'<path d="M8 3h8l-1 6 3 4H6l3-4zM12 13v8"/>'
};
function icon(name){
  const span=el('span',{className:'icon'});span.setAttribute('aria-hidden','true');span.dataset.name=name;
  span.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[name]||ICON_PATHS.file}</svg>`;
  return span;
}
// Changes the icon inside a button (or any element). The old icon blurs and shrinks away while
// the new one comes into focus. People who prefer less motion get a plain swap.
function swapIcon(host,name){
  host.querySelectorAll('.iconswap').forEach(s=>s.replaceWith(s.lastChild));
  const old=host.querySelector('.icon'), next=icon(name);
  if(old&&old.dataset.name===name)return;
  if(!old)return host.prepend(next);
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return old.replaceWith(next);
  const stack=el('span',{className:'iconswap'});
  old.replaceWith(stack);
  old.classList.add('out');next.classList.add('in');
  stack.append(old,next);
  setTimeout(()=>{if(stack.isConnected){next.classList.remove('in');stack.replaceWith(next)}},300);
}
// A button with an icon before its words.
function ibtn(name,text,onclick,props={}){const b=btn('',onclick,props);b.classList.add('with-icon');b.append(icon(name),el('span',{textContent:text}));return b}
// A button that is only an icon. The title is also its spoken name.
function iconBtn(name,title,onclick,props={}){const b=btn('',onclick,{title,...props});b.classList.add('icon-only');b.setAttribute('aria-label',title);b.append(icon(name));return b}
// Notes saved by earlier versions stored a picture character; these are the matching icon names.
const OLD_ICONS={'\u{1F4C4}':'file','\u{1F4C1}':'folder','\u{1F4DD}':'note','\u{1F4DA}':'book','\u{1F52C}':'flask','\u{1F9EA}':'flask','\u{1F3AF}':'target','\u{1F5D3}️':'calendar','✅':'check','\u{1F4CA}':'chart','\u{1F331}':'leaf','\u{1F9E9}':'grid','\u{1F392}':'bag','\u{1F4A1}':'bulb','⭐':'star','\u{1F3A8}':'image','\u{1F9E0}':'bulb','\u{1F393}':'work','\u{1F44B}':'sun'};
const nodeIcon=n=>OLD_ICONS[n.icon]||(ICON_PATHS[n.icon]?n.icon:n.type==='folder'?'folder':'file');
