/* motion.js — v1.107/v1.108: the press. Whatever you can click gives a little under the pointer
   (`.mo-tap`, motion.css). v1.107 listed the kinds of control by name and missed the rest — Ced: "some
   clickable icons and parts of ui are not animated". It now asks the page itself: the nearest element
   under the pointer that the stylesheet marks as clickable (cursor: pointer), or any real control, is
   the one that answers — buttons, chips, swatches, page thumbnails, links, ribbon toggles, labels,
   checkboxes, the tab strip, whatever is built later. Delegated once on the document.
   Left alone: the sheet and the marks on it (a squeeze would fight a drag), sliders being dragged, text
   fields, inline text, and anything bigger than a control (a panel, a card), which would lurch. */
(function(){
  try{ if(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches)return; }catch(e){}
  const CTRL="button, a[href], select, summary, label, [role=button], [role=tab], [role=menuitem], [role=option], [role=switch], input[type=checkbox], input[type=radio]";
  const SKIP=".anno, .gframe, .miu-selhost, svg.draw, .textlayer, canvas, input[type=range], input[type=text], input[type=number], input[type=search], input[type=date], textarea, [contenteditable=true]";
  function target(el){
    for(let n=el, depth=0; n&&n!==document.body&&depth<6; n=n.parentElement, depth++){
      if(n.matches&&n.matches(SKIP))return null;
      let hit=n.matches&&n.matches(CTRL);
      if(!hit){ try{ hit=getComputedStyle(n).cursor==="pointer"; }catch(e){} }
      if(!hit)continue;
      const r=n.getBoundingClientRect(), cs=getComputedStyle(n);
      if(cs.display==="inline"||r.width<6||r.height<6)continue;   /* scale does not apply to an inline box */
      if(r.width>420||r.height>140)return null;                      /* a panel or a card: not a control */
      if(n.disabled)return null;
      return n;
    }
    return null;
  }
  document.addEventListener("pointerdown",e=>{
    if(e.button!==0)return;
    const t=e.target; if(!t||!t.closest)return;
    if(t.closest(".page")&&!t.closest("button, [role=button]"))return;   /* the sheet itself */
    const b=target(t); if(!b)return;
    b.classList.remove("mo-tap"); void b.offsetWidth; b.classList.add("mo-tap");
    clearTimeout(b._moT); b._moT=setTimeout(()=>b.classList.remove("mo-tap"),260);
  },true);
})();
