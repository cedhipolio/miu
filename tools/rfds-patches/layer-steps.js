/* ===== Mark It Up v95/v99 — layering in RFDS, as in Mark It Up (appended to the RFDS app by tools/embed_rfds.py) =====
   Ced: "use these for one layer up and down … the same icon with two arrows for send to back or front …
   apply this to all mini toolbars, in all redline types" (v95), and "the layer tool in rfds tool is still
   not working" (v99). The RFDS build stacked a mark by `z-index: a.z`, set only when a.z was truthy, and
   its own Send to back used `min − 1` — a NEGATIVE z-index, which put the mark behind the page itself:
   gone from view, and no longer clickable (Ced: "sometimes, other redlines are not being selected when
   clicked"). Every layer command now renumbers the page's band 1…n after it moves, so a mark is always
   above the page and the order is exactly what the buttons said; the mark bar gets the one-step pair
   (added to the page by HTML_PATCHES) and a selected mark gets Mark It Up's up/down discs on its left. */
;(function(){
  const band=a=>S.annos.filter(x=>x.page===a.page&&!!x.under===!!a.under);
  const order=list=>list.map((x,i)=>({x,i})).sort((p,q)=>((p.x.z||0)-(q.x.z||0))||(p.i-q.i)).map(o=>o.x);
  const renumber=a=>{ order(band(a)).forEach((x,i)=>{ x.z=i+1; }); };
  function layerStep(a,how){
    if(!a)return;
    renumber(a);
    const L=order(band(a)), i=L.indexOf(a);
    if(how==="up"&&i<L.length-1){ L.splice(i,1); L.splice(i+1,0,a); }
    else if(how==="down"&&i>0){ L.splice(i,1); L.splice(i-1,0,a); }
    else if(how==="front"){ L.splice(i,1); L.push(a); }
    else if(how==="back"){ L.splice(i,1); L.unshift(a); }
    L.forEach((x,k)=>{ x.z=k+1; });
  }
  window._miuLayerStep=layerStep;
  const act=(how,id)=>{ const a=S.annos.find(x=>x.id===(id!=null?id:S.sel)); if(!a)return;
    pushHistory();
    if(how==="under"){ a.under=!a.under; renumber(a); } else layerStep(a,how);
    layoutAnnos(); selectAnno(a.id); try{ updateRail(); }catch(e){}
    try{ setStatus(how==="up"?"Up one layer.":how==="down"?"Down one layer.":how==="front"?"Brought to the front.":how==="back"?"Sent to the back.":"Moved "+(a.under?"below":"above")+" the strike lines."); }catch(e){}
  };
  const bar=document.getElementById("annobar");
  if(bar)bar.querySelectorAll("[data-lay]").forEach(b=>b.onclick=()=>act(b.dataset.lay));
  /* the discs on a selected mark's left edge (hidden by CSS unless the mark is selected) */
  const discs=()=>{ document.querySelectorAll(".annolayer .anno:not(.miu-selmirror), .annolayer-under .anno:not(.miu-selmirror)").forEach(d=>{
    if(d.querySelector(":scope > .lup")||d.dataset.mirrored)return;
    const id=+d.dataset.id;
    [["lup","Up one layer","⤒","up"],["ldn","Down one layer","⤓","down"]].forEach(([c,t,g,how])=>{
      const b=document.createElement("button"); b.type="button"; b.className=c; b.title=t; b.textContent=g;
      b.addEventListener("pointerdown",e=>e.stopPropagation()); b.addEventListener("mousedown",e=>e.stopPropagation());
      b.onclick=e=>{ e.preventDefault(); e.stopPropagation(); act(how,id); };
      d.appendChild(b); }); }); };
  const lay0=layoutAnnos;
  /* v100 — Ced: "the layer is not working in realtime on rfds tool". The RFDS stylesheet lifts the selected
     mark to `z-index:2000 !important`, so a layer change on the mark you are working on showed only once it
     was let go. The mark's own place in the stack is written as an important inline z-index, which wins. */
  const stack=()=>{ document.querySelectorAll(".annolayer .anno:not(.miu-selmirror), .annolayer-under .anno:not(.miu-selmirror)").forEach(d=>{
    const a=S.annos.find(x=>x.id===+d.dataset.id); if(a&&a.z!=null)d.style.setProperty("z-index",String(a.z),"important"); }); };
  /* v1.104 — Ced: "in rfds, when a photo is added, make sure the redlines added are on top of photos". A
     mark that has no place in the stack yet takes one as it first appears: a picture goes UNDER every
     redline already on its page, and anything else goes on top — so redlines are never buried under a
     photo dropped onto the sheet after them, nor under one dropped before them. The layer buttons can
     still move either way afterwards. */
  /* v1.105 — Ced, again: "make sure the redlines added are on top of photos and not below. and make it
     realtime". The redlines a photo was covering were the STROKES — strike lines, cross-outs, arrows —
     which the RFDS build draws in their own layer between the two mark bands, and a picture sat in the
     upper band, over every one of them (on screen and in the export, which stacks the same way). A new
     picture now goes into the LOWER band from the moment it is placed: under the strokes and under every
     text redline, so whatever is drawn on the sheet stays readable over it. The ⇅ button still lifts it. */
  const seat=()=>{ S.annos.forEach(a=>{ if(a.kind==="img"&&a.z==null&&a._miuSeated==null){ a.under=true; a._miuSeated=1; } });
    const groups=new Map();
    S.annos.forEach(a=>{ const k=a.page+"|"+(!!a.under); if(!groups.has(k))groups.set(k,[]); groups.get(k).push(a); });
    groups.forEach(list=>{ if(!list.some(a=>a.z==null))return;
      const placed=order(list.filter(a=>a.z!=null));
      const newPics=list.filter(a=>a.z==null&&a.kind==="img"), newMarks=list.filter(a=>a.z==null&&a.kind!=="img");
      newPics.concat(placed,newMarks).forEach((a,i)=>{ a.z=i+1; }); }); };
  layoutAnnos=function(){ try{ seat(); }catch(e){} const r=lay0.apply(this,arguments); try{ discs(); stack(); }catch(e){} return r; };
  try{ discs(); }catch(e){}
})();

