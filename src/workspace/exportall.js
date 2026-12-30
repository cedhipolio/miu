/* =====================================================================================================
   v1.119 — EXPORT ALL, WITH A LOOK AT EVERY REDLINED PAGE FIRST.
   Ced: "when multiple files are added, add an export all button, when export all is clicked, it should have
   a prompt to check all tab's redlined pages before saving, then have a save button that will save all
   exports. the prompt for export all should be tabs as well of each document (rfds, cds, mount analysis
   and/or structural analysis) although if its not complete, do not stop the export all. just the files
   opened. the prompt should have arrows to next and go back, but it should be on the redlined pages (not
   stamp redlines)".

   · The strip grows an "Export all" pill as soon as two tabs hold a document.
   · The review is a panel laid over the tab you are in, and the page behind it is the real page, scrolled
     to and outlined: what you check is exactly what will be saved, at full size, with nothing re-drawn.
   · Its tabs are the documents that are open — RFDS, CDs, Mount Analysis, Structural Analysis, in that
     order, then anything else by name — each with how many redlined pages it has. Whatever is not open is
     simply not there; nothing waits for it.
   · Each redlined page is checked off (v1.120: "✓ Page looks good", which moves on to the next unchecked
     page); a page whose only marks are the COP stamp is not one.
   · "Save all" exports every open document with its own Export, one after the other, and says how it went.
   ===================================================================================================== */
let XA_MODE="zip"; try{ XA_MODE=localStorage.getItem("miu.exportAllMode")==="pdfs"?"pdfs":"zip"; }catch(e){}
let XA_GEO={}; try{ XA_GEO=JSON.parse(localStorage.getItem("miu.exportAllGeo")||"{}")||{}; }catch(e){}
const XA={pos:XA_GEO.pos||null,size:XA_GEO.size||null,on:false,docs:[],seq:[],i:-1,doc:null,seen:new Set(),ok:new Map(),saving:false,msg:"",timer:null};
const XA_ORDER={"RFDS":0,"CDs":1,"Mount Analysis":2,"Structural Analysis":3};
/* ---- v1.120 — one name for a site's files ----
   Ced: "ask for site name, location name, site id and the name should be like this: 'KSL05195 - ISABELLA MO -
   14563592 - ' then PM201 Redlined RFDS for rfds, DE128 As-Built Stamped Redlined Mount Design for mount
   analysis, and AE202 Redlined Final Construction Drawings for construction drawings" — and "if the file name
   uploaded is already in this format, no need to redo this. just take the details of the file name and fill
   out the name for the current session". The three parts live here for the session; the first document
   opened with a name in that shape fills them. Every tab's export is then named from them (xfer.js asks
   MIU_WS.nameFor), so one site's files share one prefix. */
const NAMING={site:"",loc:"",id:""};
const XA_TITLES={"RFDS":"PM201 Redlined RFDS","Mount Analysis":"DE128 As-Built Stamped Redlined Mount Design",
                 "CDs":"AE202 Redlined Final Construction Drawings","Structural Analysis":"Redlined Structural Analysis"};
const XA_NAME_RE=/^\s*([A-Z]{2,8}\d{2,7}[A-Z]?)\s+-\s+(.+?)\s+-\s+(\d{4,12})\s+-\s+(.+?)\s*(?:\.pdf)?\s*$/i;
function xaParseName(n){ const m=String(n||"").match(XA_NAME_RE); return m?{site:m[1].toUpperCase(),loc:m[2].trim(),id:m[3],title:m[4].trim()}:null; }
function xaFileName(t){ try{ return twin(t)._miuReview.fileName()||""; }catch(e){ return ""; } }
function xaLearnNames(){
  WS.tabs.forEach(t=>{
    if(!t.ready||!docInfo(t))return;
    const fn=xaFileName(t); if(!fn||t._xaNameSeen===fn)return;
    t._xaNameSeen=fn; t._xaParsed=xaParseName(fn);
    const pn=t._xaParsed;
    if(pn&&!NAMING.site&&!NAMING.loc&&!NAMING.id){ NAMING.site=pn.site; NAMING.loc=pn.loc; NAMING.id=pn.id; }
  });
  /* an RFDS says what its site is called, where it is, and its FA code: those fill what is still blank
     (a name already given — typed, or read off a file named in the site's format — is kept) */
  WS.tabs.forEach(t=>{
    if(!t.ready||t.tool!=="rfds"||!docInfo(t))return;
    const si=xaSiteInfo(t);
    if(!si||!si.site)return;
    const site=String(si.site).trim().toUpperCase();
    if(NAMING.site&&String(NAMING.site).trim().toUpperCase()!==site)return;   /* another site's RFDS */
    if(!NAMING.site)NAMING.site=site;
    if(!String(NAMING.loc||"").trim()&&si.loc)NAMING.loc=si.loc;
    if(!String(NAMING.id||"").trim()&&si.fa)NAMING.id=si.fa;
  });
  try{ xaSiteAskCheck(); }catch(e){}
}
/* v1.124 — an RFDS's own site / location / FA code, read once per file (it reads the page headers, which is
   too much to do on every tick); a miss is retried at most every few seconds */
function xaSiteInfo(t){
  const fn=xaFileName(t), now=Date.now();
  if(t._xaSiFor===fn&&(t._xaSi||now-(t._xaSiAt||0)<4000))return t._xaSi;
  let si=null; try{ si=twin(t)._miuReview.siteInfo(); }catch(e){}
  t._xaSiFor=fn; t._xaSiAt=now; t._xaSi=(si&&si.site)?si:null;
  return t._xaSi;
}
/* v1.124 — Ced: "if there are multiple sites, make sure to read the document file name and put it on the title
   for that specific doc". What a document says about its OWN site: its file name in the site format first,
   else (an RFDS) its own pages. */
