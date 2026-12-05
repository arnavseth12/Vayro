'use strict';
// In-app reminders for timed tasks. They only appear while vayro is open.
const reminded=new Set();
let shownDay=dayKey(), lastMinute='';
function checkReminders(){
  const now=new Date(), key=dayKey(), minute=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');
  const typing=document.activeElement?.closest?.('input,textarea,select,[contenteditable="true"]');
  // Left open overnight: move on to the new day.
  if(key!==shownDay&&!typing&&!$('.overlay')){shownDay=key;wrapOpen=false;dayShown='';render()}
  if($('.overlay')||minute===lastMinute)return;
  lastMinute=minute;
  const due=itemsOn(key).filter(i=>!i.done&&i.time===minute&&!reminded.has(i.id+key+minute));
  if(!due.length)return;
  due.forEach(i=>reminded.add(i.id+key+minute));
  toast('Reminder: '+due.map(i=>i.title).join(', '));
}
