'use strict';
function syncPanel(redraw){
  const info=Sync.info, box=el('div');
  if(sandbox){box.append(el('p',{className:'muted',textContent:'Remote save is paused and locked in test mode.'}));return box}
  if(info.code){
    const code=el('input',{type:'password',value:info.code,readOnly:true});code.setAttribute('aria-label','Sync code');
    box.append(el('p',{className:'muted',textContent:'Server: '+info.url}),code,
      btn('Show',()=>code.type=code.type==='password'?'text':'password'),btn('Copy',()=>navigator.clipboard?.writeText(info.code)),
      el('p',{className:'muted',textContent:'Photos on daily pages stay in this browser and are not remote saved. Use a JSON backup to move them.'}),el('p',{className:'muted',textContent:'Keep this code private. Anyone who has it can read and change your notes. Use it with the same server address to load your notes on another device.'}),
      el('p',{className:'muted sync-status',textContent:'Remote save: '+info.message}),
      btn('Save now',()=>Sync.now(),{className:'primary'}),btn('Disconnect',()=>{Sync.disconnect();redraw()}));
  }else{
    let url=location.protocol.startsWith('http')?location.origin:'http://127.0.0.1:3000', code='';
    box.append(el('div',{className:'form'},field('Server address',url,v=>url=v),field('Sync code (leave empty to make a new one)','',v=>code=v,'password')),
      btn('Turn on remote save',()=>{
        if(!/^https?:\/\//.test(url.trim()))return alert('The server address must start with http:// or https://');
        if(code.trim()&&code.trim().length<32)return alert('A sync code is at least 32 characters.');
        Sync.connect(url,code.trim()||Sync.newCode());redraw();
      },{className:'primary'}),el('p',{className:'muted',textContent:'Needs the vayro server (see README.md).'}));
  }
  return box;
}
let themesOpen=false;
function settings(m){
  const s=state.settings;
  m.append(el('h1',{textContent:'Settings'}),el('h3',{textContent:'Customize'}),el('p',{className:'muted',textContent:'Show only what you use. Hiding a section keeps everything in it.'}),sectionPicker(render),
    el('details',{open:themesOpen,ontoggle(){themesOpen=this.open}},el('summary',{textContent:'Theme and look: '+s.theme}),themeGrid(render),lookControls(render)),
    el('h3',{textContent:'You'}),field('Your name',s.userName,v=>{s.userName=v;save()}),' ',
    choose('Offer day wrap-up from',[['16','4 PM'],['18','6 PM'],['20','8 PM'],['22','10 PM']],s.dayEnd,v=>{s.dayEnd=v;save()}),
    el('p',{},check('Open straight into my last page',s.straight,v=>{s.straight=v;save()})),
    el('h3',{textContent:'Remote save'}),syncPanel(render),
    el('h3',{textContent:'Backup'}),el('div',{className:'form'},btn('Export backup (JSON)',exportJSON,{className:'primary'}),btn('Export notes (Markdown)',exportMarkdown)),el('p',{},importButton()),
    btn('Run setup again',()=>onboard(1)),' ',btn('Admin',()=>go('admin')));
}
