
/* ---- nothing moves when you switch (v80), now across every open tab ---------------------------------
   Two Mark It Up tabs are the same app with the same preferences, so their ribbons agree already; the
   work is between the two KINDS. One Mark It Up tab and one RFDS tab stand as references, every tab is
   lined up against the reference of the other kind (same plan every time, so they all agree), and the
   strips that depend on the document (the detection banner) take the tallest across ALL tabs. */
function parity(dR,dM){
  try{
    const lm=dM.getElementById("logBtn"), lr=dR.getElementById("logBtn");
    if(lm&&lr){ const cs=dM.defaultView.getComputedStyle(lm);
      ["height","boxSizing","paddingTop","paddingRight","paddingBottom","paddingLeft","fontSize","fontWeight","lineHeight",
       "letterSpacing","borderRadius","gap"].forEach(p=>{ lr.style[p]=cs[p]; }); }
  }catch(e){}
  try{
    const hm=dM.querySelector("h1.logo"), hr=dR.querySelector("h1.logo"); if(!hm||!hr)return;
    hr.style.removeProperty("height"); hr.style.removeProperty("transform");
    const H=hm.getBoundingClientRect().height, R=hr.getBoundingClientRect().height;
    if(H>0&&R>0&&Math.abs(H-R)>0.5){ hr.style.height=H+"px"; hr.style.transformOrigin="50% 0"; hr.style.transform="scale("+(H/R).toFixed(4)+")"; }
  }catch(e){}
}
function alignPair(dM,dR){
  modeClearAlign(dM); modeClearAlign(dR);
  const right=dM.body.classList.contains("ribbonright");
  if(right!==dR.body.classList.contains("ribbonright"))return;
  /* v82 — NO EMPTY SEATS INSIDE A GROUP. Ced: "fix the tools in rfds tool, if the tools are less than the
     miu, just retain the size but make sure they are still grouped evenly." v80 gave every Mark It Up
     tool a seat in the RFDS group (and the reverse), which kept the shared tools on the same spot but
     left the RFDS groups full of holes — Redline tools read select, hand, pen, gap, gap, gap. Now a
     group keeps its SLOT (the same width and height as Mark It Up's, so the groups and the separators
     still line up), and inside it each tool packs into its own even grid with no gaps, starting at the
     same edge as Mark It Up's first tool. The tools both have first (Select, Hand, Redline; New, Home,
     Save; Undo, Redo; Snap; Find …) stay on the same spot; the rest close up. */
  const qa=dM.getElementById("miniBar"), qb=dR.getElementById("miniBar");
  if(qa&&qb)modeSeats(qa,qb,true);
  const slots=modeMerge(modeNatural(dM,right),modeNatural(dR,right));
  const last={m:null,r:null};
  const put=(doc,key,item,S,X)=>{
    let el=item&&item.el;
    if(!el){
      el=doc.createElement("div"); el.className="grp mode-spacer"; el.setAttribute("aria-hidden","true"); el.dataset.lbl="";
      const tb=doc.getElementById("toolbar");
      if(last[key])last[key].after(el); else tb.insertBefore(el,modeGroups(doc)[0]||null);
    }
    el.dataset.mslot="1"; el.style.boxSizing="border-box";
    /* the other way too: a group a pixel taller on one side would make its whole row taller */
    if(right)el.style.minHeight=S+"px"; else { el.style.flex="1 1 "+S+"px"; el.style.minWidth=S+"px"; if(X)el.style.minHeight=X+"px"; }
    last[key]=el;
  };
  slots.forEach(s=>{
    const S=Math.ceil(Math.max(s.a?s.a.size:0,s.b?s.b.size:0));
    /* v82 — the cross size is only evened out for the pixel or two the two stylesheets round apart. A
       bigger gap means one of the tabs was caught mid-relayout (a resize lands in every tab at once and
       each re-lays its ribbon on its own timer); copying that height made a one-row ribbon stand three
       rows tall (Ced's screenshot after resizing). */
    const ca=s.a?s.a.cross:0, cb=s.b?s.b.cross:0;
    const X=(s.a&&s.b&&Math.abs(ca-cb)<=6)?Math.ceil(Math.max(ca,cb)):0;
    put(dM,"m",s.a,S,X); put(dR,"r",s.b,S,X);
  });
  /* each shared group's rows start where Mark It Up's do: the RFDS row keeps its own natural, even grid
     and is only moved sideways to Mark It Up's first-tool edge (measured after the slots are set) */
  slots.forEach(s=>{
    if(!s.same)return;
    const k=Math.min(s.a.rows.length,s.b.rows.length);
    for(let q=0;q<k;q++){
      const ra=s.a.rows[q], rb=s.b.rows[q];
      /* v82 — a row far shorter than Mark It Up's (Redline tools: 8 tools against 16) is centred in its
         space instead — Ced: "make the rfds redline tools centered in the space to not make it look
         awkward". Rows of a similar size stay on Mark It Up's first-tool edge. */
      if(rb.getBoundingClientRect().width<=ra.getBoundingClientRect().width*0.67){
        rb.dataset.mslot="row"; rb.style.alignSelf="center"; continue; }
      /* otherwise both rows take the wider of the two natural widths: the same box in the same place, so
         they wrap alike, and each packs its own tools from the same left edge with no gaps between */
      const W=Math.ceil(Math.max(s.a.rw[q],s.b.rw[q]));
      [ra,rb].forEach(r=>{ r.dataset.mslot="1"; r.style.minWidth=W+"px"; r.style.boxSizing="border-box"; });
    }
  });
  dR.querySelectorAll("#toolbar input[id]").forEach(b=>{ const a=dM.getElementById(b.id); if(!a)return;
    const ha=a.getBoundingClientRect().height, hb=b.getBoundingClientRect().height;
    if(ha>0&&hb>0&&Math.abs(ha-hb)>0.4){ b.dataset.mslot="h"; b.style.height=ha+"px"; } });
}
function alignAll(){
  /* v84 — and lining up never moves anyone's page: every tab's scroll is put back exactly as it was. The
     re-lay clears and re-measures, and for that instant a shorter header can clamp a scroll position. */
  const keep=live().map(t=>{ const d=tdoc(t), se=d&&(d.scrollingElement||d.documentElement);
    return se?[se,se.scrollLeft,se.scrollTop]:null; }).filter(Boolean);
  try{ alignAllInner(); }finally{ keep.forEach(([se,x,y])=>{ if(se.scrollLeft!==x||se.scrollTop!==y){ se.scrollLeft=x; se.scrollTop=y; } }); }
}
function alignAllInner(){
  try{
    const L=live(), M=L.filter(t=>t.tool==="miu"), R=L.filter(t=>t.tool==="rfds");
    const act=byId(WS.active);
    L.forEach(t=>modeClearAlign(tdoc(t)));
    if(M.length&&R.length){
      const rm=(act&&act.tool==="miu"&&act.ready)?act:M.slice().sort((a,b)=>b.used-a.used)[0];
      const rr=(act&&act.tool==="rfds"&&act.ready)?act:R.slice().sort((a,b)=>b.used-a.used)[0];
      const dm=tdoc(rm), dr=tdoc(rr);
      R.forEach(t=>parity(tdoc(t),dm));
      M.forEach(t=>{ if(t!==rm)alignPair(tdoc(t),dr); });
      R.forEach(t=>{ if(t!==rr)alignPair(dm,tdoc(t)); });
      alignPair(dm,dr);                                     /* the references last, against each other */
      /* the RFDS sheet takes Mark It Up's page-column margins (MiU centres it on the window, 6lb/6md) */
      const pm=dm.getElementById("pages"), cs=pm&&dm.defaultView.getComputedStyle(pm);
      if(cs)R.forEach(t=>{ const pr=tdoc(t).getElementById("pages"); if(pr){ pr.dataset.mslot="pages";
        pr.style.marginLeft=cs.marginLeft; pr.style.marginRight=cs.marginRight; } });
    }
    /* the strips above the ribbon say different things per document: every tab takes the tallest */
    ["header.app","#detectBanner","#saveStrip"].forEach(sel=>{
      const els=L.map(t=>tdoc(t).querySelector(sel)).filter(e=>e&&e.ownerDocument.defaultView.getComputedStyle(e).display!=="none");
      if(els.length<2)return;
      const H=Math.ceil(Math.max(...els.map(e=>e.getBoundingClientRect().height)));
      els.forEach(e=>{ e.dataset.mslot="1"; e.style.boxSizing="border-box"; e.style.minHeight=H+"px"; });
    });
  }catch(e){ log("alignment skipped:",e&&e.message||e); }
}

/* ---- the tab strip (v80's, for any number) ---------------------------------------------------------
   In every tab, at the same spot: right of the log pill, each tab wearing the pill's own computed look.
   A tab per open copy of a tool — its mark and its file's name (or the tool's name while it is empty),
   a × to close it, and a + at the end for a new Mark It Up or RFDS tab. With a single tab only the +
   shows, so a second one is always one click away. */
