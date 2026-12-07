'use strict';
// The daily page. Words can only be added: there is no delete, paste or editing.
const PAGE_LIMIT=20000;
const KEY_ROWS=[
  [..."1234567890-"].map(c=>[c]),
  [..."qwertyuiop"].map(c=>[c]),
  [..."asdfghjkl;'"].map(c=>[c]),
  [['shift'],...[..."zxcvbnm,.?"].map(c=>[c]),['return']],
  [['space']]];
const SHIFTED={'1':'!','2':'@','3':'#','4':'$','5':'%','6':'&','7':'*','8':'(','9':')','0':'"','-':'_',';':':',"'":'"',',':'<','.':'>','?':'/'};
// Characters typed on a real keyboard light up the matching typewriter key.
const BASE_OF={'!':'1','@':'2','#':'3','$':'4','%':'5','&':'7','*':'8','(':'9',')':'0','"':"'",'_':'-',':':';','/':'?','\n':'return',' ':'space','’':"'",'‘':"'",'“':"'",'”':"'"};
let shiftOn=false;
const draftPhotoBusy={on:false};

function pressKey(name){
  const key=document.querySelector(`.tkey[data-key="${CSS.escape(name)}"]`);if(!key)return;
  key.classList.add('down');clearTimeout(key.timer);key.timer=setTimeout(()=>key.classList.remove('down'),130);
  if(!['shift','space','return'].includes(name))strike(parseFloat(key.style.left)/100);
}
// Swings one typebar up to the paper. Keys further left use bars further left.
function strike(across){
  const bar=$('#typebar');if(!bar)return;
  const T=TYPEWRITER, angle=Math.PI*(.12+.76*Math.min(1,Math.max(0,(across-.15)/.7)));
  const x=T.basket.x-T.basket.rx*Math.cos(angle), y=T.basket.y+T.basket.ry*Math.sin(angle);
  for(const line of bar.querySelectorAll('line')){line.setAttribute('x1',x);line.setAttribute('y1',y)}
  bar.classList.add('hit');clearTimeout(bar.timer);bar.timer=setTimeout(()=>bar.classList.remove('hit'),90);
}
// The carriage creeps left as a line fills and slides back on a new one.
function moveCarriage(){
  const line=(state.draft?.text||'').split('\n').pop().length%42;
  $('.stage')?.style.setProperty('--carriage',(1.8-line/42*3.6).toFixed(2)+'%');
}
function sheetText(){
  const paper=$('#sheet-text');if(!paper)return;
  paper.textContent=state.draft?.text||'';
  const scroll=$('#sheet-scroll');scroll.scrollTop=scroll.scrollHeight;
  moveCarriage();
  const words=(state.draft?.text.match(/\S+/g)||[]).length;
  $('#wordcount').textContent=words+(words===1?' word':' words');
  $('#savepage').disabled=!state.draft?.text.trim()&&!state.draft?.photos.length;
}
const draft=()=>state.draft||(state.draft={text:'',photos:[],date:dayKey()});
function typeText(text){
  text=text.replace(/\r/g,'').replace(/\t/g,' ');if(!text)return;
  const d=draft(), room=PAGE_LIMIT-d.text.length;
  if(room<=0){TypeSound.play('stuck');return toast('This sheet is full. Save it and start a new one.')}
  text=text.slice(0,room);d.text+=text;save();
  for(const ch of text)pressKey(BASE_OF[ch]||ch.toLowerCase());
  if(text!==text.toLowerCase())pressKey('shift');
  TypeSound.play(text.endsWith('\n')?'return':text.endsWith(' ')?'space':'key');
  sheetText();
}
function noErasing(){TypeSound.play('stuck');const note=$('#typenote');if(note)note.textContent='No backspace on this typewriter. Keep going; mistakes can stay.'}

