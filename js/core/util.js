'use strict';
const APP_VERSION='2.0';
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const $=s=>document.querySelector(s);
function el(tag,props={},...children){const e=Object.assign(document.createElement(tag),props);e.append(...children);return e}
const btn=(text,onclick,props={})=>el('button',{type:'button',textContent:text,onclick,...props});
const same=(a,b)=>a.toLowerCase()===b.toLowerCase();
const DAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
// Local calendar date as YYYY-MM-DD (toISOString would use UTC).
const dayKey=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const fromKey=k=>new Date(k+'T00:00:00');
const addDays=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
const niceDate=k=>fromKey(k).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});
function check(text,checked,onchange){const c=el('input',{type:'checkbox',checked});c.onchange=()=>onchange(c.checked);return el('label',{},c,' '+text)}
function choose(labelText,options,value,onchange){const s=el('select',{},...options.map(([v,t])=>el('option',{value:v,textContent:t})));s.value=value;s.onchange=()=>onchange(s.value);return el('label',{},labelText+' ',s)}
function field(placeholder,value,oninput,type='text'){const i=el('input',{placeholder,type,value:value||''});i.setAttribute('aria-label',placeholder);i.oninput=()=>oninput(i.value);return i}
