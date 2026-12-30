/* ===== Mark It Up v1.118 — redlines move between workspace tabs (both tools) =====
   Ced: "please make it possible to transfer redlines from one tab to another" — by copy and paste, and
   by dragging, in every combination: Mark It Up ↔ Mark It Up, RFDS ↔ RFDS, Mark It Up ↔ RFDS.

   Each tab is its own page with its own clipboard (`S.clip`), so a Ctrl+C in one tab meant nothing to the
   next. Now:

   · COPY / CUT anywhere also puts the marks on the WORKSPACE clipboard (the top page holds it), with the
     size of the page they came from.
   · PASTE in another tab takes the workspace clipboard when it is newer than that tab's own copy, and
     lands the marks under the pointer at their real size (a 34×22 sheet and a letter page do not stretch
     them). A Mark It Up cut is completed in the tab it came from at that moment, as it is within a tab.
   · DRAG a selection onto another tab's button in the strip, and the marks are copied into that tab on the
     same page, in the same place — the way to carry redlines onto a revised set. The source keeps its
     marks; the tab you dropped on comes to the front with the copies selected.

   Between the two tools, what each one can draw comes across: text (with its bold / italic / underline and
   font family), pictures, and plain straight lines. A Mark It Up shape, callout, measurement or COP stamp
   has nothing to become in the RFDS tool and an RFDS stamp is not Mark It Up's stamp — those stay behind,
   and the status line says how many. Outside the workspace (a tool opened on its own) this does nothing. */
