'use strict';
const KEY='vayro-app-v1';
const LISTS=['classes','tasks','inbox','events','habits','routines','goals','entries'];
const defaults=()=>({nodes:[],classes:[],tasks:[],inbox:[],events:[],habits:[],routines:[],goals:[],entries:[],draft:null,weeks:{},
  settings:{theme:'Paper',accent:'',font:'',size:'16px',width:'720px',onboarded:false,step:0,straight:false,goals:[],intents:[],load:'Steady',checklistOff:false,stage:'College',userName:'',dayEnd:'18',wrapped:'',typeSound:true,show:{habits:true,reset:true,goals:false,areas:false,notes:false,classes:false},open:{notes:true,areas:false}}});

function valid(s){return !!s&&Array.isArray(s.nodes)&&!!s.settings&&LISTS.every(k=>s[k]===undefined||Array.isArray(s[k]))&&(s.entries||[]).every(e=>e&&typeof e.text==='string'&&Array.isArray(e.photos))&&(!s.draft||typeof s.draft.text==='string'&&Array.isArray(s.draft.photos))&&s.nodes.every(n=>n&&typeof n.id==='string'&&(n.type==='folder'||Array.isArray(n.blocks)))}
// Fills in anything an older save or backup doesn't have.
function normalize(s){
  const d=defaults(), out={...d,...s,settings:{...d.settings,...s.settings}};
  delete out.pet;
  const had=s.settings?.show, nodes=out.nodes||[];
  // Saves from before sections existed keep everything they were already using.
  const used=had||!s.settings?.onboarded?{}:{goals:!!out.goals?.length,notes:nodes.length>0,areas:nodes.some(n=>n.area),classes:!!out.classes?.length};
  out.settings.show={...d.settings.show,...used,...had};
  out.settings.open={...d.settings.open,...s.settings?.open};
  return out;
}

let state=defaults(), view={name:'today'}, storageOK=true;
try{const s=JSON.parse(localStorage.getItem(KEY));if(valid(s))state=normalize(s)}catch(e){console.warn('Could not read saved data',e)}

function persist(){
  if(sandbox)return;
  try{localStorage.setItem(KEY,JSON.stringify(state));storageOK=true}
  catch(e){if(storageOK){storageOK=false;alert('Vayro could not save in this browser. Export a backup now so you do not lose work.')}}
}
// Call after every change: saves here first, then queues the remote copy.
function save(){if(sandbox)return;persist();Sync.changed()}
function replaceState(s){state=normalize(s);if(view.id&&!get(view.id))view={name:'today'};persist()}

const get=id=>state.nodes.find(n=>n.id===id);
const kids=id=>state.nodes.filter(n=>n.parent===id);
const pages=()=>state.nodes.filter(n=>n.type==='page').sort((a,b)=>b.updated-a.updated);
const label=n=>n.title||'Untitled';
const block=(type='p',text='')=>({id:uid(),type,text});

function create(type,parent=null,title='',extra={}){
  const n={id:uid(),type,parent,title,updated:Date.now(),fav:false,...extra};
  if(type==='page')n.blocks=n.blocks||[block()];
  state.nodes.push(n);save();return n;
}