function xaOwn(t){
  const pn=t._xaParsed; if(pn&&pn.site)return {site:pn.site,loc:pn.loc,id:pn.id};
  if(t.tool==="rfds"){ const si=xaSiteInfo(t); if(si&&si.site)return {site:String(si.site).trim().toUpperCase(),loc:si.loc||"",id:si.fa||""}; }
  return null;
}
function xaPrefix(){
  const a=[NAMING.site,NAMING.loc,NAMING.id].map(v=>String(v||"").trim().toUpperCase());
  return a.every(Boolean)?a.join(" - "):"";
}
/* v1.121 — a document of a known kind always takes its redlined title ("DE128 Stamped Mount Design (1)" as
   opened becomes "DE128 As-Built Stamped Redlined Mount Design"); the code in an opened name also says the
   kind. Only a document of no known kind keeps the coded title it came with. */
const XA_CODE_KIND={PM201:"RFDS",DE128:"Mount Analysis",AE202:"CDs"};
function xaTitleFor(t){
  const pn=t._xaParsed;
  let kind=xaKind(t);
  if(!kind&&pn){ const c=(pn.title.match(/^([A-Z]{2}\d{3})\b/i)||[])[1]; if(c&&XA_CODE_KIND[c.toUpperCase()])kind=XA_CODE_KIND[c.toUpperCase()]; }
  if(XA_TITLES[kind])return XA_TITLES[kind];
  if(pn&&/^[A-Z]{2}\d{3}\b/i.test(pn.title))return pn.title.replace(/\s*\(\d+\)\s*$/,"");
  return "";
}
/* ---- v1.121 — the namer in each tool's own banner (Ced: "also add the document namer on the main one") ----
   SITE is the tool's own field; LOCATION and SITE ID sit beside it. All three are the session's, so typing in
   any tab — or in Export all — names every file of the site alike, and the banner's export name follows. */
let _xaNameSig="";
function xaNamingChanged(){
  const sig=JSON.stringify(NAMING); if(sig===_xaNameSig)return; _xaNameSig=sig;
  WS.tabs.forEach(t=>{ try{ twin(t)._miuRefreshName(); }catch(e){} });
}
function xaBanner(d){
  if(!d)return;
  const site=d.getElementById("s_site"); if(!site)return;
  const box=site.closest(".db-site")||site.parentNode;
  /* each tab keeps ITS OWN site — a document of another site is never renamed. The session's site follows the
     site typed in a tab whose site it was (or any tab, while the session has none). A tab's own field is never
     written to: a document whose site is not read yet names itself with the session's. */
  const cur=()=>String(site.value||"").trim().toUpperCase();
  if(!site.__xaHooked){ site.__xaHooked=true; site.__xaLast=cur();
    site.addEventListener("input",()=>{ const was=site.__xaLast, now=cur(); site.__xaLast=now;
      const t=WS.tabs.find(x=>tdoc(x)===d); if(t&&t._xaEdit)t._xaEdit.site=now;
      if(!NAMING.site||NAMING.site===was){ NAMING.site=now; }
      xaNamingChanged(); }); }

  if(!d.getElementById("miuNameCss")){
    const st=d.createElement("style"); st.id="miuNameCss";
    st.textContent=".db-site{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.db-site .miu-nm{display:inline-flex;align-items:center;gap:8px}"+
      ".db-site .miu-nm input{text-transform:uppercase}.db-site .miu-nm label{white-space:nowrap}";
    d.head.appendChild(st);
  }
  [["loc","LOCATION","e.g. ISABELLA MO"],["id","FA CODE","e.g. 14563592"]].forEach(([k,lbl,ph])=>{
    let inp=d.getElementById("miu_nm_"+k);
    if(!inp){
      const w=d.createElement("span"); w.className="miu-nm";
      const l=d.createElement("label"); l.htmlFor="miu_nm_"+k; l.textContent=lbl;
      inp=d.createElement("input"); inp.id="miu_nm_"+k; inp.placeholder=ph; inp.spellcheck=false; inp.autocomplete="off";
      inp.className=site.className; inp.style.maxWidth=k==="id"?"130px":"200px";
      inp.addEventListener("input",()=>{
        const t=WS.tabs.find(x=>tdoc(x)===d), p=t&&xaParts(t);
        if(p&&p.other){ t._xaEdit=Object.assign({site:p.site,loc:p.loc,id:p.id},t._xaEdit||{},{[k]:String(inp.value||"").toUpperCase()}); try{ twin(t)._miuRefreshName(); }catch(e){} }
        else NAMING[k]=String(inp.value||"");
        xaNamingChanged(); xaBannerAll(); });
      w.append(l,inp); box.appendChild(w);
    }
    /* v1.129 — "what's shown at the top doesn't match": the fields show what THIS tab's file is named with */
    const tb=WS.tabs.find(x=>tdoc(x)===d), pv=tb?xaParts(tb)[k]:(NAMING[k]||"");
    if(d.activeElement!==inp&&String(inp.value)!==String(pv||""))inp.value=pv||"";
  });
}
function xaBannerAll(){ WS.tabs.forEach(t=>{ try{ xaBanner(tdoc(t)); }catch(e){} }); xaNamingChanged(); }
function xaTabSite(t){ try{ return String(twin(t)._miuReview.siteField()||"").trim().toUpperCase(); }catch(e){ return ""; } }
/* v1.124 — an open RFDS of the same site is the authority for that site's location and FA code */
function xaRfdsFor(site){
  const U=v=>String(v||"").trim().toUpperCase();
  for(const t of WS.tabs){ if(t.tool!=="rfds"||!t.ready||!docInfo(t))continue;
    const si=xaSiteInfo(t); if(si&&U(si.site)===site)return {site,loc:si.loc||"",id:si.fa||""}; }
  return null;
}
/* v1.129 — the three parts a document is named with, as one answer: the export name, the banner's fields and the
   same-site prompt all read this, so what the top of a tab shows is what its file will be called */