;(function(){
  if(window.__miuXfer)return; window.__miuXfer=true;
  const TOOL=(typeof maCutCommit==="function")?"miu":"rfds";
  const RED="#fa3237";
  const WS=()=>{ try{ return (window.parent&&window.parent!==window&&window.parent.MIU_WS)||null; }catch(e){ return null; } };
  const TOP=()=>{ try{ return window.parent; }catch(e){ return null; } };
  const myId=()=>{ try{ return (window.frameElement&&window.frameElement.dataset.tab)||null; }catch(e){ return null; } };
  const tabTitle=id=>{ try{ const t=(WS().tabs()||[]).find(x=>x.id===id); return t?(t.title||t.name||id):id; }catch(e){ return id; } };
  const say=(m,bad)=>{ try{ setStatus(m,bad); }catch(e){} try{ toast(m); }catch(e){} };
  const clone=o=>JSON.parse(JSON.stringify(o));
  const pageWH=pi=>{ const P=(S.pages||[])[pi]||{}; return [P.w1||612,P.h1||792]; };
  let localTs=0, seenTs=0, pasteCount=0;

  /* ---------------- the workspace clipboard ---------------- */
  /* a text whose width follows its words has no width of its own (`nw`) — the tool it goes to may need
     one, so the width it is drawn at here travels with it */
  function drawnW(a){
    try{
      const d=[...document.querySelectorAll('.anno[data-id="'+a.id+'"]')].find(n=>!n.classList.contains("miu-selmirror"));
      const pg=d&&d.closest(".page"); if(!d||!pg||!pg.offsetWidth)return null;
      return d.offsetWidth/pg.offsetWidth;
    }catch(e){ return null; }
  }
  function payloadOf(annos,lines,cut){
    const sizes={};
    annos=annos.map(a=>{ const o=clone(a); if(!(o.nw>0)&&o.kind!=="img"){ const w=drawnW(a); if(w>0){ o._wN=w; o._srcW=pageWH(a.page)[0]; } } return o; });
    annos.concat(lines).forEach(m=>{ if(m&&m.page!=null&&!sizes[m.page])sizes[m.page]=pageWH(m.page); });
    return {from:myId(),tool:TOOL,ts:Date.now(),cut:!!cut,sizes,a:clone(annos),l:clone(lines)};
  }
  function publish(cut){
    const top=TOP(); if(!top||!WS()||!S.clip)return;
    const a=TOOL==="miu"?(S.clip.a||[]):(Array.isArray(S.clip)?S.clip:[]);
    const l=TOOL==="miu"?(S.clip.l||[]):[];
    if(!a.length&&!l.length)return;
    if(TOOL==="miu"&&S.clip.page!=null){ a.forEach(x=>{ if(x.page==null)x.page=S.clip.page; }); l.forEach(x=>{ if(x.page==null)x.page=S.clip.page; }); }
    const p=payloadOf(a,l,cut&&TOOL==="miu");
    try{ top.__miuWsClip=p; }catch(e){ return; }
    localTs=p.ts; pasteCount=0;
  }
  if(typeof copySelectedAnnos==="function"){
    const copy0=copySelectedAnnos;
    copySelectedAnnos=function(cut){ const r=copy0.apply(this,arguments); if(r){ try{ publish(cut); }catch(e){} } return r; };
  }
  /* the workspace clipboard, when it is another tab's and newer than anything copied here */
  function foreignClip(){
    if(!WS())return null;
    let c=null; try{ c=TOP().__miuWsClip; }catch(e){ return null; }
    if(!c||c.from===myId()||!(c.ts>localTs))return null;
    if(!((c.a&&c.a.length)||(c.l&&c.l.length)))return null;
    return c;
  }

  /* ---------------- converting a mark for this tool ---------------- */
  const MIU_FAMS=["times","arial","courier"];
  function famOf(font){ const f=String(font||"arial"); return MIU_FAMS.find(k=>f.indexOf(k)===0)||"arial"; }
  function convA(src,fromTool){
    const a=clone(src);
    if(fromTool==="miu"&&TOOL==="rfds"){
      if(a.copRole||a.shape||(a.kind&&a.kind!=="img"))return null;
      if(a.kind!=="img"){
        const f=String(a.font||"arial");
        a.ffam=famOf(f); a.bold=/bold/.test(f); a.ital=/ital/.test(f);
      }
    } else if(fromTool==="rfds"&&TOOL==="miu"){
      if(a.kind==="stamp")return null;
      if(a.kind!=="img"){
        const fam=a.ffam||"times", b=!!a.bold, i=!!a.ital;
        const key=fam+(b&&i?"bolditalic":(b?"bold":(i?"ital":"")));
        a.font=(typeof MARK_FONTS!=="undefined"&&MARK_FONTS[key])?key:fam;
        if(!a.col)a.col=RED;
      }
    }
    /* a text that sized itself to its words stays on one line, with a few points to spare for the
       other tool's own padding */
    if(TOOL==="rfds"&&!(a.nw>0)&&a._wN>0){ a.nw=a._wN+6/((a.page!=null&&a._srcW)||612); a.manualW=true; a.nowrap=true; a.wrap=false; }
    delete a._srcW;
    delete a._wN;
    /* an Analyze redline is the TARGET document's analysis only when its own Apply put it there */
    a.fromAnalyze=undefined; a.cx0=undefined; a.cy0=undefined;
    return a;
  }
  function convL(src,fromTool){
    const l=clone(src);
    if(TOOL==="rfds"||fromTool==="rfds"){
      /* the RFDS tool draws one kind of line: a straight red stroke */
      if(l.pts&&l.pts.length>2)return null;
      if(l.coFor!=null||l.dimFor!=null||l.closed)return null;
      if(TOOL==="rfds")return {page:l.page,x1:l.x1,y1:l.y1,x2:l.x2,y2:l.y2,group:l.group};
      if(!l.col)l.col=RED;
    }
    l.fromAnalyze=undefined;
    return l;
  }
  /* keep a set of marks at its physical size on a page of another size, around (ox,oy), and move that
     corner to (tx,ty) */
  function place(A,L,kx,ky,ox,oy,tx,ty){
    const fx=v=>tx+(v-ox)*kx, fy=v=>ty+(v-oy)*ky, scaled=Math.abs(kx-1)>1e-6||Math.abs(ky-1)>1e-6;
    A.forEach(o=>{
      o.nx=fx(o.nx||0); o.ny=fy(o.ny||0);
      if(o.nw!=null)o.nw*=kx; if(o.cw!=null)o.cw*=kx;
      ["tx0","cellL","cellR"].forEach(k=>{ if(o[k]!=null)o[k]=fx(o[k]); });
      ["nh","lineNh","minNh"].forEach(k=>{ if(o[k]!=null)o[k]*=ky; });
      if(o.dimOff)o.dimOff=[(o.dimOff[0]||0)*kx,(o.dimOff[1]||0)*ky];
      if(scaled){ o.onCell=false; o.fullcell=false; }
    });
    L.forEach(l=>{
      if(l.pts&&l.pts.length)l.pts=l.pts.map(p=>[fx(p[0]),fy(p[1])]);
      l.x1=fx(l.x1); l.y1=fy(l.y1); l.x2=fx(l.x2); l.y2=fy(l.y2);
    });
  }
  function bounds(A,L){
    const xs=[],ys=[];
    A.forEach(a=>{ xs.push(a.nx||0); ys.push(a.ny||0); });
    L.forEach(l=>{ const P=(l.pts&&l.pts.length)?l.pts:[[l.x1,l.y1],[l.x2,l.y2]]; P.forEach(p=>{ xs.push(p[0]); ys.push(p[1]); }); });
    return xs.length?[Math.min(...xs),Math.min(...ys)]:[0,0];
  }

  /* ---------------- putting marks into this tab ----------------
     at = {page, nx, ny}: the whole set's top-left goes there (a paste).
     at = null: every mark keeps its page and place (a drop), on this document's page of that number,
     or the page in view when this document has fewer pages. */
  function receive(p,at){
    if(!S.doc||!S.pages||!S.pages.length){ say("Open a PDF in this tab first, then bring the redlines across.",true); return {n:0,left:0}; }
    const from=p.tool;
    let left=0;
    const A=[],L=[];
    (p.a||[]).forEach(s=>{ const a=convA(s,from); if(a)A.push(a); else left++; });
    (p.l||[]).forEach(s=>{ const l=convL(s,from); if(l)L.push(l); else left++; });
    if(!A.length&&!L.length){ say("Nothing to bring across — "+(left===1?"that mark is":"those marks are")+" not something "+(TOOL==="rfds"?"the RFDS tool":"Mark It Up")+" can draw.",true); return {n:0,left}; }
    const here=(typeof currentPageIdx==="function")?currentPageIdx():0;
    /* group by the page each came from; each group lands on one page here */
    const groups=new Map();
    A.forEach(a=>{ const k=a.page==null?-1:a.page; if(!groups.has(k))groups.set(k,{A:[],L:[]}); groups.get(k).A.push(a); });
    L.forEach(l=>{ const k=l.page==null?-1:l.page; if(!groups.has(k))groups.set(k,{A:[],L:[]}); groups.get(k).L.push(l); });
    let first=true;
    groups.forEach((g,srcPi)=>{
      const sz=(p.sizes&&p.sizes[srcPi])||[612,792];
      const target=at?at.page:((srcPi>=0&&srcPi<S.pages.length)?srcPi:here);
      const [tw,th]=pageWH(target);
      const [ox,oy]=bounds(g.A,g.L);
      let tx=ox, ty=oy;
      if(at){ tx=at.nx; ty=at.ny;
        if(!first){ /* further pages of a paste keep their offset from the first */ }
      }
      place(g.A,g.L,sz[0]/tw,sz[1]/th,ox,oy,tx,ty);
      g.A.forEach(a=>a.page=target); g.L.forEach(l=>l.page=target);
      first=false;
    });
    try{ pushHistory(); }catch(e){}
    let _hb=false; try{ if(typeof _histBatch!=="undefined"){ _histBatch++; _hb=true; } }catch(e){}
    const ids=[],lids=[],comap={},gmap={};
    try{
      try{ clearMulti(); }catch(e){} S.sel=null; S.selLine=null;
      A.forEach(src=>{
        const a=Object.assign(_cleanA(src),{id:seq++,page:src.page});
        if(src.group!=null){ if(gmap[src.group]==null)gmap[src.group]=seq++; a.group=gmap[src.group]; }
        if(src.id!=null)comap[src.id]=a.id;
        try{ if(typeof topZ==="function")topZ(a); }catch(e){}
        S.annos.push(a); ids.push(a.id);
      });
      L.forEach(src=>{
        const l=Object.assign(_cleanL(src),{id:seq++,page:src.page});
        if(src.group!=null){ if(gmap[src.group]==null)gmap[src.group]=seq++; l.group=gmap[src.group]; }
        if(src.coFor!=null)l.coFor=(comap[src.coFor]!=null?comap[src.coFor]:undefined);
        if(src.dimFor!=null)l.dimFor=(comap[src.dimFor]!=null?comap[src.dimFor]:undefined);
        S.lines.push(l); lids.push(l.id);
      });
    } finally { if(_hb)_histBatch--; }
    try{ if(TOOL==="miu"&&S.mode!=="select")setMode("select"); }catch(e){}
    try{ layoutAnnos(); }catch(e){} try{ drawAllLines(); }catch(e){}
    try{ updateRail(); }catch(e){} try{ updateCount(); }catch(e){}
    if(ids.length===1&&!lids.length){ try{ selectAnno(ids[0]); }catch(e){} }
    else if(lids.length===1&&!ids.length){ try{ selectLine(lids[0]); }catch(e){} }
    else { ids.forEach(id=>S.selMulti.add(id)); lids.forEach(id=>S.selMultiL&&S.selMultiL.add(id)); try{ paintMulti(); }catch(e){} }
    try{ autosave(); }catch(e){}
    return {n:ids.length+lids.length,left,page:(A[0]||L[0]).page,note:leftNote(left)};
  }
  window._miuXferReceive=receive;
  window._miuSay=(m,bad)=>say(m,bad);
  /* the other half of a Mark It Up cut that was pasted in another tab */
  window._miuXferCutDone=function(){
    if(typeof maCutPending!=="function"||!maCutPending())return false;
    try{ pushHistory(); }catch(e){}
    maCutCommit();
    try{ layoutAnnos(); drawAllLines(); updateRail(); updateCount(); autosave(); }catch(e){}
    return true;
  };
  const plural=(n,w)=>n+" "+w+(n===1?"":"s");
  const leftNote=n=>n?(" "+plural(n,"mark")+" stayed behind — "+(TOOL==="rfds"?"the RFDS tool has no shapes, callouts, measurements or Mark It Up stamps":"an RFDS stamp is not Mark It Up's stamp")+"."):"";

  /* ---------------- paste ---------------- */
  function pasteForeign(c){
    const ptr=(typeof _ptr!=="undefined")?_ptr:{x:innerWidth/2,y:innerHeight/2};
    const pg=(typeof pageAtPoint==="function"&&pageAtPoint(ptr.x,ptr.y))||document.querySelector('.page[data-idx="'+((typeof currentPageIdx==="function")?currentPageIdx():0)+'"]');
    if(!pg){ say("Scroll a page into view, then paste.",true); return; }
    const r=pg.getBoundingClientRect();
    const pi=+pg.dataset.idx, [w]=pageWH(pi);
    const step=pasteCount*(12/w);
    const at={page:pi,nx:Math.min(Math.max((ptr.x-r.left)/pg.offsetWidth,0),1)+step,ny:Math.min(Math.max((ptr.y-r.top)/pg.offsetHeight,0),1)+step};
    if(c.ts!==seenTs){ pasteCount=0; at.nx-=step; at.ny-=step; }
    const res=receive(c,at);
    if(!res.n)return;
    pasteCount++; seenTs=c.ts;
    let moved=false;
    if(c.cut){ try{ const sw=WS().win(c.from); if(sw&&sw._miuXferCutDone)moved=sw._miuXferCutDone(); }catch(e){} try{ c.cut=false; }catch(e){} }
    say((moved?"Moved ":"Pasted ")+plural(res.n,"mark")+" from "+tabTitle(c.from)+" — selected, so drag them anywhere from here."+res.note);
  }
  let _armed=null;
  const isV=e=>(e.ctrlKey||e.metaKey)&&!e.altKey&&String(e.key).toLowerCase()==="v";
  const typingHere=()=>{ const ae=document.activeElement;
    return !!(ae&&(ae.tagName==="INPUT"||ae.tagName==="TEXTAREA"||ae.isContentEditable||(ae.classList&&ae.classList.contains("ed")))); };
  /* Ctrl+V: the keydown must not be cancelled, or the browser never makes a paste event and a picture on
     the system clipboard could not be pasted (6hf). The tool's own keydown is kept from pasting its older
     clipboard; the paste event decides, with a fallback for when none arrives. */
  window.addEventListener("keydown",e=>{
    if(!isV(e)||typingHere())return;
    const c=foreignClip(); if(!c)return;
    e.stopImmediatePropagation();
    clearTimeout(_armed);
    _armed=setTimeout(()=>{ _armed=null; const c2=foreignClip(); if(c2)pasteForeign(c2); },150);
  },true);
  window.addEventListener("paste",e=>{
    if(typingHere())return;
    const c=foreignClip(); if(!c){ clearTimeout(_armed); _armed=null; return; }
    const dt=e.clipboardData;
    const img=dt&&[...(dt.items||[])].some(x=>x.kind==="file"&&/^image\//.test(x.type));
    clearTimeout(_armed); _armed=null;
    if(img)return;                                   /* a picture: the tool's own paste handles it */
    e.preventDefault(); e.stopImmediatePropagation();
    pasteForeign(c);
  },true);

  /* ---------------- drag onto another tab ---------------- */
  const st=document.createElement("style");
  st.textContent="#modeTabs .mtab.miu-xfer-on{outline:2px dashed #3d7bfd;outline-offset:2px;transform:translateY(-2px) scale(1.06)}"+
    "#miuXferTip{position:fixed;z-index:2147483600;pointer-events:none;padding:5px 10px;border-radius:999px;background:#3d7bfd;color:#fff;"+
    "font:600 12px/1.2 system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.28);white-space:nowrap}";
  (document.head||document.documentElement).appendChild(st);
  let g=null;
  const tabAt=(x,y)=>{
    const me=myId();
    for(const el of document.elementsFromPoint(x,y)){
      const b=el.closest&&el.closest("#modeTabs .mtab[data-tab]:not(.mplus)");
      if(b)return (b.dataset.tab!==me)?b:null;
    }
    return null;
  };
  function hover(b,x,y,n){
    document.querySelectorAll("#modeTabs .mtab.miu-xfer-on").forEach(t=>{ if(t!==b)t.classList.remove("miu-xfer-on"); });
    let tip=document.getElementById("miuXferTip");
    if(!b){ if(tip)tip.remove(); return; }
    b.classList.add("miu-xfer-on");
    if(!tip){ tip=document.createElement("div"); tip.id="miuXferTip"; document.body.appendChild(tip); }
    tip.textContent="Copy "+(n?plural(n,"redline"):"the selection")+" to "+tabTitle(b.dataset.tab);
    tip.style.left=(x+14)+"px"; tip.style.top=(y-34)+"px";
  }
  const selCount=()=>(S.selMulti?S.selMulti.size:0)+(S.selMultiL?S.selMultiL.size:0)||((S.sel!=null?1:0)+(S.selLine!=null?1:0));
  window.addEventListener("pointerdown",e=>{
    g=null;
    if(e.button!==0||!WS())return;
    const t=e.target; if(!t||!t.closest||t.closest("#modeTabs"))return;
    if(!t.closest(".page,.miu-gframe"))return;
    try{ g={pre:snapshot(),over:null}; }catch(err){ g=null; }
  },true);
  window.addEventListener("pointermove",e=>{
    if(!g)return;
    if(!(e.buttons&1)){ g=null; hover(null); return; }
    const b=tabAt(e.clientX,e.clientY);
    g.over=b?b.dataset.tab:null;
    hover(b,e.clientX,e.clientY,selCount());
  },true);
  window.addEventListener("pointerup",e=>{
    if(!g)return;
    const s=g; g=null;
    const b=tabAt(e.clientX,e.clientY); hover(null);
    const to=b?b.dataset.tab:s.over;
    if(!to)return;
    /* after the tool has finished its own drag */
    setTimeout(()=>dropOn(s,to),40);
  },true);
  function dropOn(s,to){
    let pre; try{ pre=JSON.parse(s.pre); }catch(e){ return; }
    const was=new Map((pre.annos||[]).map(a=>[a.id,a])), wasL=new Map((pre.lines||[]).map(l=>[l.id,l]));
    const movedA=S.annos.filter(a=>{ const o=was.get(a.id); return o&&(Math.abs((o.nx||0)-(a.nx||0))>1e-6||Math.abs((o.ny||0)-(a.ny||0))>1e-6||o.page!==a.page); });
    const movedL=S.lines.filter(l=>{ const o=wasL.get(l.id); return o&&(Math.abs(o.x1-l.x1)>1e-6||Math.abs(o.y1-l.y1)>1e-6||o.page!==l.page); });
    if(!movedA.length&&!movedL.length)return;            /* the pointer wandered there; nothing was carried */
    const A=movedA.map(a=>was.get(a.id)), L=movedL.map(l=>wasL.get(l.id));
    /* the marks go back where they were, and the drag leaves no step in the history */
    try{ restore(s.pre); }catch(e){}
    try{ if(S.history.length&&S.history[S.history.length-1]===s.pre)S.history.pop(); updateUndoUI(); }catch(e){}
    let w=null; try{ w=WS().win(to); }catch(e){}
    if(!w||typeof w._miuXferReceive!=="function"){ say("That tab is not ready yet — try again in a moment.",true); return; }
    const res=w._miuXferReceive(payloadOf(A,L,false),null);
    if(!res||!res.n)return;
    try{ WS().activate(to); }catch(e){}
    const msg="Copied "+plural(res.n,"redline")+" from "+tabTitle(myId())+" onto page "+((res.page||0)+1)+"."+(res.note||"");
    try{ w._miuSay(msg); }catch(e){}
    try{ if(typeof w.scrollToPage==="function")w.scrollToPage(res.page); else { const el=w.document.querySelector('.page[data-idx="'+res.page+'"]'); if(el)el.scrollIntoView({block:"center"}); } }catch(e){}
  }
})();

/* ===== v1.119 — what the workspace's "Export all" review asks of each tab =====
   The review walks every open document's REDLINED pages — a page whose only marks are the COP stamp is not
   one — and then exports each document with its own Export. The workspace cannot see a tool's state, so
   each tool answers here. */
;(function(){
  const isStamp=a=>!!(a&&(a.kind==="stamp"||a.copRole||a.st));
  window._miuReview={
    pages(){
      const set=new Set();
      try{
        (S.annos||[]).forEach(a=>{ if(a&&a.page!=null&&!isStamp(a))set.add(a.page); });
        (S.lines||[]).forEach(l=>{ if(l&&l.page!=null)set.add(l.page); });
      }catch(e){}
      return [...set].filter(p=>p>=0&&p<((S.pages||[]).length)).sort((a,b)=>a-b);
    },
    marksOn(pi){
      try{ return (S.annos||[]).filter(a=>a&&a.page===pi&&!isStamp(a)).length+(S.lines||[]).filter(l=>l&&l.page===pi).length; }catch(e){ return 0; }
    },
    pageCount(){ return (S.pages||[]).length; },
    /* v1.122 — a fingerprint of the page's redlines, so a check can tell when the page was edited after it */
    pageSig(pi){
      try{
        const r=v=>+(+v||0).toFixed(4);
        const a=(S.annos||[]).filter(x=>x&&x.page===pi&&!isStamp(x)).map(x=>[x.id,r(x.nx),r(x.ny),r(x.nw),r(x.nh),String(x.text||""),x.kind||"",x.col||"",x.size||"",x.src?String(x.src).length:0]);
        const l=(S.lines||[]).filter(x=>x&&x.page===pi).map(x=>[x.id,r(x.x1),r(x.y1),r(x.x2),r(x.y2),x.col||""]);
        return JSON.stringify([a,l]);
      }catch(e){ return ""; }
    },
    fileName(){ try{ return String(S.name||""); }catch(e){ return ""; } },
    /* v1.122 — what an RFDS prints about its site (Ced: "get the details of site name, location name, and fa
       code from rfds if possible. it's not site id, it is fa code"): ATOLL Site Name, Location Name and
       FA Code, from the Site Details the analysis read, or straight off the first pages' header row. */
    siteInfo(){
      if(typeof maCutCommit==="function")return null;           /* Mark It Up has no such block */
      try{
        const A=S.analysis, got=l=>{ const r=((A&&A.siteDetails)||[]).find(x=>String(x.label).trim().toLowerCase()===l.toLowerCase()); return r?String(r.value==null?"":r.value).trim():""; };
        let out={site:got("ATOLL Site Name"),loc:got("Location Name"),fa:got("FA Code")};
        for(const pi of [0,1]){
          if(out.site&&out.loc&&out.fa)break;
          const P=(S.pages||[])[pi]; if(!P||!P.items)continue;
          const its=P.items.filter(t=>String(t.str).trim());
          const val=lbl=>{ const h=its.find(t=>String(t.str).trim().toLowerCase()===lbl.toLowerCase()); if(!h)return "";
            const x0=h.nx-0.012, x1=h.nx+Math.max(h.nw||0,0.06);
            const c=its.filter(t=>t!==h&&t.ny>h.ny+0.004&&t.ny<h.ny+0.07&&t.nx>=x0&&t.nx<=x1).sort((a,b)=>a.ny-b.ny||a.nx-b.nx);
            const v=c.length?String(c[0].str).trim():""; return /^[-‐–—]+$/.test(v)?"":v; };
          out={site:out.site||val("ATOLL Site Name"),loc:out.loc||val("Location Name"),fa:out.fa||val("FA Code")};
        }
        return out;
      }catch(e){ return null; }
    },
    siteField(){ const f=document.getElementById("s_site"); return f?String(f.value||"").trim():""; },
    kind(){ try{ return (typeof miuDocKind==="function")?(miuDocKind()||""):"RFDS"; }catch(e){ return ""; } },
    go(pi){
      try{ gotoPageInstant(pi); }catch(e){ const p=document.querySelector('.page[data-idx="'+pi+'"]'); if(p)p.scrollIntoView({block:"start"}); }
      document.querySelectorAll(".page.miu-xa-cur").forEach(p=>p.classList.remove("miu-xa-cur"));
      if(pi!=null){ const p=document.querySelector('.page[data-idx="'+pi+'"]'); if(p)p.classList.add("miu-xa-cur"); }
    },
    clear(){ document.querySelectorAll(".page.miu-xa-cur").forEach(p=>p.classList.remove("miu-xa-cur")); },
    /* the tool's own Export; its status line says whether the file went out. With `capture`, the finished
       PDF is handed back instead of being saved (Export all puts every file in one zip). */
    async exportNow(capture){
      const st=document.getElementById("status");
      let got=null;
      if(capture)window.__miuCapture=(n,b)=>{ got={name:n,blob:b}; };
      try{ await exportPdf(); }catch(e){ return {ok:false,msg:String(e&&e.message||e)}; }
      finally{ window.__miuCapture=null; }
      const bad=!!(st&&st.classList.contains("err"));
      return {ok:!bad&&(!capture||!!got),msg:st?st.textContent:"",file:got};
    }
  };
})();

/* ===== v1.120 — one name for every file of a site, and Export all's zip =====
   Ced: "ask for site name, location name, site id and the name should be like this: 'KSL05195 - ISABELLA MO -
   14563592 - ' then PM201 Redlined RFDS for rfds, DE128 As-Built Stamped Redlined Mount Design for mount
   analysis, and AE202 Redlined Final Construction Drawings for construction drawings". The workspace keeps
   those three for the session; once they are known, every export from a tab — on its own or in Export all —
   is named from them. Export all takes the file here instead of saving it, and zips them. */
;(function(){
  if(typeof deliverFile!=="function")return;
  const d0=deliverFile;
  window._miuDeliverRaw=(n,b)=>d0(n,b);
  deliverFile=async function(name,blob){
    let nm=name;
    try{
      const ws=window.parent&&window.parent!==window&&window.parent.MIU_WS;
      const id=window.frameElement&&window.frameElement.dataset.tab;
      const want=ws&&typeof ws.nameFor==="function"&&ws.nameFor(id);
      if(want)nm=want+".pdf";
    }catch(e){}
    if(window.__miuCapture){ try{ window.__miuCapture(nm,blob); }catch(e){} return "captured"; }
    return d0.call(this,nm,blob);
  };
})();

/* ===== v1.121 — the banner's "Export name" says the name the file will actually take ===== */
;(function(){
  const wsName=()=>{ try{ const ws=window.parent&&window.parent!==window&&window.parent.MIU_WS; const id=window.frameElement&&window.frameElement.dataset.tab;
    return ws&&typeof ws.nameFor==="function"?ws.nameFor(id):null; }catch(e){ return null; } };
  const show=()=>{ const n=wsName(), f=document.getElementById("detectFname"); if(!n||!f)return;
    const esc=s=>String(s).replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]));
    const h="Export name: <b>"+esc(n)+".pdf</b>"; if(f.innerHTML!==h)f.innerHTML=h; };
  if(typeof updateFnamePreview==="function"){
    const u0=updateFnamePreview;
    updateFnamePreview=function(){ const r=u0.apply(this,arguments); try{ show(); }catch(e){} return r; };
  }
  window._miuRefreshName=function(){ try{ updateFnamePreview(); }catch(e){ try{ show(); }catch(_){} } };
})();

