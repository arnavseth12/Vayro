'use strict';
function toBlocks(body){
  const rules=[['## ','h2'],['# ','h1'],['- ','bullet'],['[] ','todo'],['> ','quote'],['! ','callout']];
  return body.split('\n').map(line=>{
    if(line==='---')return block('divider');
    const num=line.match(/^\d+\. (.*)$/);if(num)return block('numlist',num[1]);
    const r=rules.find(r=>line.startsWith(r[0]));
    return r?block(r[1],line.slice(r[0].length)):block('p',line);
  });
}
// Copies a template into a new folder (or a single page) and returns the first page.
function installTemplate(t){
  const folder=t.pages.length>1?create('folder',null,t.title,{icon:t.icon}).id:null;
  const made=t.pages.map(([title,body])=>create('page',folder,title,{icon:t.icon,template:t.id,blocks:toBlocks(body)}));
  state.settings.show.notes=true;state.settings.open.notes=true;
  save();return made[0];
}
// "Added" is worked out from your notes, so deleting a template lets you add it again.
const installed=t=>state.nodes.find(n=>n.template===t.id);
let communityCat='All';
function community(m){
  const cats=['All',...new Set(TEMPLATES.map(t=>t.cat))];
  m.append(el('h1',{textContent:'Community'}),el('p',{className:'lead',textContent:'Pick only the templates you want. Then change them however you like.'}),
    el('p',{className:'muted',textContent:'These starters are made for vayro. Sharing your own will need accounts, which aren\'t here yet.'}),
    el('div',{className:'chips'},...cats.map(c=>{const b=btn(c,()=>{communityCat=c;render()});b.setAttribute('aria-pressed',c===communityCat);return b})),
    el('div',{className:'cards'},...TEMPLATES.filter(t=>communityCat==='All'||t.cat===communityCat).map(t=>{
      const have=installed(t);
      return el('article',{className:'tcard'},el('div',{className:'ticon'},icon(t.icon)),el('h3',{textContent:t.title}),el('p',{className:'muted',textContent:t.desc}),
        el('details',{},el('summary',{textContent:'Preview'}),...t.pages.map(([title,body])=>el('div',{},el('strong',{textContent:title}),el('pre',{textContent:body.replace(/^## /gm,'').replace(/^! /gm,'')})))),
        have?ibtn('check','Added · Open',()=>openPage(have.id),{className:'added'}):btn('Add',()=>{installTemplate(t);render();toast(t.title+' added to your notes')},{className:'primary'}));
    })));
}