function docInfo(t){
  const d=tdoc(t); if(!d||!d.documentElement||d.documentElement.classList.contains("nodoc"))return null;
  const f=d.getElementById("miniFname"), n=d.getElementById("miniName");
  const name=(f&&f.textContent||"").trim()||(n&&n.value||"").trim()||"Untitled.pdf";
  return {name, title:tabTitle(t,d)};
}
/* v88 — THE TAB NAMES ITSELF. Ced: "make miu and rfds tabs autopopulate. for miu, make the tool know if it
   is construction drawings, mount analysis, or structural analysis so it shows as the tab title. show MIU
   if unknown file." A Mark It Up tab is titled with what its document is (miuDocKind, read off the pages)
   and an RFDS tab with what its detection banner says (Final / Preliminary RFDS); either is followed by
   the site code once one is known, so two mount analyses in two tabs can still be told apart. A file
   that is none of the three is just "MIU". The file name stays on the tab's tooltip. */
const EMPTY={miu:"MIU",rfds:"RFDS"};
function tabTitle(t,d){
  const w=d.defaultView, site=(t._xaSame===true&&NAMING.site?String(NAMING.site).toUpperCase():"")||(t._xaEdit&&t._xaEdit.site)||(t._xaParsed&&t._xaParsed.site)||((d.getElementById("s_site")||{}).value||"").trim().toUpperCase();
  let kind="";
  try{
    if(t.tool==="miu"){ kind=(typeof w.miuDocKind==="function"&&w.miuDocKind())||""; }
    else{
      const tag=d.getElementById("detectTag"), band=d.getElementById("detectBanner");
      const s=(band&&band.classList.contains("show")&&tag&&tag.textContent||"").trim();
      kind=/PRELIM/i.test(s)?"Preliminary RFDS":/FINAL/i.test(s)?"Final RFDS":"RFDS";
    }
  }catch(e){}
  /* v1.124 — a file named in the site format says what it is (PM201 / DE128 / AE202) when the pages have not */
  if((!kind||kind==="RFDS")&&t._xaParsed){ const c=(t._xaParsed.title.match(/^([A-Z]{2}\d{3})\b/i)||[])[1];
    const k=c&&({PM201:"RFDS",DE128:"Mount Analysis",AE202:"Construction Drawings"})[c.toUpperCase()]; if(k&&!(kind==="RFDS"&&k==="RFDS"))kind=k; }
  if(!kind)return EMPTY[t.tool];
  return site&&site.length<=24?kind+" · "+site:kind;
}
const PILL=["height","boxSizing","borderRadius","paddingTop","paddingRight","paddingBottom","paddingLeft","fontFamily",
  "fontSize","fontWeight","letterSpacing","textTransform","background","color","boxShadow","borderTop","borderRight","borderBottom","borderLeft"];
function closeMenu(){ live().forEach(t=>{ const m=tdoc(t).getElementById("modeMenu"); if(m)m.remove(); }); }
function openMenu(d,anchor){
  closeMenu();
  const r=anchor.getBoundingClientRect(), m=d.createElement("div"); m.id="modeMenu"; m.setAttribute("role","menu");
  [["miu","New Mark It Up tab","Any PDF"],["rfds","New RFDS tab","The RFDS redlining tool"]].forEach(([tool,label,sub])=>{
    const b=d.createElement("button"); b.type="button"; b.dataset.tool=tool; b.setAttribute("role","menuitem");
    b.innerHTML="<i></i><span></span>"; b.querySelector("span").innerHTML=label+"<small>"+sub+"</small>";
    b.addEventListener("click",ev=>{ ev.preventDefault(); ev.stopPropagation(); closeMenu();
      if(WS.busy)return; WS.busy=true; reflectSwitches();
      openTab(tool).finally(()=>{ WS.busy=false; reflectSwitches(); }); });
    m.appendChild(b);
  });
  d.body.appendChild(m);
  const h=m.getBoundingClientRect().height;
  m.style.left=Math.round(r.left)+"px"; m.style.top=Math.round(r.top-h-8)+"px";
  try{ m.querySelector("button").focus(); }catch(e){}
}
function stripInto(t,list,left){
  const d=tdoc(t); if(!d||!d.body)return;
  let bar=d.getElementById("modeTabs");
  if(!bar){ bar=d.createElement("div"); bar.id="modeTabs"; bar.setAttribute("role","tablist"); bar.setAttribute("aria-label","Open tabs"); d.body.appendChild(bar); }
  try{ xaThemeWatch(d); }catch(e){}
  try{ xaRailWatch(d); }catch(e){}
  try{ xaHBar(d); }catch(e){}
  try{ xaStackWatch(d); }catch(e){}
  const logb=d.getElementById("logBtn"), lr=logb&&logb.getBoundingClientRect();
  const cs=logb&&d.defaultView.getComputedStyle(logb);
  const dressPill=b=>{ if(cs)PILL.forEach(p=>{ try{ b.style[p]=cs[p]; }catch(e){} }); };
  /* v1.120 — Ced: "instead of ovals, make the bottom of the ui opaque with the current tab name not filled,
     still with rounded corner. kind of reminiscent of folders." The strip is a BAND in the ribbon's own
     surface, made opaque over the page; the tabs are labels on it, and the tab you are in is cut out of it
     in the page's colour — open at the top into the document, like a folder's tab. */
  bar.classList.add("band");
  bar.innerHTML="";
  list.forEach(x=>{
    const on=x.id===t.id;
    const b=d.createElement("button"); b.type="button"; b.className="mtab"+(on?" on":""); b.dataset.tool=x.tool; b.dataset.tab=x.id;
    /* v1.102 — a tab this strip has not shown before slides in */
    d.__wsSeen=d.__wsSeen||new Set(); if(d.__wsSeen.size&&!d.__wsSeen.has(x.id))b.classList.add("enter"); d.__wsSeen.add(x.id);
    b.setAttribute("role","tab"); b.setAttribute("aria-selected",on?"true":"false");
    b.title=NAME[x.tool]+" — "+x.title+(x.name!==NAME[x.tool]?"\n"+x.name:"");
    b.innerHTML='<i></i><b></b><span class="mx" role="button" aria-label="Close tab" title="Close tab"></span>';
    b.querySelector("b").textContent=x.title;
    b.addEventListener("click",ev=>{ ev.preventDefault(); ev.stopPropagation();
      if(ev.target.closest(".mx"))return closeTab(x.id);
      if(!on)activate(x.id); });
    b.addEventListener("auxclick",ev=>{ if(ev.button===1){ ev.preventDefault(); closeTab(x.id); } });
    bar.appendChild(b);
  });
  const p=d.createElement("button"); p.type="button"; p.className="mtab mplus"; p.innerHTML="<b>+</b>";
  p.title="New tab — Mark It Up or RFDS"; p.setAttribute("aria-label","New tab");
  p.addEventListener("click",ev=>{ ev.preventDefault(); ev.stopPropagation();
    if(d.getElementById("modeMenu"))closeMenu(); else openMenu(d,p); });
  bar.appendChild(p);
  /* v1.119 — two or more documents open: Export all (review, then save every one) */
  const nDocs=list.filter(x=>x.has).length;
  /* v1.131 — Ced: "still have export all even if its just one file" */
  if(nDocs>=1){
    const xa=d.createElement("button"); xa.type="button"; xa.className="mtab mxa";
    /* v1.122 — its own button after "+", the icon alone (Ced: "no need to add the export all words") */
    xa.innerHTML='<i class="xai"></i>'; xa.title=nDocs===1?"Export — review every redlined page, then save":"Export all — review every redlined page in the "+nDocs+" open documents, then save them all";
    xa.setAttribute("aria-label","Export all");
    xa.addEventListener("click",ev=>{ ev.preventDefault(); ev.stopPropagation(); if(XA.on)exportAllClose(); else exportAllOpen(); });
    bar.appendChild(xa);
  }
  bar.dataset.left=left; placeStrip(d,left);
}
/* v87 — THE STRIP SITS ON THE LOG PILL'S LINE, EXACTLY. Ced: "why isn't it aligned on logs". It took its
   bottom from innerHeight − the pill's bottom, and innerHeight counts a horizontal scrollbar while a
   fixed element's `bottom` does not — so whenever the sheet was wide enough to scroll sideways (zoomed in,
   as in Ced's capture) the tabs rode a scrollbar's height above the pill. Now the strip takes the pill's
   OWN computed bottom (and its height), and is re-placed on every poll, not only when a tab changes.
   And nothing may cover it: it sits above the selection bar, the pager and the notices, which are lifted
   clear of it (--ws-lift, CHILD_CSS) while it is on screen. */