function paperInput(){
  const input=el('textarea',{id:'typeinput',autocomplete:'off',spellcheck:false,rows:1});
  input.setAttribute('aria-label','Type your thoughts. Text cannot be deleted.');
  // The box is always empty, so phone auto-capitalize would capitalize every letter.
  input.setAttribute('autocorrect','off');input.setAttribute('autocapitalize','off');
  // The box is emptied after every keystroke, so there is never anything to delete.
  let composing=false;
  const commit=()=>{const v=input.value;input.value='';$('#composing').textContent='';typeText(v)};
  input.oninput=e=>{if(composing||e.isComposing){$('#composing').textContent=input.value;return}commit()};
  input.oncompositionstart=()=>composing=true;
  input.oncompositionend=()=>{composing=false;commit()};
  input.onkeydown=e=>{
    if(e.key==='Backspace'||e.key==='Delete'){if(!composing&&!e.isComposing){e.preventDefault();noErasing()}}
    else if(e.key==='Shift')pressKey('shift');
    else if((e.ctrlKey||e.metaKey)&&['z','y','x','v'].includes(e.key.toLowerCase()))e.preventDefault();
  };
  input.onpaste=input.ondrop=input.oncut=e=>{e.preventDefault();toast('Only typing goes on this page.')};
  input.onfocus=()=>$('.desk')?.classList.add('typing');
  input.onblur=()=>$('.desk')?.classList.remove('typing');
  return input;
}
const percent=(value,of)=>(value/of*100).toFixed(3)+'%';
// Every letter on the machine is a real button laid over the art.
function keyboard(){
  const T=TYPEWRITER;
  return el('div',{className:'keys'},...KEY_ROWS.flatMap((row,r)=>row.map(([k],i)=>{
    const shown=k==='space'?'':k==='return'?'↵':k==='shift'?'⇧':shiftOn?(SHIFTED[k]||k.toUpperCase()):k.toUpperCase();
    const b=btn(shown,()=>{
      if(k==='shift'){shiftOn=!shiftOn;$('.keys').replaceWith(keyboard());return}
      typeText(k==='space'?' ':k==='return'?'\n':shiftOn?(SHIFTED[k]||k.toUpperCase()):k);
      if(shiftOn){shiftOn=false;$('.keys').replaceWith(keyboard())}
    },{className:'tkey'+(k.length>1?' tkey-'+k:'')+(k==='shift'&&shiftOn?' latched':'')});
    const space=k==='space';
    b.style.left=percent(space?T.width/2:T.width/2+(i-(row.length-1)/2)*T.pitch,T.width);
    b.style.top=percent(space?T.space.y:T.rows[r],T.height);
    b.style.width=percent(space?T.space.w:T.key,T.width);
    b.style.height=percent(space?T.space.h:T.key,T.height);
    b.dataset.key=k;b.tabIndex=-1;
    b.setAttribute('aria-label',k.length>1?k:shown);
    b.onpointerdown=e=>e.preventDefault(); // keep the cursor on the page
    return b;
  })));
}
// Layers from back to front: carriage, paper, roller, body, typebar, keys.
function machine(sheet){
  const T=TYPEWRITER, layer=(name,extra='')=>el('img',{src:`assets/typewriter/${name}.webp?v=${APP_VERSION}`,alt:'',draggable:false,className:'layer '+extra,onerror(){
    if(!$('#artmissing'))this.closest('.desk')?.prepend(el('p',{id:'artmissing',textContent:'The typewriter pictures didn\'t load. Make sure the whole vayro folder was copied, including assets/typewriter, then restart the server.'}));
  }});
  Object.assign(sheet.style,{left:percent(T.paper.x,T.width),top:percent(T.paper.y,T.height),width:percent(T.paper.w,T.width),height:percent(T.paper.h,T.height)});
  const bar=el('div',{id:'typebar'});bar.setAttribute('aria-hidden','true');
  const end=`x2="${T.strike.x}" y2="${T.strike.y}" stroke-linecap="round"`;
  bar.innerHTML=`<svg viewBox="0 0 ${T.width} ${T.height}"><line ${end} stroke="#050505" stroke-width="9"/><line ${end} stroke="#d9d3c3" stroke-width="4"/><rect x="${T.strike.x-7}" y="${T.strike.y-9}" width="14" height="18" rx="2" fill="#cfc8b6" stroke="#111"/></svg>`;
  return el('div',{className:'stage'},layer('carriage','moves'),sheet,layer('platen','moves front'),layer('body'),bar,keyboard());
}
function draftPhotos(){
  const box=el('div',{className:'snaps',id:'draftphotos'},...(state.draft?.photos||[]).map(id=>snapshot(id,async()=>{
    state.draft.photos=state.draft.photos.filter(x=>x!==id);save();await Photos.remove([id]).catch(()=>{});refreshPhotos();
  })));
  return box;
}
function refreshPhotos(){$('#draftphotos')?.replaceWith(draftPhotos());sheetText()}
async function addPhotos(files){
  if(draftPhotoBusy.on)return;draftPhotoBusy.on=true;
  const target=draft();
  try{
    for(const file of files){
      if(target.photos.length>=6){toast('A page holds up to 6 photos.');break}
      let url;try{url=await Photos.shrink(file)}catch(e){toast('That file couldn\'t be read as a picture.');continue}
      const id=uid();
      try{await Photos.put(id,url)}catch(e){toast('The photo couldn\'t be saved. Browser storage may be full or blocked.');break}
      if(state.draft!==target){await Photos.remove([id]);break} // the sheet changed while loading
      target.photos.push(id);save();
    }
  }finally{draftPhotoBusy.on=false;refreshPhotos()}
}
function savePage(){
  const d=state.draft;
  if(draftPhotoBusy.on)return toast('Still adding your photo. Try again in a moment.');
  if(!d||!d.text.trim()&&!d.photos.length)return;
  state.entries.unshift({id:uid(),date:d.date,created:Date.now(),text:d.text,photos:d.photos});
  state.draft=null;save();render();
  $('#saved').hidden=false;
}
async function discardPage(){
  const d=state.draft;if(!d||draftPhotoBusy.on||!confirm('Tear out this sheet? Its words and photos will be gone for good.'))return;
  state.draft=null;save();render();await Photos.remove(d.photos).catch(()=>{});
}
function typewriter(m){
  shiftOn=false;
  const sound=btn('',()=>{state.settings.typeSound=!TypeSound.on;save();paint();TypeSound.play();$('#typeinput').focus()},{id:'soundtoggle',className:'with-icon'});
  // The first paint builds the button; later ones blur the icon over to the new state.
  const paint=()=>{
    const name=TypeSound.on?'soundOn':'soundOff', text=TypeSound.on?'Sound on':'Sound off';
    if(sound.firstChild){swapIcon(sound,name);sound.lastChild.textContent=text}
    else sound.replaceChildren(icon(name),el('span',{textContent:text}));
    sound.setAttribute('aria-pressed',TypeSound.on);
  };
  paint();
  const date=state.draft?.date||dayKey();
  const input=paperInput();
  const sheet=el('div',{id:'sheet',className:'paper moves'},el('div',{id:'sheet-scroll'},el('div',{className:'sheet-date',textContent:fromKey(date).toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric',year:'numeric'})}),
    el('div',{className:'sheet-body'},el('span',{id:'sheet-text'}),el('span',{id:'composing'}),el('span',{className:'cursor'}))));
  sheet.onclick=()=>input.focus();
  const pick=el('input',{type:'file',accept:'image/*',multiple:true,hidden:true});
  pick.onchange=()=>{addPhotos([...pick.files]);pick.value=''};
  const saved=el('div',{id:'saved',className:'savednote',hidden:true},el('span',{textContent:'Page saved. '}),btn('View gallery →',()=>go('journal')));
  m.append(el('div',{className:'form twhead'},el('h1',{textContent:'Daily page'}),sound,ibtn('image','View gallery',()=>go('journal'))),
    el('p',{className:'lead',textContent:'How was today? No backspace, no editing. Just you and your thoughts.'}),saved,
    el('div',{className:'desk'},machine(sheet),input),
    el('div',{className:'form twfoot'},el('span',{id:'wordcount',className:'muted'}),el('span',{id:'typenote',className:'muted',textContent:'Click the paper and start typing.'})),
    draftPhotos(),pick,
    el('div',{className:'form'},btn('Save page',savePage,{id:'savepage',className:'primary'}),ibtn('image','Add photos of today',()=>pick.click()),btn('Tear out sheet',discardPage,{className:'muted'})));
  sheetText();input.focus({preventScroll:true});
}