/* v1.130 — Ced: "even if the prompt was no, always ask to recover last edits unless the user explicitly used clear
   saved markings". Two halves, both in each tool:
   · an EMPTY set is never saved over a saved set that has redlines — answering "Start fresh" (or opening the PDF
     and not touching it) leaves the last edits in this browser, so they are offered again next time;
   · Clear saved markings is the one way to forget them, and it now forgets the workspace's last session too. */
(function(){
  try{
    if(typeof autosave==="function"&&typeof saveKey==="function"&&typeof store!=="undefined"&&typeof _lsUnpack==="function"){
      const a0=autosave;
      autosave=function(){
        const me=this, args=arguments;
        try{
          if(S&&S.doc&&!(S.annos||[]).length&&!(S.lines||[]).length){
            const k=saveKey();
            (async()=>{
              let keep=false;
              try{ const raw=await store.get(k); if(raw){ const o=await _lsUnpack(raw); keep=!!(o&&(((o.annos||[]).length)||((o.lines||[]).length))); } }catch(e){}
              if(keep){ try{ LOG("Autosave: nothing on screen — the redlines saved for this PDF are kept, so they are offered again"); }catch(e){} return; }
              a0.apply(me,args);
            })();
            return;
          }
        }catch(e){}
        return a0.apply(this,arguments);
      };
    }
    if(typeof clearSavedMarkings==="function"){
      const c0=clearSavedMarkings;
      clearSavedMarkings=async function(){
        const r=await c0.apply(this,arguments);
        try{
          const left=(typeof savedMarkingKeys==="function")?await savedMarkingKeys():null;
          if(left&&!left.length&&window.parent&&window.parent!==window&&window.parent.MIU_WS&&window.parent.MIU_WS.forgetSession)
            await window.parent.MIU_WS.forgetSession();
        }catch(e){}
        return r;
      };
      const b=document.getElementById("cacheBtn"); if(b)b.onclick=()=>clearSavedMarkings();
    }
  }catch(e){}
})();