function placeStrip(d,left){
  const bar=d&&d.getElementById("modeTabs"); if(!bar)return;
  /* v1.121 — Ced: "it should extend to the end of the lower part of ui. the selected tab should have no fill,
     but make it have a dark background fading out so the text is still visible." The band spans the whole
     foot of the window, flush to its edges; the tabs start right of the page list. Its surface is drawn as
     a picture with the selected tab's shape cut OUT of it, so that tab is a window onto the page itself. */
  const H=40, L="12px";
  /* v1.122 — Ced: "match the color of the tabs with the color of themes and the majority of ui color. match
     the color of the page list and ribbon." The band takes the page list's own surface (the ribbon wears the
     same), laid opaque over the page, and is re-read every tick, so a theme or day/night change follows. */
  try{
    const w=d.defaultView, src=d.getElementById("rail")||d.getElementById("toolbar")||d.getElementById("miniBar");
    const page=xaSolid(w.getComputedStyle(d.body).backgroundColor)||xaSolid(w.getComputedStyle(d.documentElement).backgroundColor)||[18,19,22];
    const scs=src&&w.getComputedStyle(src);
    const bandC=xaBlend(scs&&scs.backgroundColor,page);
    if(bar.style.getPropertyValue("--band")!==bandC)bar.style.setProperty("--band",bandC);
    if(d.documentElement.style.getPropertyValue("--ws-band")!==bandC)d.documentElement.style.setProperty("--ws-band",bandC);
    const pc="rgb("+page.join(",")+")"; if(bar.style.getPropertyValue("--band-page")!==pc)bar.style.setProperty("--band-page",pc);
    const ink=(scs&&scs.color)||"#e8e9ec"; if(bar.style.getPropertyValue("--band-ink")!==ink)bar.style.setProperty("--band-ink",ink);
    /* v1.124 — the selected name wears the band's own colour; its glow and the soft pill behind it take the
       opposite one, so it reads on any page */
    const bc=xaSolid(bandC)||[36,38,44], lum=(.2126*bc[0]+.7152*bc[1]+.0722*bc[2])/255, glow=lum>.5?"0,0,0":"255,255,255";
    if(bar.style.getPropertyValue("--band-glow")!==glow)bar.style.setProperty("--band-glow",glow);
  }catch(e){}
  if(bar.style.left!=="0px")bar.style.left="0px";
  if(bar.style.right!=="0px")bar.style.right="0px";
  if(bar.style.bottom!=="0px")bar.style.bottom="0px";
  if(bar.style.height!==H+"px")bar.style.height=H+"px";
  /* v1.124 — Ced: "the tab is also not centered". The document tabs themselves sit in the middle of the window;
     "+" and Export all hang off to their right. The left padding takes the extras' width, so the centred group
     is shifted by exactly half of it. */
  { let E=0; const ex=bar.querySelectorAll(".mtab.mplus,.mtab.mxa"), docs=bar.querySelectorAll(".mtab[data-tab]");
    if(ex.length&&docs.length)E=Math.max(0,ex[ex.length-1].getBoundingClientRect().right-docs[docs.length-1].getBoundingClientRect().right);
    const PL=(12+Math.round(E))+"px";
    if(bar.style.paddingLeft!==PL)bar.style.paddingLeft=PL;
    if(bar.style.paddingRight!==L)bar.style.paddingRight=L; }
  bar.style.maxWidth="";
  d.documentElement.style.setProperty("--ws-lift",(H+8)+"px");
  d.documentElement.classList.toggle("ws-tabs",!bar.hidden&&bar.childElementCount>0);
  try{
    if(!bar.__sliding){
      const on=bar.querySelector(".mtab.on");
      if(on)xaBandPaint(bar,on.offsetLeft-bar.scrollLeft,on.offsetWidth,on.offsetHeight||34);
      else xaBandPaint(bar,null,0,0);
    }
  }catch(e){}
  try{ xaRailFit(d); }catch(e){}
  try{ xaHUpdate(d); }catch(e){}
  try{ xaBanner(d); }catch(e){}
}
/* v1.125 — Ced: "the log icon still hides when scrolling up". With the ribbon back in view the browser slides
   the page list down with it (anchor scroll compensation) but keeps its full height, so the list ran past the
   band and took the log off-screen. The list is fitted between its top and the band every scroll frame, and
   the log can never sit lower than the band's top. */