/* v1.01 — Ced: "the dragger and the tools should always show and not be hidden by a redline above". A
   selected mark keeps its own place in the stack (v100), so its handles — delete, rotate, move, resize,
   layer discs — lived inside it and went under any redline stacked over it. As in Mark It Up (its
   `.annoui` frame), the handles of the selected mark are lifted into a frame of their own that sits over
   every redline on the page and follows the mark as it moves, resizes, rotates or is edited. The handles
   keep their own listeners, so they work exactly as before. */
;(function(){
  const FURN=":scope > .x, :scope > .rz, :scope > .rot, :scope > .mov, :scope > .lup, :scope > .ldn";
  let mir=null, host=null;
  const restore=()=>{
    if(mir){ if(host&&host.isConnected){ [...mir.children].forEach(n=>host.appendChild(n)); delete host.dataset.mirrored; } mir.remove(); }
    mir=null; host=null; };
  const sync=()=>{
    const id=S.sel;
    const d=(id!=null)?[...document.querySelectorAll('.annolayer .anno[data-id="'+id+'"], .annolayer-under .anno[data-id="'+id+'"]')].find(n=>!n.classList.contains("miu-selmirror")):null;
    if(!d||!d.classList.contains("sel")){ if(mir)restore(); return; }
    if(!mir||host!==d||!mir.isConnected){
      restore();
      /* a layer of its own, over both mark bands and the strokes — the page's last child */
      const pg=d.closest(".page"), band=d.parentElement; if(!pg||!band)return;
      let top=pg.querySelector(":scope > .miu-selhost");
      if(!top){ top=document.createElement("div"); top.className="miu-selhost"; pg.appendChild(top); }
      else if(top!==pg.lastElementChild)pg.appendChild(top);
      const bs=getComputedStyle(band); top.style.left=band.offsetLeft+"px"; top.style.top=band.offsetTop+"px";
      top.style.width=band.offsetWidth+"px"; top.style.height=band.offsetHeight+"px"; void bs;
      host=d; mir=document.createElement("div"); mir.className="anno sel miu-selmirror";
      d.querySelectorAll(FURN).forEach(n=>mir.appendChild(n)); d.dataset.mirrored="1";
      top.appendChild(mir);
    }
    const st=mir.style;
    if(st.left!==d.style.left)st.left=d.style.left;
    if(st.top!==d.style.top)st.top=d.style.top;
    const w=d.offsetWidth+"px", h=d.offsetHeight+"px";
    if(st.width!==w)st.setProperty("width",w,"important");
    if(st.height!==h)st.setProperty("height",h,"important");
    if(st.transform!==d.style.transform)st.transform=d.style.transform;
    if(st.transformOrigin!==d.style.transformOrigin)st.transformOrigin=d.style.transformOrigin;
    /* the RFDS build clears `.sel` off every `.anno` as the selection changes; the frame keeps its own */
    if(!mir.classList.contains("sel"))mir.classList.add("sel");
    mir.classList.toggle("editing",d.classList.contains("editing"));
  };
  (function loop(){ try{ sync(); }catch(e){} requestAnimationFrame(loop); })();
})();