/* v1.131 — Ced: "the ribbon is acting up most of the time. when in expanded mode, make sure all icons fit in 2 rows".
   Two causes. Only FIND and VIEW were fitted to two rows; every other group was capped at a fixed column count,
   so a group that grew (five tools under My tools) went to three rows, the line overflowed and VIEW wrapped to a
   line of its own. And the fit was measured before the interface's font had swapped in, so VIEW was sized for the
   wrong text and spilled. Now every group of the expanded top ribbon takes the narrowest width that keeps it to
   two rows, and the fit runs again when the fonts finish loading and when a group's contents change. */
(function(){
  try{
    if(typeof fitGroupRows!=="function")return;
    const side=()=>{ try{ return (typeof RIBBON_SIDE==="function")?!!RIBBON_SIDE():document.body.classList.contains("ribbonright"); }catch(e){ return false; } };
    fitGroupRows=function(){
      const tb=document.getElementById("toolbar"); if(!tb)return;
      let changed=false;
      const on=!side()&&document.body.classList.contains("colmax");
      tb.querySelectorAll(".grp").forEach(g=>{
        const gw=g.querySelector(":scope > .grow"); if(!gw)return;
        if(!on){ if(gw.dataset.miuFit||g.hasAttribute("data-maxrows")){ if(gw.style.maxWidth)changed=true; gw.style.removeProperty("max-width"); delete gw.dataset.miuFit; } return; }
        if(!(g.getBoundingClientRect().width>0))return;
        const want=Math.max(1,parseInt(g.getAttribute("data-maxrows"),10)||2);
        const cs=getComputedStyle(gw), gap=parseFloat(cs.columnGap||cs.gap)||6;
        const ws=[...gw.children].map(c=>c.getBoundingClientRect().width).filter(w=>w>0).map(w=>Math.ceil(w));
        if(!ws.length)return;
        const rowsAt=w=>{ let rows=1,cur=0; for(const x of ws){ const add=cur?cur+gap+x:x; if(add>w+0.5&&cur){ rows++; cur=x; } else cur=add; } return rows; };
        let lo=Math.max.apply(null,ws), hi=ws.reduce((a,b)=>a+b,0)+gap*(ws.length-1), best=hi;
        while(lo<=hi){ const mid=Math.floor((lo+hi)/2); if(rowsAt(mid)<=want){ best=mid; hi=mid-1; } else lo=mid+1; }
        const v=Math.ceil(best)+"px"; if(gw.style.maxWidth!==v){ gw.style.maxWidth=v; changed=true; } gw.dataset.miuFit="1";
      });
      /* the workspace lines the two tools' ribbons up; a re-fit after that has to be followed by a new line-up */
      if(changed){ try{ const W=window.parent; if(W&&W!==window&&W.MIU_WS&&W.MIU_WS.realign)W.MIU_WS.realign(); }catch(e){} }
    };
    const again=()=>{ try{ (typeof markRibbonRowsSoon==="function")?markRibbonRowsSoon():fitGroupRows(); }catch(e){} };
    try{ if(document.fonts){ document.fonts.ready.then(again); document.fonts.addEventListener("loadingdone",again); } }catch(e){}
    try{ const tb=document.getElementById("toolbar");
      if(tb&&window.MutationObserver){ let q=0; new MutationObserver(recs=>{
          /* the workspace's alignment seats (.mode-ph / .mode-spacer) and its inline sizing are not content changes:
             reacting to them re-fitted the groups after the two tools had been lined up */
          const mine=n=>n.nodeType!==1||(n.classList&&(n.classList.contains("mode-ph")||n.classList.contains("mode-spacer")));
          if(!recs.some(r=>(r.type==="childList"&&[...r.addedNodes,...r.removedNodes].some(n=>!mine(n)))||r.attributeName==="hidden"))return;
          if(q)return; q=requestAnimationFrame(()=>{ q=0; again(); }); })
        .observe(tb,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]}); } }catch(e){}
    setTimeout(again,0); setTimeout(again,800);
  }catch(e){}
})();

