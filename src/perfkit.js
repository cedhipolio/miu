/* v1.114 — decoration that never stops costs a repaint every frame, all the time (Ced: "most of the time,
   the tool lags"). A glow (the Assist button's holo, the picture editor's Auto) plays a couple of times when
   it appears and then rests; loading spinners and the marching ants are left alone — they stop by themselves
   when their work is done. Both tools run this (appended to the RFDS tool by tools/embed_rfds.py). */
(function(){
  const DECOR=/holo|glow|halo|shimmer|pulse|sheen/i;
  const calm=()=>{ try{ (document.getAnimations?document.getAnimations():[]).forEach(a=>{
      const n=String(a.animationName||"");
      if(!DECOR.test(n)||a.__calm)return;
      a.__calm=true;
      try{ const t=a.effect.getComputedTiming(); if(t.iterations===Infinity)a.effect.updateTiming({iterations:2}); }catch(e){}
    }); }catch(e){} };
  setTimeout(calm,1500); setInterval(calm,4000);
})();
