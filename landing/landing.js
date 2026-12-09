'use strict';
// Header gets a hairline once you scroll, and sections fade in as they arrive.
(function(){
  // Signed-in people stay on this page. Their buttons become "Open Vayro". app.html writes the flag.
  let signed=false;
  try{
    signed=localStorage.getItem('vayro-account')==='1';
    for(let i=0;!signed&&i<localStorage.length;i++)if(/^sb-.+-auth-token$/.test(localStorage.key(i)))signed=true;
  }catch(e){}
  if(signed){
    document.querySelectorAll('a[href^="app.html?auth"]').forEach(a=>{
      if(a.classList.contains('quiet')){a.remove();return}
      a.href='app.html';a.textContent='Open Vayro';
    });
    document.querySelectorAll('.hero .fine').forEach(p=>p.textContent='Welcome back.');
    document.querySelectorAll('.plan .btn.line.wide').forEach(a=>a.textContent='Open Vayro');
  }

  const top=document.getElementById('top');
  const onScroll=()=>top.classList.toggle('scrolled',scrollY>8);
  addEventListener('scroll',onScroll,{passive:true});onScroll();

  const items=document.querySelectorAll('.reveal');
  if(!('IntersectionObserver' in window)){items.forEach(e=>e.classList.add('in'));return}
  const io=new IntersectionObserver(entries=>{
    for(const e of entries)if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}
  },{rootMargin:'0px 0px -8% 0px',threshold:.08});
  items.forEach(e=>io.observe(e));
})();