/* v1.131 — Ced: "ctrl a is not working on some ui especially on boxes input on top". The tool sends Ctrl+A to the
   page (select every mark) unless the caret is in a mark or in two panels, so in the site / location / FA code
   boxes, Find and the rest it took the caret out of the box and selected marks instead. In any text box Ctrl+A now
   selects that box's text, as everywhere else on a computer. */
(function(){
  const TEXTY=/^(text|search|number|email|url|tel|password|)$/i;
  const isField=t=>!!t&&((t.tagName==="INPUT"&&TEXTY.test(t.type||""))||t.tagName==="TEXTAREA"||(t.isContentEditable&&!(t.closest&&t.closest(".anno"))));
  window.addEventListener("keydown",e=>{
    if(!(e.ctrlKey||e.metaKey)||e.shiftKey||e.altKey||String(e.key).toLowerCase()!=="a")return;
    const t=document.activeElement;
    if(!isField(t))return;
    e.stopImmediatePropagation();
    try{ if(t.select&&t.type!=="number")t.select(); }catch(_){}
  },true);
})();

/* v1.132 — Ced: "the user should be able to make the photo (black or red points) change color even if it was just
   an inserted photo". Only a snapshot taken as a redline re-inked itself when its colour changed. An inserted
   picture now does too, but only its INK: the near-black and red points (and points already in its previous ink
   colour) take the new colour; everything else in the picture is left as it was, so a photograph does not turn
   into a block of colour. It happens when the picture's colour is changed, never on its own. */
