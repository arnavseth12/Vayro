'use strict';
// Sets the theme's four colors (OKLCH) on the page. Everything else, like borders, hover and
// card surfaces, is worked out from them in css/tokens.css.
function applyTheme(){
  testBanner();
  const s=state.settings, t=THEMES.find(x=>x.name===s.theme)||THEMES[0], root=document.documentElement, r=root.style;
  for(const k of ['bg','side','text'])r.setProperty('--'+k,t[k]);
  const accent=s.accent||t.accent;
  r.setProperty('--accent',accent);
  // Label color on accent. The cutoff gives at least 4.5:1 for either choice across every theme and accent.
  const L=parseFloat((accent.match(/oklch\(\s*([\d.]+)/)||[])[1]);
  r.setProperty('--on-accent',isNaN(L)?'var(--bg)':L>=0.6?'oklch(0.15 0.01 60)':'oklch(1 0 0)');
  root.dataset.scheme=t.dark?'dark':'light';
  root.dataset.group=t.group.toLowerCase();
  if(t.name==='High Contrast')root.dataset.contrast='high';else delete root.dataset.contrast;
  const font=s.font||t.font;
  r.setProperty('--font',FONTS[font]);
  r.setProperty('--size',s.size);r.setProperty('--width',s.width);
  document.body.style.letterSpacing=font==='e'?'0.03em':'';
}
function themeGrid(redraw,group='All'){
  return el('div',{className:'grid'},...THEMES.filter(t=>group==='All'||t.group===group).map(t=>{
    const b=btn(t.name,()=>{state.settings.theme=t.name;state.settings.accent='';save();applyTheme();redraw()},{className:'swatch'});
    Object.assign(b.style,{background:t.bg,color:t.text,fontFamily:FONTS[t.font],borderBottom:`6px solid ${t.accent}`});
    b.setAttribute('aria-pressed',state.settings.theme===t.name);return b;
  }));
}
function lookControls(redraw){
  const set=(k,v)=>{state.settings[k]=v;save();applyTheme();redraw()};
  const swatches=el('div',{className:'chips'},...ACCENTS.map((c,n)=>{
    const b=btn('',()=>set('accent',c));b.style.cssText=`background:${c};width:28px;height:28px`;
    b.setAttribute('aria-label','Accent '+(n+1));b.setAttribute('aria-pressed',state.settings.accent===c);return b;
  }),btn('Theme default',()=>set('accent','')));
  return el('div',{className:'settings-rows'},
    el('div',{className:'setting'},el('span',{className:'setting-label',textContent:'Accent color'}),swatches),
    el('div',{className:'setting'},choose('Font',[['','Theme default'],['s','Sans'],['r','Serif'],['m','Mono']],state.settings.font,v=>set('font',v))),
    el('div',{className:'setting'},choose('Text size',[['15px','Small'],['16px','Medium'],['18px','Large']],state.settings.size,v=>set('size',v))),
    el('div',{className:'setting'},choose('Page width',[['720px','Narrow'],['1040px','Wide']],state.settings.width,v=>set('width',v))),
    el('div',{className:'setting'},ibtn('shuffle','Surprise me',()=>{state.settings.theme=THEMES[Math.floor(Math.random()*THEMES.length)].name;set('accent',ACCENTS[Math.floor(Math.random()*ACCENTS.length)])})));
}