function xaParts(t){
  const U=v=>String(v||"").trim().toUpperCase();
  const own=xaOwn(t), ed=t._xaEdit, sess=U(NAMING.site);
  const ts=U((ed&&ed.site)||(t._xaParsed&&t._xaParsed.site)||xaTabSite(t)||(own&&own.site)||"");
  if(ts&&sess&&ts!==sess&&t._xaSame!==true){
    const rf=xaRfdsFor(ts), o=(own&&U(own.site)===ts)?own:null;
    return {other:true,site:ts,loc:U((ed&&ed.loc)||(rf&&rf.loc)||(o&&o.loc)),id:U((ed&&ed.id)||(rf&&rf.id)||(o&&o.id))};
  }
  const site=sess||ts, same=own&&U(own.site)===site, rf=site?xaRfdsFor(site):null;
  return {other:false,site,loc:U(NAMING.loc||(rf&&rf.loc)||(same?own.loc:"")),id:U(NAMING.id||(rf&&rf.id)||(same?own.id:""))};
}
function nameFor(id){
  const t=byId(id); if(!t)return null;
  const p=xaParts(t), parts=[p.site,p.loc,p.id];
  const pre=parts.every(Boolean)?parts.join(" - "):"";
  const ti=xaTitleFor(t);
  return (pre&&ti)?(pre+" - "+ti).replace(/[\\/:*?"<>|]+/g," ").replace(/\s{2,}/g," ").trim():null;
}
/* v1.124 — Ced: "have a prompt before asking if it is the same site so the naming may be changed". When a
   document of a different site comes up, the tab in front asks — without blocking the page — whether it is
   the same site, with its site / location / FA code ready to correct. */
function xaSiteAskCheck(){
  const U=v=>String(v||"").trim().toUpperCase(), sess=U(NAMING.site); if(!sess)return;
  const t=byId(WS.active); if(!t||!t.ready||!docInfo(t)||t._xaAsk)return;
  const own=xaOwn(t), ts=U((t._xaParsed&&t._xaParsed.site)||(own&&own.site)||xaTabSite(t)||"");
  if(!ts||ts===sess||t._xaSame===true)return;
  t._xaAsk=true; xaSiteAsk(t,ts);
}
function xaSiteAsk(t,ts){
  const d=tdoc(t); if(!d||d.getElementById("miuSiteAsk"))return;
  const U=v=>String(v||"").trim().toUpperCase(), esc=v=>String(v||"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const pp=xaParts(t), loc=pp.other?pp.loc:"", id=pp.other?pp.id:"";
  const sessTxt=[NAMING.site,NAMING.loc,NAMING.id].map(U).filter(Boolean).join(" · ");
  if(!d.getElementById("miuSiteAskCss")){ const st=d.createElement("style"); st.id="miuSiteAskCss"; st.textContent=`
#miuSiteAsk{position:fixed;left:50%;bottom:calc(var(--ws-lift,48px) + 20px);transform:translateX(-50%);z-index:2147483000;width:440px;
  color:var(--ink,#e8e9ec);font:13px/1.4 var(--sans,system-ui,sans-serif)}
html.ws-tabs .miu-ask h4{margin:0 0 4px;font-size:14px;letter-spacing:.02em}
html.ws-tabs .miu-ask p{margin:4px 0 8px;opacity:.78;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
html.ws-tabs .miu-ask.miu-card{display:flex!important;flex-direction:column}
html.ws-tabs .miu-ask .btns{margin-top:auto}
html.ws-tabs .miu-ask .row{display:grid;grid-template-columns:1fr 1.4fr 1fr;gap:6px;margin-bottom:6px}
html.ws-tabs .miu-ask p{font-size:11.5px;line-height:1.35}
html.ws-tabs .miu-ask label{display:flex;flex-direction:column;gap:2px;font:600 9.5px/1.2 "Inter",sans-serif;letter-spacing:.05em;opacity:.8}
html.ws-tabs .miu-ask input{width:100%;min-width:0;box-sizing:border-box;background:var(--panel2,rgba(255,255,255,.06));color:inherit;border:1px solid var(--line,rgba(255,255,255,.14));border-radius:8px;padding:5px 7px;font:600 11px "Inter",sans-serif;text-transform:uppercase}
html.ws-tabs .miu-ask .btns{display:flex;gap:8px;justify-content:flex-end}
html.ws-tabs .miu-ask button{border:1px solid var(--line,rgba(255,255,255,.14));background:var(--panel2,rgba(255,255,255,.06));color:inherit;border-radius:9px;padding:7px 12px;font:600 12px system-ui,sans-serif;cursor:pointer}
html.ws-tabs .miu-ask button.pri{background:var(--accent,#3d7bfd);border-color:var(--accent,#3d7bfd);color:#fff}
html.ws-tabs .miu-ask .x{position:absolute;top:8px;right:10px;padding:2px 8px;border:0;background:transparent;font-size:16px;opacity:.6}`; d.head.appendChild(st); }
  const box=d.createElement("div"); box.id="miuSiteAsk"; box.className="miu-ask"; box.setAttribute("role","dialog");
  box.innerHTML=`<button class="x" title="Keep it as its own site">×</button><h4>Is this the same site?</h4>
<p title="The session names files for ${esc(sessTxt)}">This document is for <b>${esc(ts)}</b>; the session is <b>${esc(U(NAMING.site))}</b>.</p>
<div class="row"><label>SITE<input data-k="site" value="${esc(ts)}"></label><label>LOCATION<input data-k="loc" value="${esc(loc)}"></label><label>FA CODE<input data-k="id" value="${esc(id)}"></label></div>
<div class="btns"><button class="same" title="Name it as ${esc(U(NAMING.site))}">Same site</button><button class="pri own" title="Name it with the details above">Different site</button></div>`;
  const done=same=>{
    if(same){ t._xaSame=true; t._xaEdit=null; }
    else { t._xaSame=false; const e={}; box.querySelectorAll("input").forEach(i=>{ e[i.dataset.k]=U(i.value); }); t._xaEdit=e; }
    box.remove(); try{ twin(t)._miuRefreshName(); }catch(e){} try{ renderTabs(true); }catch(e){}
  };
  box.querySelector(".same").onclick=()=>done(true);
  box.querySelector(".own").onclick=()=>done(false);
  box.querySelector(".x").onclick=()=>done(false);
  box.addEventListener("keydown",e=>{ if(e.key==="Enter"){ e.preventDefault(); done(false); } if(e.key==="Escape"){ e.preventDefault(); done(false); } e.stopPropagation(); });
  d.body.appendChild(box);
}
/* ---- a zip, stored (PDFs do not compress further), written here so nothing has to be loaded ---- */
const XA_CRC=(()=>{ const t=new Uint32Array(256); for(let n=0;n<256;n++){ let c=n; for(let k=0;k<8;k++)c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1); t[n]=c>>>0; } return t; })();
function xaCrc(u8){ let c=0xFFFFFFFF; for(let i=0;i<u8.length;i++)c=XA_CRC[(c^u8[i])&255]^(c>>>8); return (c^0xFFFFFFFF)>>>0; }
async function xaZip(files,BlobC){
  const enc=new TextEncoder(), parts=[], central=[]; let off=0;
  const d=new Date();
  const dt=((d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1))&0xFFFF;
  const dd=(((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate())&0xFFFF;
  for(const f of files){
    const data=new Uint8Array(await f.blob.arrayBuffer()), nm=enc.encode(f.name), crc=xaCrc(data);
    const lh=new DataView(new ArrayBuffer(30));
    lh.setUint32(0,0x04034b50,true); lh.setUint16(4,20,true); lh.setUint16(6,0x0800,true); lh.setUint16(8,0,true);
    lh.setUint16(10,dt,true); lh.setUint16(12,dd,true); lh.setUint32(14,crc,true); lh.setUint32(18,data.length,true);
    lh.setUint32(22,data.length,true); lh.setUint16(26,nm.length,true); lh.setUint16(28,0,true);
    parts.push(new Uint8Array(lh.buffer),nm,data);
    const ch=new DataView(new ArrayBuffer(46));
    ch.setUint32(0,0x02014b50,true); ch.setUint16(4,20,true); ch.setUint16(6,20,true); ch.setUint16(8,0x0800,true);
    ch.setUint16(10,0,true); ch.setUint16(12,dt,true); ch.setUint16(14,dd,true); ch.setUint32(16,crc,true);
    ch.setUint32(20,data.length,true); ch.setUint32(24,data.length,true); ch.setUint16(28,nm.length,true);
    ch.setUint32(42,off,true);
    central.push(new Uint8Array(ch.buffer),nm);
    off+=30+nm.length+data.length;
  }
  const cs=central.reduce((n,a)=>n+a.length,0);
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true); end.setUint16(8,files.length,true); end.setUint16(10,files.length,true);
  end.setUint32(12,cs,true); end.setUint32(16,off,true);
  return new (BlobC||Blob)([...parts,...central,new Uint8Array(end.buffer)],{type:"application/zip"});
}
function xaKind(t){
  if(t.tool==="rfds")return "RFDS";
  let k=""; try{ k=twin(t)._miuReview.kind()||""; }catch(e){}
  if(/construction/i.test(k))return "CDs";
  if(/mount/i.test(k))return "Mount Analysis";
  if(/structural/i.test(k))return "Structural Analysis";
  return "";
}
function xaCollect(){
  const docs=[];
  WS.tabs.forEach((t,ix)=>{
    if(!t.ready)return;
    const info=docInfo(t); if(!info)return;
    const w=twin(t); let pages=[];
    try{ pages=(w&&w._miuReview)?w._miuReview.pages():[]; }catch(e){}
    const kind=xaKind(t);
    const name=String(info.name||"").replace(/\.pdf$/i,"");
    docs.push({id:t.id,tool:t.tool,kind,label:kind||name||"Document",name:info.name,title:info.title,pages,ix});
  });
  docs.sort((a,b)=>((XA_ORDER[a.kind]!=null?XA_ORDER[a.kind]:9)-(XA_ORDER[b.kind]!=null?XA_ORDER[b.kind]:9))||(a.ix-b.ix));
  /* two of a kind are told apart by their site code, or failing that by number */
  const seen={};
  docs.forEach(d=>{ seen[d.label]=(seen[d.label]||0)+1; });
  const n={};
  docs.forEach(d=>{ if(seen[d.label]>1){ n[d.label]=(n[d.label]||0)+1;
    const site=(String(d.title).split("·")[1]||"").trim(); d.label+=" · "+(site||n[d.label]); } });
  return docs;
}
const xaDocCount=()=>WS.tabs.filter(t=>t.ready&&docInfo(t)).length;
function exportAllOpen(){
  try{ xaLearnNames(); }catch(e){}
  if(!NAMING.site){ for(const t of WS.tabs){ try{ const v=twin(t)._miuReview.siteField(); if(v){ NAMING.site=v.toUpperCase(); break; } }catch(e){} } }
  XA.docs=xaCollect();
  if(XA.docs.length<1)return;
  XA.seq=[]; XA.docs.forEach(d=>d.pages.forEach(p=>XA.seq.push({id:d.id,page:p})));
  /* v1.122 — Ced: "retain the memory of already checked pages in export all unless it was reedited". Checks
     are kept between reviews; each remembers the page's redlines as they were, and a page edited since is
     shown in orange and asks to be checked again. */
  XA.on=true; XA.saving=false; XA.msg=""; XA.seen=new Set();
  const here=XA.seq.findIndex(e=>e.id===WS.active);
  clearInterval(XA.timer); XA.timer=setInterval(()=>{ try{ xaSync(); }catch(e){} },400);
  if(XA.seq.length)xaGo(here>=0?here:0);
  else { XA.i=-1; XA.doc=XA.docs[0].id; xaRender(); }
}
function exportAllClose(){
  XA.on=false; clearInterval(XA.timer); XA.timer=null;
  WS.tabs.forEach(t=>{ const d=tdoc(t); if(!d)return; const p=d.getElementById("miuXa"); if(p)p.remove(); d.documentElement.classList.remove("miu-xa-open");
    try{ twin(t)._miuReview.clear(); }catch(e){} });
}
async function xaGo(k){
  if(!XA.seq.length)return;
  XA.i=Math.max(0,Math.min(XA.seq.length-1,k));
  const e=XA.seq[XA.i]; XA.doc=e.id;
  if(WS.active!==e.id){ try{ await activate(e.id); }catch(err){} }
  const w=twin(byId(e.id));
  const go=()=>{ try{ w._miuReview.go(e.page); }catch(err){} };
  go(); setTimeout(go,150);
  XA.seen.add(e.id+"|"+e.page);
  xaRender();
}
async function xaPickDoc(id){
  const k=XA.seq.findIndex(e=>e.id===id);
  if(k>=0)return xaGo(k);
  XA.i=-1; XA.doc=id;
  if(WS.active!==id){ try{ await activate(id); }catch(err){} }
  xaRender();
}
/* the panel follows you if you switch tabs yourself while it is open */
function xaSync(){
  if(!XA.on)return;
  const t=byId(WS.active), d=tdoc(t);
  if(d&&!d.getElementById("miuXa"))xaRender();
}
/* v1.120 — Ced: "improve the cross checking of files, instead of arrows, make it a check to mark if the page
   is all good". Each redlined page is CHECKED, not just passed: "✓ Page looks good" marks it and moves on to
   the next page not yet checked, in this document and then the next. The page chips are the way back to any
   page; a document's tab takes its ✓ once every one of its pages is checked. Nothing is forced — Save all
   still saves everything, and says how many pages were left unchecked. */
const xaKey=e=>e.id+"|"+e.page;
function xaSig(id,page){ try{ return twin(byId(id))._miuReview.pageSig(page)||""; }catch(e){ return ""; } }
/* "ok" — checked and unchanged since; "edited" — checked, then edited; "" — not checked */
function xaState(id,page){ const k=id+"|"+page; if(!XA.ok.has(k))return ""; return XA.ok.get(k)===xaSig(id,page)?"ok":"edited"; }
function xaCheck(){
  const e=XA.seq[XA.i]; if(!e)return;
  XA.ok.set(xaKey(e),xaSig(e.id,e.page));
  const n=XA.seq.length;
  for(let s=1;s<=n;s++){ const k=(XA.i+s)%n; if(xaState(XA.seq[k].id,XA.seq[k].page)!=="ok")return xaGo(k); }
  XA.msg="Every redlined page is checked — ready to save."; xaRender();
}
function xaUncheck(){ const e=XA.seq[XA.i]; if(e){ XA.ok.delete(xaKey(e)); XA.msg=""; xaRender(); } }
function xaSaveGeo(){ try{ localStorage.setItem("miu.exportAllGeo",JSON.stringify({pos:XA.pos||null,size:XA.size||null})); }catch(e){} }
function xaPlace(p){
  const st=p.style;
  if(XA.pos){ const W=p.ownerDocument.defaultView; st.left=Math.max(6,Math.min(W.innerWidth-120,XA.pos.x))+"px"; st.top=Math.max(6,Math.min(W.innerHeight-60,XA.pos.y))+"px"; st.right="auto"; st.bottom="auto"; }
  else { st.left=""; st.top=""; st.right=""; st.bottom=""; }
  if(XA.size){ st.width=XA.size.w+"px"; st.height=XA.size.h+"px"; p.__xaUserSized=true; } else { st.width=""; st.height=""; }
}
function xaFnLine(){
  const cur=XA.docs.find(x=>x.id===XA.doc)||XA.docs[0]; if(!cur)return "";
  const nm=nameFor(cur.id);
  if(nm)return "→ "+nm+".pdf";
  const t=byId(cur.id);
  return xaTitleFor(t)?"→ fill in site, location and FA code to name the files alike":"→ saved under its own name";
}
function xaRender(){
  if(!XA.on)return;
  const t=byId(WS.active), d=tdoc(t); if(!d||!d.body)return;
  WS.tabs.forEach(o=>{ if(o!==t){ const od=tdoc(o), p=od&&od.getElementById("miuXa"); if(p)p.remove(); if(od)od.documentElement.classList.remove("miu-xa-open"); } });
  d.documentElement.classList.add("miu-xa-open");
  if(!d.getElementById("miuXaCss")){
    const st=d.createElement("style"); st.id="miuXaCss";
    st.textContent=
      /* v1.120 — Ced: "do not put the review prompt on the middle, make it on the right part and make it not take
         too much space. also make the prompt tab's opacity less when the users cursor is on the page/ui" */
      "#miuXa{position:fixed;right:16px;bottom:64px;z-index:2147482500;width:min(344px,calc(100vw - 32px));max-height:calc(100vh - 150px);overflow:auto;"+
        "box-sizing:border-box;padding:10px 12px;border-radius:16px;font:12.5px/1.35 system-ui,-apple-system,'Segoe UI',sans-serif;"+
        "box-shadow:0 14px 36px rgba(0,0,0,.34),0 2px 6px rgba(0,0,0,.18);opacity:.5;transition:opacity .2s ease}"+
      "#miuXa:hover,#miuXa:focus-within,#miuXa.busy{opacity:1}"+
      "#miuXa{resize:both;min-width:280px;min-height:190px;max-width:calc(100vw - 24px)}#miuXa.dragging{opacity:1;transition:none;cursor:grabbing}"+
      "#miuXa .xa-hd{cursor:move;user-select:none}"+
      /* v1.122 — the theme's own colours, so it changes with the theme and with day / night */
      "#miuXa{background:var(--panel,#1e2230);color:var(--ink,#eef1f7);border:1px solid var(--line,transparent);transition:opacity .2s ease,background-color .3s ease,color .3s ease}"+
      "#miuXa .xa-tab,#miuXa .xa-pg:not(.ok),#miuXa .xa-cancel{background:var(--panel2,rgba(127,127,127,.16));color:var(--ink,inherit);"+
        "box-shadow:var(--emb-d,1px) var(--emb-d,1px) var(--emb-b,3px) var(--emb-lo,rgba(0,0,0,.2)),calc(var(--emb-d,1px) * -1) calc(var(--emb-d,1px) * -1) var(--emb-b,3px) var(--emb-hi,rgba(255,255,255,.05));transition:background-color .2s,color .2s}"+
      "#miuXa .xa-tab .n{background:color-mix(in srgb,var(--ink,#888) 14%,transparent)}#miuXa .xa-tab.done .n{background:#28a745;color:#fff}"+
      "#miuXa .xa-names input{background:var(--panel2,rgba(127,127,127,.12))!important;border-color:var(--line,rgba(127,127,127,.35))!important;color:var(--ink,inherit)!important}"+
      "#miuXa .xa-save,#miuXa .xa-mode button.on{background:var(--accent,#3d7bfd)!important}#miuXa .xa-tab.on,#miuXa .xa-pg.cur{outline-color:var(--accent,#3d7bfd)!important}"+
      "#miuXa .xa-names{display:grid;grid-template-columns:1fr 1.3fr .9fr;gap:5px;margin:0 0 4px}"+
      "#miuXa .xa-names input{min-width:0;box-sizing:border-box;padding:5px 7px;border-radius:8px;border:1px solid rgba(127,127,127,.35);"+
        "background:rgba(127,127,127,.12);color:inherit;font:600 11.5px/1.2 inherit;text-transform:uppercase}"+
      "#miuXa .xa-fn{font-size:11px;opacity:.75;margin:0 0 8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"+
      "#miuXa .xa-hd{display:flex;align-items:baseline;gap:8px;margin:0 0 7px}#miuXa .xa-hd b{font-size:13px}"+
      "#miuXa .xa-hd span{opacity:.7;font-size:12px;flex:1;min-width:0}"+
      "#miuXa button{cursor:pointer;font:inherit;border:0}#miuXa button:disabled{opacity:.45;cursor:default}"+
      "#miuXa .xa-x{background:none!important;color:inherit;font-size:18px;line-height:1;opacity:.7;padding:0 2px;box-shadow:none!important}"+
      "#miuXa .xa-tabs{display:flex;gap:5px;flex-wrap:wrap;margin:0 0 7px}"+
      "#miuXa .xa-tab{display:inline-flex;align-items:center;gap:6px;padding:4px 9px;border-radius:999px;font-weight:600;font-size:11.5px}"+
      "#miuXa .xa-tab .n{min-width:18px;padding:1px 6px;border-radius:999px;font-size:11px;background:rgba(127,127,127,.22);text-align:center}"+
      "#miuXa .xa-tab.on{outline:2px solid var(--accent);outline-offset:1px}"+
      "#miuXa .xa-tab.done .n{background:#28a745;color:#fff}"+
      "#miuXa .xa-pages{display:flex;gap:4px;flex-wrap:wrap;margin:0 0 7px}"+
      "#miuXa .xa-pg{min-width:30px;height:23px;padding:0 7px;border-radius:8px;font-size:11.5px;font-weight:700;opacity:.8}"+
      "#miuXa .xa-pg.cur{outline:2px solid var(--accent);outline-offset:1px;opacity:1}"+
      "#miuXa .xa-pg.ok{background:#28a745!important;color:#fff!important;opacity:1}"+
      "#miuXa .xa-pg.edited{background:#f08c00!important;color:#fff!important;opacity:1}"+
      "#miuXa .xa-check.reedit{background:#f08c00!important}"+
      "#miuXa .xa-nav{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 8px}"+
      "#miuXa .xa-where{flex:1 1 140px;min-width:0}#miuXa .xa-where b{font-size:13.5px}"+
      "#miuXa .xa-where small{display:block;opacity:.72;font-size:11px;margin-top:1px}"+
      "#miuXa .xa-check{padding:7px 12px;border-radius:10px;font-weight:700;background:#28a745!important;color:#fff!important;white-space:nowrap}"+
      "#miuXa .xa-check.again{background:color-mix(in srgb,#28a745 30%,transparent)!important;color:inherit!important}"+
      "#miuXa .xa-un{background:none!important;color:inherit;opacity:.7;text-decoration:underline;font-size:12px;padding:0;box-shadow:none!important}"+
      "#miuXa .xa-ft{display:flex;align-items:center;gap:6px;flex-wrap:wrap}#miuXa .xa-msg{flex:1 1 100%;font-size:11px;opacity:.85;min-width:0}#miuXa .xa-msg:empty{display:none}"+
      "#miuXa .xa-btn{padding:6px 12px;border-radius:999px;font-weight:600}#miuXa .xa-cancel{margin-left:auto}"+
      "#miuXa .xa-mode{display:inline-flex;border-radius:999px;padding:2px;background:rgba(127,127,127,.18)}"+
      "#miuXa .xa-mode button{padding:4px 9px;border-radius:999px;font-size:11px;font-weight:700;background:transparent!important;color:inherit;opacity:.7;box-shadow:none!important}"+
      "#miuXa .xa-mode button.on{background:var(--accent)!important;color:#fff!important;opacity:1}"+
      "#miuXa .xa-save{background:var(--accent)!important;color:#fff!important}"+
      "html.miu-xa-open .selbar,html.miu-xa-open #multibar,html.miu-xa-open #annobar,html.miu-xa-open #linebar{display:none!important}"+
      ".page.miu-xa-cur{outline:3px solid var(--accent)!important;outline-offset:5px;box-shadow:0 0 0 9px color-mix(in srgb,var(--accent) 16%,transparent)!important}";
    d.head.appendChild(st);
  }
  let p=d.getElementById("miuXa");
  if(!p){
    p=d.createElement("div"); p.id="miuXa"; p.setAttribute("role","dialog"); p.setAttribute("aria-label","Review before saving all");
    d.body.appendChild(p);
    /* v1.122 — Ced: "make the prompt for export all adjustable/draggable". Drag it by its header, size it
       from its corner; where you put it and how big you made it hold across tabs and sessions. Double-click
       the header to send it back to its corner. */
    xaPlace(p);
    p.addEventListener("pointerdown",e=>{
      const hd=e.target.closest(".xa-hd"); if(!hd||e.target.closest("button,input")||e.button!==0)return;
      e.preventDefault();
      const r=p.getBoundingClientRect(), ox=e.clientX-r.left, oy=e.clientY-r.top, W=d.defaultView;
      p.classList.add("dragging");
      const mv=ev=>{
        const x=Math.max(6,Math.min(W.innerWidth-r.width-6,ev.clientX-ox)), y=Math.max(6,Math.min(W.innerHeight-60,ev.clientY-oy));
        p.style.left=x+"px"; p.style.top=y+"px"; p.style.right="auto"; p.style.bottom="auto";
      };
      const up=()=>{ d.removeEventListener("pointermove",mv,true); d.removeEventListener("pointerup",up,true); p.classList.remove("dragging");
        const q=p.getBoundingClientRect(); XA.pos={x:Math.round(q.left),y:Math.round(q.top)}; xaSaveGeo(); };
      d.addEventListener("pointermove",mv,true); d.addEventListener("pointerup",up,true);
    });
    p.addEventListener("dblclick",e=>{ if(!e.target.closest(".xa-hd")||e.target.closest("button,input"))return; XA.pos=null; XA.size=null; xaSaveGeo(); xaPlace(p); });
    try{ new d.defaultView.ResizeObserver(()=>{ if(!p.isConnected||!p.__xaUserSized)return; XA.size={w:Math.round(p.offsetWidth),h:Math.round(p.offsetHeight)}; xaSaveGeo(); }).observe(p); }catch(e){}
    p.addEventListener("pointerdown",e=>{ const r=p.getBoundingClientRect(); if(e.clientX>r.right-18&&e.clientY>r.bottom-18)p.__xaUserSized=true; },true);
    p.addEventListener("pointerdown",e=>e.stopPropagation());
    p.addEventListener("input",e=>{
      const i=e.target.closest("input[data-n]"); if(!i)return;
      NAMING[i.dataset.n]=String(i.value||"");
      const fn=p.querySelector(".xa-fn"); if(fn)fn.textContent=xaFnLine();
      try{ xaBannerAll(); }catch(err){}
    });
    p.addEventListener("keydown",e=>{ if(e.target.closest("input[data-n]")){ e.stopPropagation(); if(e.key==="Enter")e.target.blur(); } });
    p.addEventListener("click",e=>{
      const b=e.target.closest("button"); if(!b||b.disabled)return;
      e.preventDefault(); e.stopPropagation();
      if(b.classList.contains("xa-x")||b.classList.contains("xa-cancel"))return exportAllClose();
      if(b.classList.contains("xa-check"))return xaCheck();
      if(b.classList.contains("xa-un"))return xaUncheck();
      if(b.classList.contains("xa-save"))return xaSaveAll();
      if(b.dataset.mode){ XA_MODE=b.dataset.mode; try{ localStorage.setItem("miu.exportAllMode",XA_MODE); }catch(err){} return xaRender(); }
      if(b.dataset.k!=null)return xaGo(+b.dataset.k);
      if(b.dataset.id)return xaPickDoc(b.dataset.id);
    });
    if(!d.__miuXaKeys){ d.__miuXaKeys=true;
      d.addEventListener("keydown",e=>{
        if(!XA.on||XA.saving||!d.getElementById("miuXa"))return;
        const ae=d.activeElement;
        if(ae&&(ae.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)))return;
        if(e.key==="Enter"){ e.preventDefault(); e.stopImmediatePropagation(); xaCheck(); }
        else if(e.key==="ArrowRight"||e.key==="ArrowLeft"){ e.preventDefault(); e.stopImmediatePropagation(); if(XA.seq.length)xaGo(XA.i+(e.key==="ArrowRight"?1:-1)); }
        else if(e.key==="Escape"){ e.preventDefault(); e.stopImmediatePropagation(); exportAllClose(); }
      },true);
    }
  }
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const cur=XA.docs.find(x=>x.id===XA.doc)||XA.docs[0];
  const doneDoc=dc=>dc.pages.length>0&&dc.pages.every(pg=>xaState(dc.id,pg)==="ok");
  const nOk=XA.seq.filter(e=>xaState(e.id,e.page)==="ok").length;
  const nEd=XA.seq.filter(e=>xaState(e.id,e.page)==="edited").length;
  const tabs=XA.docs.map(dc=>{ const c=dc.pages.filter(pg=>xaState(dc.id,pg)==="ok").length;
    return '<button type="button" class="xa-tab'+(cur&&dc.id===cur.id?" on":"")+(doneDoc(dc)?" done":"")+'" data-id="'+dc.id+'" title="'+esc(dc.name)+'">'+
      esc(dc.label)+'<span class="n">'+(dc.pages.length?(doneDoc(dc)?"✓ ":"")+c+"/"+dc.pages.length:"0")+'</span></button>'; }).join("");
  let chips="", where, act="";
  if(cur&&cur.pages.length){
    chips='<div class="xa-pages" aria-label="Redlined pages">'+cur.pages.map(pg=>{
      const k=XA.seq.findIndex(e=>e.id===cur.id&&e.page===pg);
      const stt=xaState(cur.id,pg), ok=stt==="ok", ed=stt==="edited", on=(k===XA.i);
      return '<button type="button" class="xa-pg'+(ok?" ok":"")+(ed?" edited":"")+(on?" cur":"")+'" data-k="'+k+'" title="Page '+(pg+1)+(ok?" — checked":ed?" — edited since it was checked":"")+'">'+(ok?"✓ ":ed?"↻ ":"")+(pg+1)+'</button>'; }).join("")+'</div>';
  }
  if(XA.i>=0&&XA.seq[XA.i]&&XA.seq[XA.i].id===(cur&&cur.id)){
    const e=XA.seq[XA.i];
    let total=0, marks=0;
    try{ const w=twin(byId(e.id)); total=w._miuReview.pageCount(); marks=w._miuReview.marksOn(e.page); }catch(err){}
    const stt=xaState(e.id,e.page), ok=stt==="ok";
    where='<b>Page '+(e.page+1)+(total?' <span style="opacity:.6;font-weight:500">of '+total+'</span>':"")+'</b>'+
          '<small>'+esc(cur.label)+(marks?' · '+marks+' mark'+(marks===1?"":"s"):"")+' · '+nOk+' of '+XA.seq.length+' pages checked</small>';
    act=ok?'<button type="button" class="xa-check again" title="Already checked — go to the next page not checked (Enter)">✓ Checked — next</button>'+
           '<button type="button" class="xa-un" title="Take the check off this page">Undo</button>'
          :(stt==="edited"?'<button type="button" class="xa-check reedit" title="Edited since you checked it — check it again (Enter)">✓ Re-check — looks good</button>'
                           :'<button type="button" class="xa-check" title="This page is all good (Enter)">✓ Page looks good</button>');
  } else {
    where='<b>'+esc(cur?cur.label:"")+'</b><small>No redlines in this document — it will be saved as it is.</small>';
  }
  const n=XA.docs.length, left=XA.seq.length-nOk;
  const msg=XA.msg||(XA.seq.length&&left?((nEd?nEd+" edited since checked · ":"")+left+" page"+(left===1?"":"s")+" not checked yet — "+(XA.docs.length===1?"Save still saves it.":"Save all still saves every file.")):"");
  const inp=(k,ph,tt)=>'<input data-n="'+k+'" value="'+esc(NAMING[k]||"")+'" placeholder="'+ph+'" title="'+tt+'" spellcheck="false" autocomplete="off">';
  p.classList.toggle("busy",!!XA.saving);
  p.innerHTML=
    '<div class="xa-hd"><b>Review & save all</b><span>Check each redlined page.</span>'+
      '<button type="button" class="xa-x" title="Close (Esc)" aria-label="Close">×</button></div>'+
    '<div class="xa-names">'+inp("site","Site","Site name, e.g. KSL05195")+inp("loc","Location","Location name, e.g. ISABELLA MO")+inp("id","FA code","FA code, e.g. 14563592")+'</div>'+
    '<div class="xa-fn" title="The name this file is saved under">'+esc(xaFnLine())+'</div>'+
    '<div class="xa-tabs" role="tablist">'+tabs+'</div>'+chips+
    '<div class="xa-nav"><div class="xa-where">'+where+'</div>'+act+'</div>'+
    '<div class="xa-ft"><span class="xa-msg">'+esc(msg)+'</span>'+
      (XA.docs.length===1?'':'<span class="xa-mode" role="radiogroup" aria-label="Save as"><button type="button" data-mode="zip" class="'+(XA_MODE==="zip"?"on":"")+'" title="One zip with every file in it">Zip</button>'+
        '<button type="button" data-mode="pdfs" class="'+(XA_MODE==="pdfs"?"on":"")+'" title="Each document as its own PDF">PDFs</button></span>')+
      '<button type="button" class="xa-btn xa-cancel">Cancel</button>'+
      (XA.docs.length===1?'<button type="button" class="xa-btn xa-save" title="Save the redlined PDF">Save PDF</button></div>':
      '<button type="button" class="xa-btn xa-save" title="'+(XA_MODE==="zip"?"Every open document, in one zip":"Every open document, each as its own PDF")+'">Save all '+n+(XA_MODE==="zip"?" as zip":" PDFs")+'</button></div>');

  p.querySelectorAll("button").forEach(b=>{ if(XA.saving&&!b.classList.contains("xa-x"))b.disabled=true; });
}
async function xaSaveAll(){
  if(XA.saving)return;
  XA.saving=true;
  const docs=XA.docs.slice(), bad=[], files=[], used=new Set();
  for(let k=0;k<docs.length;k++){
    const dc=docs[k], t=byId(dc.id), w=twin(t);
    XA.msg="Preparing "+(k+1)+" of "+docs.length+" — "+dc.label+"…"; xaRender();
    if(!t||!w||!w._miuReview){ bad.push(dc.label); continue; }
    try{ w._miuReview.clear(); }catch(e){}
    let r=null;
    try{ r=await w._miuReview.exportNow(true); }catch(e){ r={ok:false,msg:String(e&&e.message||e)}; }
    if(r&&r.ok&&r.file){
      let nm=String(r.file.name||(dc.label+".pdf"));
      if(!/\.pdf$/i.test(nm))nm+=".pdf";
      let base=nm.replace(/\.pdf$/i,""), n=2; while(used.has(nm.toLowerCase())){ nm=base+" ("+(n++)+").pdf"; }
      used.add(nm.toLowerCase()); files.push({name:nm,blob:r.file.blob});
    } else { bad.push(dc.label); log("export all:",dc.label,"—",r&&r.msg); }
  }
  let saved=0, how="";
  if(files.length){
    const w=twin(byId(WS.active)), pre=xaPrefix();
    const zipName=(pre?pre+" - Redlined Files":"Mark It Up - Redlined Files")+".zip";
    XA.msg=(files.length===1?"Saving "+files[0].name+"…":XA_MODE==="zip"?"Saving "+zipName+"…":"Saving "+files.length+" PDFs…"); xaRender();
    try{
      if(XA_MODE==="pdfs"||files.length===1){
        for(const f of files){ const h=await w._miuDeliverRaw(f.name,f.blob); if(h==="declined"){ how="declined"; break; } if(h!=="blocked")saved++; await new Promise(res=>setTimeout(res,250)); }
        if(how!=="declined")how="each-chosen";
      } else {
      const zip=await xaZip(files,w&&w.Blob);
      how=await w._miuDeliverRaw(zipName,zip);
      }
      if(how==="blocked"){
        /* this view will not take a zip: the files one by one, still named alike */
        for(const f of files){ const h=await w._miuDeliverRaw(f.name,f.blob); if(h!=="blocked"&&h!=="declined")saved++; }
        how="each";
      } else if(how!=="declined") saved=files.length;
    }catch(e){ log("export all zip:",e&&e.message||e); bad.push("the zip"); }
  }
  XA.saving=false;
  XA.msg=(how==="declined")?"Not saved — the download was declined.":
         (bad.length?("Saved "+saved+" of "+docs.length+" — not saved: "+bad.join(", ")+" (see that tab's status line)."):
         (how==="each"?("Saved all "+saved+" files one by one (this view would not take a zip)."):
          how==="each-chosen"?("Saved all "+saved+" PDF"+(saved===1?"":"s")+"."):("Saved all "+saved+" file"+(saved===1?"":"s")+" in one zip.")));
  xaRender();
  try{ const w=twin(byId(WS.active)); w._miuSay(XA.msg,!!bad.length||how==="declined"); }catch(e){}
  if(!bad.length&&how!=="declined")setTimeout(()=>{ if(XA.on&&!XA.saving)exportAllClose(); },1800);
}
