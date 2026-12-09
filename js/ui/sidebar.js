'use strict';
function newFolder(parent=null){const t=ask('Folder name');if(t){create('folder',parent,t);render()}}
function newPage(parent=null){setShow('notes',true);openPage(create('page',parent).id);$('#title').focus()}
function openPage(id){view={name:'page',id};state.settings.last=id;persist();render()}
function go(name){view={name};render()}

function remove(n){
  const ids=new Set([n.id]);
  for(let grew=true;grew;){grew=false;for(const c of state.nodes)if(ids.has(c.parent)&&!ids.has(c.id)){ids.add(c.id);grew=true}}
  if(!confirm(`Delete "${n.title||'Untitled'}"${ids.size>1?` and the ${ids.size-1} item(s) inside it`:''}? This cannot be undone.`))return;
  state.nodes=state.nodes.filter(x=>!ids.has(x.id));
  if(ids.has(view.id))view={name:'today'};
  save();render();
}
// Moves a node into a parent, or just before another node.
function move(id,parent,beforeId){
  const n=get(id);if(!n||id===beforeId)return;
  for(let p=parent;p;p=get(p)?.parent)if(p===id)return; // no moving into itself
  n.parent=parent;if(parent&&get(parent))get(parent).closed=false;
  state.nodes.splice(state.nodes.indexOf(n),1);
  const at=beforeId?state.nodes.findIndex(x=>x.id===beforeId):-1;
  state.nodes.splice(at<0?state.nodes.length:at,0,n);
  save();render();
}

// Open/closed is remembered in this browser.
const toggleOpen=n=>{n.closed=!n.closed;persist();render()};
function chevron(open,onclick,name){
  const b=btn('',onclick,{className:'chev'+(open?' open':'')});
  b.setAttribute('aria-expanded',open);b.setAttribute('aria-label',(open?'Collapse ':'Expand ')+name);return b;
}
function treeRow(n,depth){
  const isFolder=n.type==='folder', foldable=isFolder||kids(n.id).length>0;
  const name=ibtn(nodeIcon(n),label(n),()=>isFolder?toggleOpen(n):openPage(n.id),{className:'name'});
  const row=el('div',{className:'row'+(view.id===n.id?' on':''),draggable:true},
    foldable?chevron(!n.closed,()=>toggleOpen(n),n.title||'Untitled'):el('span',{className:'chev spacer'}),name,
    iconBtn('plus','Add page inside',()=>{n.closed=false;newPage(n.id)},{className:'act'}),
    ...(isFolder?[iconBtn('edit','Rename folder',()=>{const t=ask('Rename folder',n.title);if(t){n.title=t;save();render()}},{className:'act'})]:[iconBtn('star',n.fav?'Remove favorite':'Favorite',()=>{n.fav=!n.fav;save();render()},{className:'act'+(n.fav?' filled':'')})]),
    iconBtn('close','Delete',()=>remove(n),{className:'act'}));
  row.style.paddingLeft=depth*14+'px';
  // Drop on the top edge to reorder, anywhere else to move inside.
  const top=e=>e.clientY-row.getBoundingClientRect().top<row.offsetHeight*.3;
  row.ondragstart=e=>e.dataTransfer.setData('vayro',n.id);
  row.ondragover=e=>{e.preventDefault();row.classList.toggle('before',top(e))};
  row.ondragleave=()=>row.classList.remove('before');
  row.ondrop=e=>{e.preventDefault();const id=e.dataTransfer.getData('vayro');top(e)?move(id,n.parent,n.id):move(id,n.id)};
  return row;
}
// A sidebar group with its own expand button.
function group(key,text,onName,active){
  const open=!!state.settings.open[key];
  const flip=()=>{state.settings.open[key]=!open;persist();render()};
  return el('div',{className:'row group'},btn(text,onName||flip,{className:'name navlink'+(active?' on':'')}),chevron(open,flip,text));
}

function renderSide(){
  const nav=(text,name,glyph,also=[])=>ibtn(glyph,text,()=>go(name),{className:'navlink'+([name,...also].includes(view.name)?' on':'')});
  const s=$('#side'), waiting=unsorted().length;
  // The sidebar scrolls inside a rounded shell; keep the scroll position across redraws.
  const scrolled=s.querySelector('.side-scroll')?.scrollTop||0;
  s.replaceChildren(el('div',{className:'brand',textContent:'Vayro'}),
    ibtn('plus','Capture a thought',quickCapture,{className:'primary capture-main',title:'Quick capture (press C)'}),
    nav('Today','today','sun'),nav('Daily page','typewriter','typewriter',['journal']),nav('Week','week','calendar',['day','calendar']),nav(waiting?`Inbox (${waiting})`:'Inbox','inbox','inbox'),
    ...(shows('habits')?[nav('Habits','habits','repeat')]:[]),
    ...(shows('goals')?[nav('Goals','goals','target')]:[]),
    ...(shows('reset')?[nav('Weekly reset','reset','moon')]:[]),
    nav('Community','community','people'));
  if(shows('areas')){
    s.append(group('areas','Life areas',()=>go('areas'),view.name==='areas'&&!view.area));
    if(state.settings.open.areas)s.append(el('div',{className:'sub'},...AREAS.map(([id,glyph,name])=>ibtn(glyph,name,()=>{view={name:'areas',area:id};render()},{className:'navlink'+(view.name==='areas'&&view.area===id?' on':'')}))));
  }
  if(shows('notes')){
    const head=group('notes','Notes');
    head.ondragover=e=>e.preventDefault();
    head.ondrop=e=>{e.preventDefault();move(e.dataTransfer.getData('vayro'),null)};
    s.append(head);
    if(state.settings.open.notes){
      const favs=state.nodes.filter(n=>n.fav&&n.type==='page');
      if(favs.length)s.append(el('div',{className:'label',textContent:'Favorites'}),...favs.map(n=>ibtn(nodeIcon(n),label(n),()=>openPage(n.id),{className:'navlink'})),el('div',{className:'label',textContent:'All notes'}));
      const seen=new Set();
      (function walk(parent,depth){for(const n of kids(parent)){if(seen.has(n.id))continue;seen.add(n.id);s.append(treeRow(n,depth));if(!n.closed)walk(n.id,depth+1)}})(null,0);
      s.append(el('div',{className:'addrow'},ibtn('plus','Page',()=>newPage()),ibtn('plus','Folder',()=>newFolder())));
    }
  }
  s.append(el('div',{className:'foot'},ibtn('search','Search',palette,{title:'Ctrl or Command + K'}),ibtn('settings','Settings',()=>go('settings'),{className:view.name==='settings'||view.name==='admin'?'on':''})));
  s.append(el('div',{className:'version',textContent:'Vayro '+APP_VERSION}));
  if(Account.configured()&&!Account.signedIn&&!sandbox)s.append(btn('Sign in or create account',accountDialog,{className:'muted signin'}));
  // Signed in: one tap to the account panel, where Sign out and Delete my account live.
  if(Account.signedIn&&!sandbox)s.append(ibtn('people',Account.user?.email||'Account',accountDialog,{className:'navlink',title:'Account, sign out and delete'}));
  if(Sync.info.mode)s.append(el('div',{className:'muted sync-status',textContent:'Remote save: '+Sync.info.message}));
  const inner=el('div',{className:'side-scroll'},...s.childNodes);
  s.replaceChildren(inner);inner.scrollTop=scrolled;
}