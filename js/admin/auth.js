'use strict';
// Local admin lock. It only hides the admin screen in this browser. It is NOT real security:
// anyone with access to this browser can read or clear its storage. Replace it with real accounts later.
const Admin=(()=>{
  const KEY_ADMIN='vayro-admin-v1', SESSION='vayro-admin-session';
  let signedIn=false;
  try{signedIn=sessionStorage.getItem(SESSION)==='1'}catch(e){}
  const record=()=>{try{return JSON.parse(localStorage.getItem(KEY_ADMIN))}catch(e){return null}};
  const hex=bytes=>[...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
  // The password itself is never stored, only a salted, slow hash of it.
  async function hash(password,salt){
    if(!crypto.subtle)throw new Error('Open vayro from the file, localhost or an https address to use admin.');
    const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
    return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:150000},key,256));
  }
  const mark=on=>{signedIn=on;try{on?sessionStorage.setItem(SESSION,'1'):sessionStorage.removeItem(SESSION)}catch(e){}};
  return {
    exists:()=>!!record(),
    get signedIn(){return signedIn&&!!record()},
    async create(name,password){
      const salt=hex(crypto.getRandomValues(new Uint8Array(16)));
      localStorage.setItem(KEY_ADMIN,JSON.stringify({name,salt,hash:await hash(password,salt)}));mark(true);
    },
    async login(name,password){
      const r=record();if(!r||!same(r.name,name)||await hash(password,r.salt)!==r.hash)return false;
      mark(true);return true;
    },
    logout:()=>mark(false),
    // Removes only the admin login. Planner data is not touched.
    forget(){localStorage.removeItem(KEY_ADMIN);mark(false)}
  };
})();