(function(){
  if(typeof skSyncSnapshotTint!=="function"||typeof skRgb!=="function")return;
  const near=(r,g,b,c)=>c&&Math.abs(r-c[0])<48&&Math.abs(g-c[1])<48&&Math.abs(b-c[2])<48;
  /* v1.135 — Ced: "changing colors, change all the colors present except white": every colour in the picture
     takes the new one; only white (and near-white) is left as it is */
  const isInk=(r,g,b)=>!(r>230&&g>230&&b>230);
  let busy=false;
  function inkSync(){
    if(busy)return;
    const want=[];
    (S.annos||[]).forEach(a=>{
      if(a.kind!=="img"||a.maKind==="snapshot"||!a.src)return;
      if(a._inkCol===undefined){ a._inkCol=a.col||null; return; }
      if(a.col&&a.col!==a._inkCol)want.push(a);
    });
    if(!want.length)return;
    busy=true; let left=want.length;
    const done=()=>{ if(--left<=0){ busy=false; try{ layoutAnnos(); }catch(e){} try{ autosave(); }catch(e){} } };
    want.forEach(a=>{
      const col=a.col, prev=a._inkCol?skRgb(a._inkCol):null, to=skRgb(col);
      const im=new Image();
      im.onload=()=>{
        try{
          const c=document.createElement("canvas"); c.width=im.naturalWidth; c.height=im.naturalHeight;
          const g=c.getContext("2d"); g.drawImage(im,0,0);
          const D=g.getImageData(0,0,c.width,c.height), d=D.data; let n=0;
          for(let k=0;k<d.length;k+=4){ if(!d[k+3])continue; if(isInk(d[k],d[k+1],d[k+2],prev)){ d[k]=to[0]; d[k+1]=to[1]; d[k+2]=to[2]; n++; } }
          g.putImageData(D,0,0);
          const url=c.toDataURL("image/png");
          if(a.picRaw){ a.picRaw=url; a._frKey=null; } else a.src=url;
          a._inkCol=col;
          try{ LOG("Picture re-inked: "+n+" ink point(s) now "+col); }catch(e){}
        }catch(e){ a._inkCol=col; }
        done();
      };
      im.onerror=()=>{ a._inkCol=col; done(); };
      im.src=a.picRaw||((typeof maPicUnframed==="function")?maPicUnframed(a):a.src);
    });
  }
  const s0=skSyncSnapshotTint;
  skSyncSnapshotTint=function(){ const r=s0.apply(this,arguments); try{ inkSync(); }catch(e){} return r; };
  window._miuInkSync=inkSync;
})();