const XA_FOOT=50;   /* band 40 + the 10px indent used on every side */
function xaRailFit(d){
  const rl=d.getElementById("rail"), lg=d.getElementById("logBtn"), w=d.defaultView;
  let rr=rl&&rl.getBoundingClientRect();
  const vis=rr&&rr.width>0&&w.getComputedStyle(rl).display!=="none";
  let fade=d.getElementById("miuRailFade");
  const bar=d.getElementById("modeTabs"), band=bar&&!bar.hidden&&bar.childElementCount>0;
  if(vis&&band){
    const want=Math.max(90,Math.round(w.innerHeight-XA_FOOT-rr.top));
    if(Math.abs(rr.height-want)>.5||rl.style.getPropertyValue("bottom")!=="auto"){
      rl.style.setProperty("height",want+"px","important"); rl.style.setProperty("bottom","auto","important");
      rr=rl.getBoundingClientRect(); }
  } else if(rl&&rl.style.getPropertyValue("bottom")==="auto"){ rl.style.removeProperty("height"); rl.style.removeProperty("bottom"); }
  if(lg&&vis){
    const floor=band?XA_FOOT:12, footY=Math.min(rr.bottom,w.innerHeight-floor);
    const lx=Math.round(rr.left+(rr.width-40)/2)+"px", ly=Math.round(Math.max(floor+10,w.innerHeight-footY+10))+"px";
    if(lg.style.left!==lx)lg.style.setProperty("left",lx,"important");
    if(lg.style.bottom!==ly)lg.style.setProperty("bottom",ly,"important");
    /* v1.121 — the list runs on under the log and fades into the list's own surface */
    if(!fade){ fade=d.createElement("div"); fade.id="miuRailFade"; d.body.appendChild(fade); }
    const rcs=w.getComputedStyle(rl), bg=rcs.backgroundColor||"transparent", fs=fade.style;
    fs.left=Math.round(rr.left+1)+"px"; fs.width=Math.max(0,Math.round(rr.width-2))+"px";
    fs.bottom=Math.round(w.innerHeight-footY+1)+"px";
    fs.borderBottomLeftRadius=rcs.borderBottomLeftRadius; fs.borderBottomRightRadius=rcs.borderBottomRightRadius;
    fs.background="linear-gradient(to bottom,transparent,"+bg+" 78%)"; fs.display="";
  } else if(!rl||w.getComputedStyle(rl).display==="none"&&!d.body.classList.contains("railon")&&!d.documentElement.classList.contains("nodoc")){
    /* v1.124 — only when the page list is really gone; a list that blinks while it re-renders keeps the log */
    if(lg){ lg.style.removeProperty("left"); lg.style.removeProperty("bottom"); }
    if(fade)fade.style.display="none";
  }
}
/* the band's surface: one picture, the selected tab's shape cut out of it */
function xaBandPaint(bar,x,w,th){
  const W=bar.clientWidth, H=bar.clientHeight||40, band=bar.style.getPropertyValue("--band")||"rgb(36,38,44)", r=10;
  let hole="";
  if(x!=null&&w>0&&x+w>0&&x<W){ x=Math.round(x*10)/10; w=Math.round(w*10)/10;
    hole=`M${x-r} 0A${r} ${r} 0 0 1 ${x} ${r}L${x} ${th-r}A${r} ${r} 0 0 0 ${x+r} ${th}L${x+w-r} ${th}A${r} ${r} 0 0 0 ${x+w} ${th-r}L${x+w} ${r}A${r} ${r} 0 0 1 ${x+w+r} 0Z`; }
  const key=W+"|"+H+"|"+band+"|"+hole;
  if(bar.dataset.bgKey===key)return;
  bar.dataset.bgKey=key;
  /* v1.126 — "make the end of the tabs on left and right rounded": the band's two ends are rounded at the top */
  const R=14;
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><path fill="${band}" fill-rule="evenodd" d="M0 ${R}A${R} ${R} 0 0 1 ${R} 0H${W-R}A${R} ${R} 0 0 1 ${W} ${R}V${H}H0Z${hole}"/></svg>`;
  /* v1.128 — the fade is part of the band's background, the same all along it, so it does not change shape or
     jump when the cut-out moves from tab to tab */
  bar.style.backgroundImage='url("data:image/svg+xml,'+encodeURIComponent(svg)+'"),linear-gradient(to top,color-mix(in srgb,'+band+' 55%,transparent) 15%,color-mix(in srgb,'+band+' 22%,transparent) 55%,transparent 100%)';
}
/* v1.123 — Ced: "the transfer of tabs is more like a drag to that tab, like sliding action". In the tab you
   arrive at, the cut-out travels from the tab you left to this one. */
function xaSlideHole(t,fromId){
  const d=tdoc(t), bar=d&&d.getElementById("modeTabs"); if(!bar||!fromId)return;
  const a=bar.querySelector('.mtab[data-tab="'+fromId+'"]'), b=bar.querySelector(".mtab.on"); if(!a||!b||a===b)return;
  const w=d.defaultView, x0=a.offsetLeft-bar.scrollLeft, w0=a.offsetWidth, x1=b.offsetLeft-bar.scrollLeft, w1=b.offsetWidth, th=b.offsetHeight||34;
  if(w.matchMedia&&w.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const T=300, t0=w.performance.now(), ease=k=>1-Math.pow(1-k,3);
  bar.__sliding=true; bar.classList.add("sliding");
  const step=now=>{
    const k=Math.min(1,(now-t0)/T), e=ease(k);
    xaBandPaint(bar,x0+(x1-x0)*e,w0+(w1-w0)*e,th);
    if(k<1)w.requestAnimationFrame(step);
    else { bar.__sliding=false; bar.classList.remove("sliding"); placeStrip(d,bar.dataset.left?+bar.dataset.left:null); }
  };
  xaBandPaint(bar,x0,w0,th);
  w.requestAnimationFrame(step);
}
/* v1.123 — "the animation should only be on the pdfs and not the entire ui": the pages of the tab you arrive
   at open like a folder, hinged at the bottom of what you can see; the ribbon and the rest stay still. */
function xaPagesOpen(t){
  const d=tdoc(t); if(!d)return;
  const w=d.defaultView, pg=d.getElementById("pages"); if(!pg)return;
  if(w.matchMedia&&w.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const se=d.scrollingElement||d.documentElement;
  const r=pg.getBoundingClientRect();
  pg.style.transformOrigin="50% "+Math.round(w.innerHeight-r.top)+"px";
  d.documentElement.classList.remove("ws-folder"); void pg.offsetWidth;
  d.documentElement.classList.add("ws-folder");
  clearTimeout(pg.__wsFolderT);
  pg.__wsFolderT=setTimeout(()=>{ d.documentElement.classList.remove("ws-folder"); pg.style.transformOrigin=""; },340);
}
/* v1.129 — THE POP-UPS ARE ONE STACK OF CARDS. Ced: "make sure the prompts are showing one into another and not all
   popping at once. make them all same size (like the recover, save editable, same site)" and "make them stack to
   each other with one peeking through a bit, and have a cascading animation. user can swipe left right or hit
   okay or x. the animation should be like the pop ups are going down."
   Every prompt keeps its own markup and behaviour (the tool's dialog, its notices, the same-site card); this only
   deals them: one card in front, the rest behind it peeking out above, all one size, dropping in one after
   another. The front card can be swiped away left or right, closed with its ×, or answered; the next one comes
   forward and the one that leaves drops away. */
const XA_CARDS=["#dlg.show","#miuNotice.show","#miuPrevNote.show","#miuEditNote.show","#miuSiteAsk"];
function xaCardDismiss(d,e){
  if(!e)return;
  if(e.id==="dlg"){ d.dispatchEvent(new d.defaultView.KeyboardEvent("keydown",{key:"Escape",bubbles:true})); return; }
  if(e.id==="miuSiteAsk"){ const x=e.querySelector(".x"); if(x){ x.click(); return; } }
  const g=e.querySelector(".ds-btn-ghost"); if(g){ g.click(); return; }
  e.classList.remove("show");
}
function xaCardLeave(d,e){
  try{
    const r=e.getBoundingClientRect&&e.__xaRect; if(!r)return;
    const g=e.cloneNode(true); g.removeAttribute("id"); g.querySelectorAll("[id]").forEach(x=>x.removeAttribute("id"));
    g.classList.add("miu-card","miu-ghost","show"); g.classList.remove("miu-back","miu-in");
    if(e.id==="dlg")g.classList.add("miu-dlg"); if(e.id==="miuSiteAsk")g.classList.add("miu-ask");
    g.style.setProperty("--i","0"); g.style.zIndex="2147483001"; g.style.pointerEvents="none";
    if(e.__xaFly){ g.style.setProperty("--fly",(e.__xaFly*560)+"px"); g.style.setProperty("--flyr",(e.__xaFly*14)+"deg"); g.classList.add("fly"); }
    g.style.translate=e.style.translate||""; g.style.rotate=e.style.rotate||""; { const op=e.style.getPropertyValue("opacity"); g.style.removeProperty("opacity"); if(op)g.style.opacity=op; }
    d.body.appendChild(g); setTimeout(()=>g.remove(),420);
  }catch(_){}
  e.__xaFly=0; e.style.translate=""; e.style.rotate=""; e.style.removeProperty("opacity");
  e.classList.remove("miu-card","miu-back","miu-in","miu-dlg"); e.style.removeProperty("--i"); e.style.zIndex="";
  const x=e.querySelector(":scope > .miu-card-x, :scope > .dlg-box > .miu-card-x"); if(x)x.remove();
}
function xaCardSwipe(d,e){
  if(e.__xaSw)return; e.__xaSw=true;
  e.addEventListener("pointerdown",ev=>{
    if(e.classList.contains("miu-back")||ev.button!==0)return;
    if(ev.target.closest("button,input,select,textarea,a,label"))return;
    const x0=ev.clientX; let dx=0, on=false;
    const mv=m=>{ dx=m.clientX-x0; if(!on&&Math.abs(dx)>6){ on=true; e.classList.add("swiping"); try{ e.setPointerCapture(ev.pointerId); }catch(_){} }
      if(on){ e.style.translate=dx+"px 0"; e.style.rotate=Math.max(-12,Math.min(12,dx/36))+"deg"; e.style.setProperty("opacity",String(Math.max(.35,1-Math.abs(dx)/520)),"important"); } };
    const up=()=>{ d.removeEventListener("pointermove",mv,true); d.removeEventListener("pointerup",up,true); d.removeEventListener("pointercancel",up,true);
      e.classList.remove("swiping");
      if(on&&Math.abs(dx)>90){ e.__xaFly=Math.sign(dx); xaCardDismiss(d,e); }
      else { e.style.translate=""; e.style.rotate=""; e.style.removeProperty("opacity"); } };
    d.addEventListener("pointermove",mv,true); d.addEventListener("pointerup",up,true); d.addEventListener("pointercancel",up,true);
  });
}
function xaStackSync(d){
  if(!d||!d.body)return;
  const vis=[]; XA_CARDS.forEach(q=>{ const e=d.querySelector(q); if(e&&vis.indexOf(e)<0)vis.push(e); });
  let order=(d.__xaStack||[]).slice();
  order.filter(e=>vis.indexOf(e)<0).forEach(e=>xaCardLeave(d,e));
  order=order.filter(e=>vis.indexOf(e)>=0);
  const fresh=[];
  vis.forEach(e=>{ if(order.indexOf(e)<0){ order.push(e); fresh.push(e); } });
  /* a question the tool is waiting on comes to the front */
  order.sort((a,b)=>(b.id==="dlg")-(a.id==="dlg"));
  d.__xaStack=order;
  /* v1.130 — change only what differs: setting a class or a property that is already so still counts as a change
     to the observer, and it fed itself */
  const cls=(e,c,on)=>{ if(e.classList.contains(c)!==!!on)e.classList.toggle(c,!!on); };
  order.forEach((e,i)=>{
    cls(e,"miu-card",1); cls(e,"miu-back",i>0); if(e.id==="dlg")cls(e,"miu-dlg",1); if(e.id==="miuSiteAsk")cls(e,"miu-ask",1);
    const iv=String(Math.min(i,3)), zv=String(2147483000-i), mv=(i===0&&order.length>1)?("+"+(order.length-1)):"";
    if(e.style.getPropertyValue("--i")!==iv)e.style.setProperty("--i",iv);
    if(e.style.zIndex!==zv)e.style.zIndex=zv;
    if((e.dataset.miuMore||"")!==mv)e.dataset.miuMore=mv;
    if(!e.querySelector(".miu-card-x")&&e.id!=="miuSiteAsk"){
      const x=d.createElement("button"); x.type="button"; x.className="miu-card-x"; x.title="Dismiss"; x.setAttribute("aria-label","Dismiss"); x.textContent="×";
      x.onclick=ev=>{ ev.stopPropagation(); xaCardDismiss(d,e); };
      (e.id==="dlg"?(e.querySelector(".dlg-box")||e):e).appendChild(x);
    }
    xaCardSwipe(d,e);
  });
  fresh.forEach((e,k)=>{ e.classList.remove("miu-in"); void e.offsetWidth; e.style.setProperty("--k",String(k)); e.classList.add("miu-in");
    setTimeout(()=>e.classList.remove("miu-in"),700+k*90); });
  requestAnimationFrame(()=>order.forEach(e=>{ try{ e.__xaRect=e.getBoundingClientRect(); }catch(_){} }));
  if(d.documentElement.classList.contains("miu-stack")!==order.length>0)d.documentElement.classList.toggle("miu-stack",order.length>0);
  /* and the records this pass caused are dropped, so it never answers itself */
  (d.__xaStackObs||[]).forEach(o=>{ try{ o.takeRecords(); }catch(_){} });
}
function xaStackWatch(d){
  if(!d||d.__xaStackW||!d.body)return; d.__xaStackW=true;
  const w=d.defaultView; let q=0;
  const go=()=>{ if(q)return; q=1; w.queueMicrotask(()=>{ q=0; try{ xaStackSync(d); }catch(e){} }); };
  const watched=new Set(); d.__xaStackObs=[];
  /* only a change of whether a prompt is SHOWN matters: the show class, or a prompt arriving or leaving */
  const shown=e=>e.classList.contains("show");
  const attach=()=>{ ["dlg","miuNotice","miuPrevNote","miuEditNote"].forEach(id=>{ const e=d.getElementById(id);
    if(e&&!watched.has(e)){ watched.add(e); let was=shown(e);
      const o=new w.MutationObserver(()=>{ const now=shown(e); if(now!==was){ was=now; go(); } });
      o.observe(e,{attributes:true,attributeFilter:["class"]}); d.__xaStackObs.push(o); } }); };
  const bo=new w.MutationObserver(recs=>{ if(recs.some(r=>[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&!(n.classList&&n.classList.contains("miu-ghost"))))){ attach(); go(); } });
  bo.observe(d.body,{childList:true}); d.__xaStackObs.push(bo);
  attach(); go();
}
/* v1.128 — the horizontal slider above the tabs. It follows whichever element scrolls sideways (the page, or
   the pages column) and drives it back: drag the thumb, or click the track to jump. */
function xaHScroller(d){
  const w=d.defaultView, c=[d.scrollingElement,d.getElementById("pages"),d.querySelector(".wrap")];
  for(const e of c){ if(!e)continue; if(e.scrollWidth-e.clientWidth>1&&(e===d.scrollingElement||/auto|scroll/.test(w.getComputedStyle(e).overflowX)))return e; }
  return null;
}
function xaHUpdate(d){
  const hb=d.getElementById("miuHBar"); if(!hb)return;
  const sc=xaHScroller(d), band=d.documentElement.classList.contains("ws-tabs");
  if(!sc||!band){ hb.classList.remove("on"); hb.__sc=null; return; }
  hb.__sc=sc; hb.classList.add("on");
  const rl=d.getElementById("rail"), rr=rl&&rl.getBoundingClientRect(), w=d.defaultView;
  const L=(rr&&rr.width>0&&w.getComputedStyle(rl).display!=="none")?Math.round(rr.right+10):10;
  if(hb.style.left!==L+"px")hb.style.left=L+"px";
  const T=hb.clientWidth, vis=sc.clientWidth, tot=sc.scrollWidth, max=tot-vis;
  const tw=Math.max(28,Math.round(T*vis/tot)), x=max>0?Math.round((T-tw)*sc.scrollLeft/max):0;
  const th=hb.firstChild; th.style.width=tw+"px"; th.style.transform="translateX("+x+"px)";
}
function xaHBar(d){
  if(!d||d.getElementById("miuHBar"))return;
  const w=d.defaultView, hb=d.createElement("div"); hb.id="miuHBar"; hb.appendChild(d.createElement("i")); d.body.appendChild(hb);
  let q=0; const up=()=>{ if(q)return; q=w.requestAnimationFrame(()=>{ q=0; try{ xaHUpdate(d); }catch(e){} }); };
  w.addEventListener("scroll",up,{passive:true,capture:true}); w.addEventListener("resize",up);
  if(w.ResizeObserver){ const ro=new w.ResizeObserver(up); ro.observe(d.documentElement); const pg=d.getElementById("pages"); if(pg)ro.observe(pg); }
  const th=hb.firstChild;
  th.addEventListener("pointerdown",e=>{ const sc=hb.__sc; if(!sc)return; e.preventDefault(); e.stopPropagation();
    th.setPointerCapture(e.pointerId); hb.classList.add("drag");
    const x0=e.clientX, s0=sc.scrollLeft, T=hb.clientWidth, tw=th.offsetWidth, max=sc.scrollWidth-sc.clientWidth;
    const mv=ev=>{ sc.scrollLeft=s0+(ev.clientX-x0)*(max/Math.max(1,T-tw)); };
    const end=()=>{ hb.classList.remove("drag"); th.removeEventListener("pointermove",mv); th.removeEventListener("pointerup",end); th.removeEventListener("pointercancel",end); };
    th.addEventListener("pointermove",mv); th.addEventListener("pointerup",end); th.addEventListener("pointercancel",end); });
  hb.addEventListener("pointerdown",e=>{ if(e.target!==hb)return; const sc=hb.__sc; if(!sc)return; e.preventDefault();
    const r=hb.getBoundingClientRect(), tw=th.offsetWidth, k=(e.clientX-r.left-tw/2)/Math.max(1,r.width-tw);
    sc.scrollTo({left:Math.max(0,Math.min(1,k))*(sc.scrollWidth-sc.clientWidth),behavior:"smooth"}); });
  up();
}
/* v1.124 — "always make the size of the page list consistent and the log too": the log and the fade follow the
   page list the moment it moves or resizes (rAF-coalesced), instead of up to a poll later */
function xaRailWatch(d){
  if(!d||d.__xaRailWatch)return; const w=d.defaultView; if(!w.ResizeObserver)return;
  const rl=d.getElementById("rail"); if(!rl)return; d.__xaRailWatch=true;
  let q=0; const go=()=>{ if(q)return; q=w.requestAnimationFrame(()=>{ q=0; const b=d.getElementById("modeTabs"); if(b)placeStrip(d,b.dataset.left?+b.dataset.left:null); }); };
  new w.ResizeObserver(go).observe(rl);
  new w.MutationObserver(go).observe(rl,{attributes:true,attributeFilter:["class"]});
  const bsig=()=>[...d.body.classList].filter(c=>/^(railon|ribbon|chrome|markson)/.test(c)).sort().join(" ");
  let lastB=bsig();
  new w.MutationObserver(()=>{ const b=bsig(); if(b!==lastB){ lastB=b; go(); } }).observe(d.body,{attributes:true,attributeFilter:["class"]});
  w.addEventListener("resize",go);
  let qs=0; const fit=()=>{ if(qs)return; qs=w.requestAnimationFrame(()=>{ qs=0; try{ xaRailFit(d); }catch(e){} }); };
  w.addEventListener("scroll",fit,{passive:true,capture:true});
  w.addEventListener("wheel",fit,{passive:true});
}
/* v1.123 — "make sure changing colors of tabs is the same rate and fast as the rest of the ui". A change of
   theme or day / night repaints the band at once and follows the UI's own colour transition frame by frame,
   instead of waiting for the next poll. */
function xaThemeWatch(d){
  if(!d||d.__xaThemeWatch)return; d.__xaThemeWatch=true;
  const w=d.defaultView;
  /* v1.124 — only the classes that change colours (day/night, palette); the body's classes churn on every
     scroll and hover, and following those made clicks and tab switches lag */
  const sig=()=>[...d.documentElement.classList].filter(c=>/^(light|dark|pal-|theme)/.test(c)).sort().join(" ");
  let last=sig(), until=0;
  const pulse=()=>{ until=w.performance.now()+420;
    const tick=()=>{ const b=d.getElementById("modeTabs"); if(b)placeStrip(d,b.dataset.left?+b.dataset.left:null);
      if(w.performance.now()<until)w.requestAnimationFrame(tick); };
    w.requestAnimationFrame(tick); };
  const mo=new w.MutationObserver(()=>{ const s2=sig(); if(s2!==last){ last=s2; pulse(); } });
  mo.observe(d.documentElement,{attributes:true,attributeFilter:["class"]});
}
/* colours for the band: a computed colour as [r,g,b], and a translucent surface laid over the page */
function xaSolid(c){ const m=String(c||"").match(/rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?/);
  if(!m)return null; const a=m[4]==null?1:+m[4]; if(a<0.05)return null; return [+m[1],+m[2],+m[3]]; }
function xaBlend(c,page){
  const m=String(c||"").match(/rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?/);
  if(!m)return "rgb("+page.map(v=>Math.round(v+(v<128?14:-14))).join(",")+")";
  const a=m[4]==null?1:+m[4];
  return "rgb("+[1,2,3].map((k,i)=>Math.round((+m[k])*a+page[i]*(1-a))).join(",")+")";
}
/* =================================================================================================
   v94 — THE DOCUMENT GOES TO ITS TOOL. Ced: "auto read the pdf, if it is an rfds, auto change to rfds,
   otherwise, if it isnt rfds, go to miu". When a tab finishes reading a newly opened PDF, its name and
   first pages are read (_miuHandoff, in both tools): an RFDS opened in Mark It Up moves to an RFDS tab,
   and anything else opened in an RFDS tab moves to Mark It Up. The move reuses an empty tab of the right
   tool or opens one, hands it the same file, and closes the tab it was opened in. A document that already
   carries marks is never moved, nor one whose pages have no text to read (a scan) and no RFDS in its name.
   ================================================================================================= */
const RFDS_MARKS=[/RFDS\s*DETAILS/i,/DESIGN\s*SUMMARY/i,/RF\s*INVENTORY/i,/PORT\s*LEVEL/i,/EQUIPMENT\s*IN\s*CALC/i,
  /RF\s*DATA\s*SHEET|RADIO\s*FREQUENCY\s*DATA\s*SHEET/i,/ANTENNA\s*POSITION/i,/ATOLL/i,/\bRFDS\b/i];
const OTHER_DOC=/MOUNT\s+(?:STRUCTURAL\s+)?ANALYS[IE]S|STRUCTURAL\s+ANALYS[IE]S|CONSTRUCTION\s+DRAWINGS?|TOWER\s+ANALYSIS/i;
/* why a document was read the way it was — written to the tab's log, so a wrong call can be reported */
/* v97 — Ced: "they should read it by the pdf name". The name decides first, either way: RFDS (or RF Data
   Sheet) anywhere in it makes it an RFDS; a name that says mount analysis, structural analysis or
   construction drawings (MA, SA, CD) makes it not one. Only a name that says neither is read from its pages. */
const NOT_RFDS_NAME=/MOUNT\s*(?:STRUCTURAL\s*)?(?:ANALYS|MAPPING|MOD)|STRUCTURAL|TOWER\s*ANALYS|CONSTRUCTION|DRAWINGS?|(^|[^A-Z0-9])(MA|SA|CDS?|ZDS?)([^A-Z0-9]|$)/i;
function rfdsVerdict(h){
  const nm=String(h.name||"").replace(/\.pdf$/i,"").replace(/[_.\-]+/g," ");
  if(/RFDS|RF\s*DATA\s*SHEET/i.test(nm))return {rf:true,why:"RFDS in the file name"};
  if(NOT_RFDS_NAME.test(nm))return {rf:false,why:"the file name says another document type"};
  const first=String(h.text||"").split("\n")[0]||"";
  const hits=RFDS_MARKS.filter(rx=>rx.test(h.text)).map(rx=>String(rx.source).slice(0,24));
  if(OTHER_DOC.test(first)&&hits.length<4)return {rf:false,why:"cover page names another document type"};
  return {rf:hits.length>=2,why:hits.length+" RFDS marker(s) in the first pages"+(hits.length?" ("+hits.join(", ")+")":"")};
}
function isRfdsDoc(h){ return rfdsVerdict(h).rf; }
function textless(h){ return String(h.text||"").replace(/\s+/g,"").length<40; }
let _routing=false;
async function autoRoute(){
  if(_routing||window.__MIU_NOROUTE)return;   /* the test suites pin documents where they put them */
  for(const t of live()){
    if(!t.ready)continue;
    let h=null; try{ const w=twin(t); h=w&&typeof w._miuHandoff==="function"?w._miuHandoff():null; }catch(e){ h=null; }
    if(!h){ t._routeKey=null; continue; }
    const key=h.name+"|"+(h.bytes&&h.bytes.byteLength);
    if(t._routeKey===key)continue;
    /* wait for the first pages' text — but not for ever: a page that never yields text is decided on
       what there is after a few seconds */
    if(!h.ready){ if(t._routeWait!==key){ t._routeWait=key; t._routeSince=Date.now(); }
      if(Date.now()-t._routeSince<4000)continue; }
    t._routeKey=key;
    /* v97 — the whole of the first pages, read from the PDF itself; and a document is routed the first
       time it is seen whatever marks it came in with (Ced: "the miu and rfds still do not read the type
       of pdf uploaded" — an RFDS tab can place its own suggestions as it opens, which v94 took for work) */
    try{ const w=twin(t); if(w&&typeof w._miuHandoffText==="function"){ const full=await w._miuHandoffText(); if(full&&full.length>String(h.text||"").length)h.text=full; } }catch(e){}
    const v=rfdsVerdict(h), rf=v.rf;
    try{ const w=twin(t); w.LOG&&w.LOG("Workspace: read “"+h.name+"” as "+(rf?"an RFDS":"not an RFDS")+" — "+v.why); }catch(e){}
    /* v95 — Ced: "if a non rfds was opened in rfds tool, please go to miu". The RFDS tool is for RFDS
       only, so in an RFDS tab anything that does not read as one goes to Mark It Up — a scan included.
       The other way it is stricter: a scan in Mark It Up stays, since nothing says it is an RFDS. */
    if(!rf&&textless(h)&&t.tool!=="rfds")continue;
    const want=rf?"rfds":"miu";
    if(want===t.tool)continue;
    _routing=true;
    try{ await routeTo(t,want,h,key); }catch(e){ try{ console.warn("autoRoute",e); }catch(_){} }
    finally{ _routing=false; }
    return;
  }
}
/* v1.102 — THE NAME DECIDES BEFORE THE FILE IS OPENED. Both tools open every PDF through their own
   `loadPdf(file)` (the drop zone, the Open button, the file field), so the workspace wraps it in each tab:
   a file whose NAME says it belongs in the other tool is handed straight there — it is never drawn in
   the wrong one — and a tab left empty by the hand-over goes. A name that says nothing opens where it
   was dropped, and autoRoute reads its pages as before. */
function nameRoute(name){
  const nm=String(name||"").replace(/\.pdf$/i,"").replace(/[_.\-]+/g," ");
  if(/RFDS|RF\s*DATA\s*SHEET/i.test(nm))return "rfds";
  if(NOT_RFDS_NAME.test(nm))return "miu";
  return null;
}
function interceptOpen(t){
  const w=twin(t); if(!w||typeof w.loadPdf!=="function"||w.loadPdf.__ws)return;
  const orig=w.loadPdf;
  const wrapped=function(file){
    try{
      if(!window.__MIU_NOROUTE&&file&&typeof file==="object"&&file.name&&!_routing){
        const want=nameRoute(file.name);
        if(want&&want!==t.tool){ handOff(t,want,file); return Promise.resolve(); }
      }
    }catch(e){}
    return orig.apply(this,arguments);
  };
  wrapped.__ws=true; wrapped.__orig=orig; w.loadPdf=wrapped;
}
/* v1.109 — A PDF DROPPED ON THE TOOL OPENS IN A TAB OF ITS OWN. Ced: "dragging a pdf on the ui should open
   a new tab for that pdf". A drop used to go to the tab it landed on and replace what was open there (or,
   over a page, do nothing). Now each tab's window catches the drop before the tool sees it: dropped on a
   tab that already holds a document, or several dropped together, every PDF opens in a new tab — of the
   tool its name says (RFDS or Mark It Up), else the tool it was dropped on, and autoRoute reads the pages
   as for any other file. The first PDF dropped on an empty tab opens right there — that is its new tab.
   Drops a tool asks for itself (the RFDS transfer slots, a dialog, a photo) are left to it. */
const isPdfFile=f=>f&&(/\.pdf$/i.test(f.name||"")||f.type==="application/pdf");
function dropFiles(e){ const dt=e.dataTransfer; return dt&&dt.files?[...dt.files].filter(isPdfFile):[]; }
function ownDrop(e){ const el=e.target&&e.target.closest?e.target:null;
  return !!(el&&el.closest('[id$="Modal"],.modal,.xf-slot,[role="dialog"],input[type="file"]')); }
async function openInNewTab(src,file){
  const want=(!window.__MIU_NOROUTE&&nameRoute(file.name))||src.tool;
  let dst=claimSpare(want);
  if(!dst){ dst=await newTab(want); await dst.readyP; }
  if(!dst.ready)return null;
  const w=twin(dst); const open=(w.loadPdf&&w.loadPdf.__orig)||w.loadPdf;
  await activate(dst.id);
  try{ await open.call(w,localFile(w,file)); }catch(e){ log("drop open failed:",e&&e.message||e); }
  renderTabs(true);
  return dst;
}
function hookDrops(t){
  const w=twin(t), d=tdoc(t); if(!w||!d||w.__wsDrop)return; w.__wsDrop=true;
  const hasFiles=e=>{ const ty=e.dataTransfer&&e.dataTransfer.types; return !!ty&&[...ty].includes("Files"); };
  let leaveT=0;
  const on=v=>{ try{ d.documentElement.classList.toggle("ws-dropping",v); }catch(e){} };
  w.addEventListener("dragover",e=>{ if(!hasFiles(e)||ownDrop(e))return; e.preventDefault(); clearTimeout(leaveT);
    if(docInfo(t)){ on(true); try{ e.dataTransfer.dropEffect="copy"; }catch(_){} } },true);
  w.addEventListener("dragleave",()=>{ clearTimeout(leaveT); leaveT=setTimeout(()=>on(false),80); },true);
  w.addEventListener("drop",e=>{
    on(false);
    if(ownDrop(e))return;
    const files=dropFiles(e); if(!files.length)return;
    const full=!!docInfo(t);
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    try{ const dz=d.getElementById("drop"); dz&&dz.classList.remove("over"); }catch(_){}
    (async()=>{
      let first=full?0:1;
      if(!full){ try{ const ow=twin(t); await ow.loadPdf(files[0]); }catch(_){} }
      for(let i=first;i<files.length;i++){ await openInNewTab(t,files[i]); }
    })();
  },true);
}
/* v1.114 — A FILE CROSSING TABS IS REBUILT IN THE TAB THAT RECEIVES IT. Ced: "PDF EXPORT FAILED: `PDF' MUST
   BE OF TYPE `STRING' OR 'UINT8ARRAY' OR 'ARRAYBUFFER', BUT WAS ACTUALLY OF TYPE 'NAN'". A PDF dropped on a
   tab that already held a document (v1.109), or handed from one tool to the other by its name, arrived as
   the SENDING tab's File — and its bytes as that tab's ArrayBuffer. Each tab is its own window, and pdf-lib
   checks `instanceof ArrayBuffer` against its own, so the export read the bytes as nothing it knew
   ("type NaN") and failed. The receiving tab now gets a File of its own. */
function localFile(w,f){
  try{ if(f&&w&&w.File&&!(f instanceof w.File))return new w.File([f],f.name||"document.pdf",{type:f.type||"application/pdf",lastModified:f.lastModified||Date.now()}); }catch(e){}
  return f;
}
async function handOff(src,want,file){
  _routing=true;
  try{
    const srcEmpty=!docInfo(src);
    let dst=WS.tabs.find(x=>x!==src&&x.tool===want&&x.ready&&!docInfo(x))||claimSpare(want);
    if(!dst){ dst=await newTab(want); await dst.readyP; }
    if(!dst.ready)return;
    const w=twin(dst); const open=(w.loadPdf&&w.loadPdf.__orig)||w.loadPdf;
    await activate(dst.id);
    try{ await open.call(w,localFile(w,file)); }catch(e){ log("hand-off open failed:",e&&e.message||e); }
    try{ w.toast&&w.toast(want==="rfds"?"RFDS — opened in the RFDS tool":"Opened in Mark It Up"); }catch(e){}
    if(srcEmpty&&WS.tabs.length>1)dropTab(src);
    else renderTabs(true);
  } finally { _routing=false; }
}
async function routeTo(src,want,h,key){
  let dst=WS.tabs.find(x=>x!==src&&x.tool===want&&x.ready&&!docInfo(x))||claimSpare(want);
  if(!dst){ dst=await newTab(want); await dst.readyP; }
  if(!dst.ready)return;
  dst._routeKey=key;
  const w=twin(dst), d=tdoc(dst), inp=d&&d.getElementById("file"); if(!w||!inp)return;
  const name=/\.pdf$/i.test(h.name)?h.name:(h.name+".pdf");
  const bytes=(h.bytes.slice?h.bytes.slice(0):h.bytes);
  const f=new w.File([bytes],name,{type:"application/pdf"});
  const dt=new w.DataTransfer(); dt.items.add(f); inp.files=dt.files;
  inp.dispatchEvent(new w.Event("change",{bubbles:true}));
  await activate(dst.id);
  /* the tab it was opened in held only this file, unmarked: it goes */
  dropTab(src);
  try{ w.toast&&w.toast(want==="rfds"?"This is an RFDS — opened in the RFDS tool":"Not an RFDS — opened in Mark It Up"); }catch(e){}
}
let _sig="", _asig="";
function renderTabs(force){
  try{ xaLearnNames(); }catch(e){}
  const L=live();
  const list=WS.tabs.map(t=>{ const i=docInfo(t); return {id:t.id,tool:t.tool,name:i?i.name:NAME[t.tool],title:i?i.title:EMPTY[t.tool],has:!!(i&&t.ready)}; });
  const sig=JSON.stringify(list)+"|"+WS.active+"|"+L.map(t=>{ const d=tdoc(t); return d.documentElement.className+"/"+d.body.className; }).join(",")+"|"+innerWidth+"x"+innerHeight;
  if(!force&&sig===_sig)return;
  /* v82 — something changed inside a tab on its own (a document opened, a tool's Home, the ribbon moved):
     line everything up again, not only at the next switch — opening a file re-lays that tab's ribbon */
  _sig=sig;
  /* v84 — re-align only on a STRUCTURAL change. v82 re-aligned on any class change in any tab, and a tab
     flips classes all the time while you work (chromeshow as the ribbon peeks in page view, xscrolling,
     dragging …), so the ribbons were being re-laid under the page every few seconds — and a re-lay that
     briefly shortens the header moves the page: Ced's "sometimes the rfds tool and miu is scrolling on
     its own". Now: a document opened or closed, the ribbon moved or folded, the page list pinned, the
     theme, the window size. */
  const KEEP=/^(nodoc|ribbonright|colmax|railon|chromehide|light|pal-[a-z]+)$/;
  const asig=JSON.stringify(list.map(x=>x.id))+"|"+L.map(t=>{ const d=tdoc(t);
      return [...d.documentElement.classList,...d.body.classList].filter(c=>KEEP.test(c)).sort().join("."); }).join(",")+"|"+innerWidth+"x"+innerHeight;
  const changed=_asig!==""&&asig!==_asig; _asig=asig;
  if(changed&&!force){ alignAll(); setTimeout(()=>{ try{ alignAll(); }catch(e){} },500); }
  /* one spot in every tab: right of the widest log pill, so the strip never shifts by a pixel */
  /* v1.120 — the band starts right of the page list when it is on screen (the log lives in it now), else right
     of the log button */
  const left=Math.round(Math.max(0,...L.map(t=>{ const d=tdoc(t), rl=d.getElementById("rail"), l=d.getElementById("logBtn");
    const rr=rl&&rl.getBoundingClientRect(); if(rr&&rr.width>0&&d.defaultView.getComputedStyle(rl).display!=="none")return rr.right;
    const r=l&&l.getBoundingClientRect(); return r&&r.width?r.right:0; })))+8;
  L.forEach(t=>stripInto(t,list,left));
  /* and each tab as wide in one copy as in every other */
  try{
    const rows=L.map(t=>[...tdoc(t).querySelectorAll("#modeTabs .mtab:not(.mplus):not(.mxa)")]);
    (rows[0]||[]).forEach((_,i)=>{ const W=Math.ceil(Math.max(...rows.map(r=>r[i]?r[i].getBoundingClientRect().width:0)));
      rows.forEach(r=>{ if(r[i]){ r[i].style.width=W+"px"; } }); });
    /* the cut-out follows the tabs as soon as their widths settle, not at the next tick */
    L.forEach(t=>{ const d=tdoc(t), b=d&&d.getElementById("modeTabs"); if(b)placeStrip(d,b.dataset.left?+b.dataset.left:null); });
  }catch(e){}
}

/* v86 — THE TAB WEARS THE MARK ON VERCEL TOO. Ced: "the logo of the tool is not showing in vercel".
   The page's icon <link>s are in shell.html, so in the web build they land in <body>, where browsers do
   not honour an icon — the app has always fixed that itself (claimFavicon, 6fa: move ours into <head>,
   drop any other). Since v81 the page the browser opened is the WORKSPACE and never runs the app, so
   nothing moved them and the tab fell back to /favicon.ico, which Vercel does not have. The workspace
   does the same claim; tabLooks() then swaps the hrefs as you change tools. */
function claimIcon(){
  try{
    const head=document.head||document.getElementsByTagName("head")[0]; if(!head)return;
    const mine=document.getElementById("favIcon"), touch=document.getElementById("favTouch");
    if(!mine||!mine.getAttribute("href"))return;
    document.querySelectorAll('link[rel~="icon"],link[rel="shortcut icon"]').forEach(l=>{ if(l!==mine&&l.parentNode)l.parentNode.removeChild(l); });
    head.appendChild(mine); if(touch)head.appendChild(touch);
  }catch(e){}
}
/* ---- start ---------------------------------------------------------------------------------------- */
/* =================================================================================================
   v1.113 — THE LAST SESSION COMES BACK AFTER A REFRESH. Ced: "the recover does not appear once
   refreshing". Recovery was keyed on the DOCUMENT: the redlines saved in this browser were offered when
   the same PDF was opened again — but a refresh opens nothing, so nothing was offered, and the PDF itself
   was never kept. The workspace now keeps the open documents (as they were opened) in this browser's
   large store, beside the redlines the tools already save, and the list of tabs that held them. After a
   refresh it asks once — "Recover your last session?" — and reopens each document in the tool it was in,
   with its redlines (the tools' own recover answers itself, `__miuAutoRecover`), on the tab that was in
   front. "Start fresh" forgets the session; the redlines stay saved and are still offered when that PDF
   is opened again.
   ================================================================================================= */
const wsdb=(function(){
  let dbp=null;
  const open=()=>dbp||(dbp=new Promise(res=>{ try{ const r=indexedDB.open("miu-store",1);
    r.onupgradeneeded=()=>{ try{ r.result.createObjectStore("kv"); }catch(e){} };
    r.onsuccess=()=>res(r.result); r.onerror=()=>res(null); }catch(e){ res(null); } }));
  const req=(mode,fn)=>open().then(db=>{ if(!db)throw new Error("no IndexedDB");
    return new Promise((res,rej)=>{ let q; try{ const x=db.transaction("kv",mode); q=fn(x.objectStore("kv"));
      x.oncomplete=()=>res(q?q.result:undefined); x.onerror=()=>rej(x.error); x.onabort=()=>rej(x.error); }catch(e){ rej(e); } }); });
  return { get:k=>req("readonly",s=>s.get(k)).catch(()=>null), set:(k,v)=>req("readwrite",s=>s.put(v,k)),
           del:k=>req("readwrite",s=>s.delete(k)).catch(()=>{}),
           keys:p=>req("readonly",s=>s.getAllKeys()).then(a=>(a||[]).map(String).filter(k=>k.indexOf(p)===0)).catch(()=>[]) };
})();
let _sessOn=false, _sessBusy=false, _sessSig=null;
const _sessStored=new Set();
function sessionDocs(){
  const out=[];
  WS.tabs.forEach(t=>{
    if(!t.ready||!docInfo(t))return;
    let h=null; try{ const w=twin(t); h=w&&typeof w._miuHandoff==="function"?w._miuHandoff():null; }catch(e){}
    if(!h||!h.bytes||!h.bytes.byteLength)return;
    const name=/\.pdf$/i.test(h.name)?h.name:(h.name+".pdf");
    out.push({key:t.tool+"|"+name+"|"+h.bytes.byteLength, tool:t.tool, name, active:t.id===WS.active, bytes:h.bytes});
  });
  return out;
}
async function sessionSync(force){
  if(!_sessOn||_sessBusy)return;
  _sessBusy=true;
  try{
    const docs=sessionDocs();
    /* v1.130 — an empty workspace never replaces the last session */
    if(!docs.length)return;
    const sig=docs.map(d=>d.key+(d.active?"*":"")).join(";");
    if(sig===_sessSig&&!force)return;
    for(const d of docs){
      if(_sessStored.has(d.key))continue;
      await wsdb.set("ws_doc:"+d.key, d.bytes.slice(0));
      _sessStored.add(d.key);
    }
    await wsdb.set("ws_session",{ts:Date.now(),docs:docs.map(d=>({key:d.key,tool:d.tool,name:d.name,active:d.active}))});
    const keep=new Set(docs.map(d=>"ws_doc:"+d.key));
    for(const k of await wsdb.keys("ws_doc:"))if(!keep.has(k)){ await wsdb.del(k); _sessStored.delete(k.slice(7)); }
    _sessSig=sig;
  }catch(e){ log("session not kept:",e&&e.message||e); }
  finally{ _sessBusy=false; }
}
async function sessionBoot(t0){
  let sess=null; try{ sess=await wsdb.get("ws_session"); }catch(e){}
  const docs=(sess&&Array.isArray(sess.docs))?sess.docs:[];
  if(!docs.length||window.__MIU_NOSESSION){ _sessOn=true; return; }
  const w0=twin(t0);
  const names=docs.map(d=>String(d.name).replace(/\.pdf$/i,"")+(d.tool==="rfds"?"  (RFDS)":"  (Mark It Up)"));
  let when=""; try{ when=new Date(sess.ts).toLocaleString([],{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}); }catch(e){}
  let go="no";
  try{
    go=await w0.uiConfirm({title:"Recover your last session?",
      message:(docs.length===1?"This document was":docs.length+" documents were")+" open"+(when?" ("+when+")":"")+":\n• "+names.join("\n• ")+
        "\n\nThey reopen in the tools they were in, with the redlines saved in this browser.",
      buttons:[{id:"yes",label:"Recover",primary:true},{id:"no",label:"Start fresh"}]});
  }catch(e){ go="no"; }
  /* v1.130 — "Start fresh" no longer forgets the session: it stays in this browser and is offered again after the
     next refresh, until other documents are opened (they are then the last session) or Clear saved markings */
  if(go!=="yes"){ _sessOn=true; return; }
  let usedFirst=false, front=null, n=0;
  const order=new Map();
  for(const d of docs){
    const bytes=await wsdb.get("ws_doc:"+d.key); if(!bytes)continue;
    let dst=null;
    if(!usedFirst&&t0.tool===d.tool&&!docInfo(t0)){ dst=t0; usedFirst=true; }
    else { dst=claimSpare(d.tool); if(!dst){ dst=await newTab(d.tool); await dst.readyP; } }
    if(!dst||!dst.ready)continue;
    const w=twin(dst); if(!w)continue;
    try{ w.__miuAutoRecover=true; }catch(e){}
    await activate(dst.id);
    const open=(w.loadPdf&&w.loadPdf.__orig)||w.loadPdf;
    _routing=true;
    try{ await open.call(w,new w.File([bytes],d.name,{type:"application/pdf"})); n++; }
    catch(e){ log("session: could not reopen",d.name,e&&e.message||e); }
    finally{ _routing=false; }
    try{ dst._routeKey=d.name.replace(/\.pdf$/i,"")+"|"+bytes.byteLength; }catch(e){}
    setTimeout(()=>{ try{ w.__miuAutoRecover=false; }catch(e){} },10000);
    if(d.active)front=dst;
    order.set(dst,order.size);
  }
  /* the tabs stand in the order they stood in */
  try{ WS.tabs.sort((a,b)=>(order.has(a)?order.get(a):1e3)-(order.has(b)?order.get(b):1e3)); }catch(e){}
  if(!usedFirst&&!docInfo(t0)&&WS.tabs.length>1)dropTab(t0);
  if(front)await activate(front.id);
  renderTabs(true);
  try{ const w=twin(front||byId(WS.active)); w&&w.toast&&w.toast("Recovered "+n+" document"+(n===1?"":"s")+" from your last session"); }catch(e){}
  _sessOn=true; setTimeout(()=>sessionSync(true),3000);
}
/* v1.113 — KEYS PRESSED WHILE THE WORKSPACE ITSELF HAS FOCUS STILL REACH THE TOOL. Ced: "ctrl s is not
   working sometimes along with other shortcuts". Every shortcut lives in a tab, and a key goes to whatever
   has focus — after a tab is closed, or a click lands on the space around the frames, that is this page,
   where no shortcut exists (and Ctrl+S opened the browser's own "save page"). Such a key is handed to the
   tab in front, as the same key, and focus goes back to that tab. */
function wireKeys(){
  const fwd=type=>e=>{
    const t=byId(WS.active); if(!t||!t.ready)return;
    const w=twin(t), d=tdoc(t); if(!w||!d)return;
    if(typing(document.activeElement))return;
    let ev; try{ ev=new w.KeyboardEvent(type,{key:e.key,code:e.code,location:e.location,ctrlKey:e.ctrlKey,shiftKey:e.shiftKey,
      altKey:e.altKey,metaKey:e.metaKey,repeat:e.repeat,bubbles:true,cancelable:true,composed:true}); }catch(x){ return; }
    const tgt=(d.activeElement&&d.activeElement!==d.body)?d.activeElement:(d.body||d.documentElement);
    const passed=tgt.dispatchEvent(ev);
    if(!passed||((e.ctrlKey||e.metaKey)&&/^(s|e)$/i.test(String(e.key))))e.preventDefault();
    if(type==="keydown"){ try{ t.frame.focus(); w.focus(); }catch(x){} }
  };
  document.addEventListener("keydown",fwd("keydown"),true);
  document.addEventListener("keyup",fwd("keyup"),true);
}
async function start(){
  if(!window.__MIU_SHELL_HTML)return false;
  await miuPanelCss();
  WS.miuHtml=window.__MIU_SHELL_HTML
    .replace(/<script id="pk-(ws|rfds)"[^>]*>[^<]*<\/script>/g,"")
    .replace(/<head([^>]*)>/i,"<head$1><script>window.__MIU_CHILD=1<\/script>");
  window.__MIU_SHELL_HTML=null;
  const st=document.createElement("style"); st.id="wsShellCss"; st.textContent=SHELL_CSS; document.head.appendChild(st);
  claimIcon(); setTimeout(claimIcon,1200);
  const host=document.createElement("div"); host.id="wsHost"; document.body.appendChild(host); WS.host=host;
  let first="miu"; try{ if(localStorage.getItem(MODE_KEY)==="rfds"&&document.getElementById("pk-rfds"))first="rfds"; }catch(e){}
  let t=await newTab(first);
  let ok=await t.readyP;
  if(!ok&&first==="rfds"){ t.frame.remove(); WS.tabs=[]; t=await newTab("miu"); ok=await t.readyP; }
  if(!ok||!tdoc(t)){                       /* cannot reach into a frame here: stand down, boot as before */
    log("frames unavailable — running as a single Mark It Up");
    host.remove(); st.remove(); WS.tabs=[]; return false;
  }
  await activate(t.id,{instant:true,force:true});
  const h=document.documentElement; h.classList.remove("booting");
  setTimeout(()=>{ const b=document.getElementById("boot"); if(b)b.classList.add("gone"); },420);
  let rt=null;
  /* after a resize every tab re-lays its own ribbon on its own timers (colmax, row marks, page column):
     line up once they have settled, and once more a little later in case one of them was slow */
  let rt2=null;
  window.addEventListener("resize",()=>{ clearTimeout(rt); clearTimeout(rt2);
    rt=setTimeout(()=>{ alignAll(); renderTabs(true); },350);
    rt2=setTimeout(()=>{ alignAll(); renderTabs(true); },1100); });
  setInterval(()=>{ try{ autoRoute(); WS.tabs.concat(Object.values(WS.spare||{})).forEach(x=>{ if(x&&x.frame)bridgeHost(x.frame.contentWindow); }); }catch(e){} },600);
  /* v1.113 — keys from this page reach the tab in front; the last session is offered back and kept */
  wireKeys();
  sessionBoot(t);
  setInterval(()=>{ sessionSync(false); },2500);
  addEventListener("pagehide",()=>{ sessionSync(false); });
  document.addEventListener("visibilitychange",()=>{ if(document.visibilityState==="hidden")sessionSync(false); });
  /* v1.102 — once the first tab is up and idle, a spare of each tool is booted behind it */
  setTimeout(()=>{ warmSpare(t.tool==="rfds"?"miu":"rfds"); warmSpare(t.tool); },2500);
  /* v1.124 — the tick lays out only the tab in front (hidden tabs are laid out when you switch to them), and
     skips while the window is hidden: less work between your clicks */
  setInterval(()=>{ if(document.hidden)return; try{ renderTabs(false); const t=byId(WS.active); const d=t&&tdoc(t), b=d&&d.getElementById("modeTabs");
    if(b)placeStrip(d,b.dataset.left?+b.dataset.left:null); }catch(e){} },700);
  window.MIU_WS={tabs:()=>WS.tabs.map(t=>({id:t.id,tool:t.tool,ready:t.ready,active:t.id===WS.active,name:(docInfo(t)||{}).name||null,title:(docInfo(t)||{title:EMPTY[t.tool]}).title})),
    open:openTab,activate,close:closeTab,toggle:toggleTool,doc:id=>tdoc(byId(id)),win:id=>twin(byId(id)),active:()=>WS.active,
    /* v1.120 — the session's site / location / site ID, and the name a tab's export takes from them */
    nameFor:id=>{ try{ xaLearnNames(); return nameFor(id); }catch(e){ return null; } },
    /* v1.131 — a tool that re-fits its ribbon asks for the two ribbons to be lined up again */
    realign:(()=>{ let t=0; return ()=>{ clearTimeout(t); t=setTimeout(()=>{ try{ alignAll(); }catch(e){} },60); }; })(),
    forgetSession:async()=>{ try{ await wsdb.del("ws_session"); for(const k of await wsdb.keys("ws_doc:"))await wsdb.del(k); _sessStored.clear(); _sessSig=""; return true; }catch(e){ return false; } },
    naming:v=>{ if(v&&typeof v==="object")["site","loc","id"].forEach(k=>{ if(v[k]!=null)NAMING[k]=String(v[k]); }); return Object.assign({},NAMING); }};
  return true;
}
window.MIU_WS_START=start;
})();
