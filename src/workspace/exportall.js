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
   · ◀ ▶ (and the arrow keys) walk the redlined pages: a page whose only marks are the COP stamp is not one.
     They run on from one document into the next.
   · "Save all" exports every open document with its own Export, one after the other, and says how it went.
   ===================================================================================================== */
const XA={on:false,docs:[],seq:[],i:-1,doc:null,seen:new Set(),saving:false,msg:"",timer:null};
const XA_ORDER={"RFDS":0,"CDs":1,"Mount Analysis":2,"Structural Analysis":3};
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
  XA.docs=xaCollect();
  if(XA.docs.length<1)return;
  XA.seq=[]; XA.docs.forEach(d=>d.pages.forEach(p=>XA.seq.push({id:d.id,page:p})));
  XA.on=true; XA.saving=false; XA.msg=""; XA.seen=new Set();
  const here=XA.seq.findIndex(e=>e.id===WS.active);
  clearInterval(XA.timer); XA.timer=setInterval(()=>{ try{ xaSync(); }catch(e){} },400);
  if(XA.seq.length)xaGo(here>=0?here:0);
  else { XA.i=-1; XA.doc=XA.docs[0].id; xaRender(); }
}
function exportAllClose(){
  XA.on=false; clearInterval(XA.timer); XA.timer=null;
  WS.tabs.forEach(t=>{ const d=tdoc(t); if(!d)return; const p=d.getElementById("miuXa"); if(p)p.remove();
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
function xaRender(){
  if(!XA.on)return;
  const t=byId(WS.active), d=tdoc(t); if(!d||!d.body)return;
  WS.tabs.forEach(o=>{ if(o!==t){ const od=tdoc(o), p=od&&od.getElementById("miuXa"); if(p)p.remove(); } });
  if(!d.getElementById("miuXaCss")){
    const st=d.createElement("style"); st.id="miuXaCss";
    st.textContent=
      "#miuXa{position:fixed;left:50%;bottom:64px;transform:translateX(-50%);z-index:2147482500;width:min(620px,calc(100vw - 32px));"+
        "box-sizing:border-box;padding:12px 14px 12px;border-radius:18px;font:13px/1.35 system-ui,-apple-system,'Segoe UI',sans-serif;"+
        "box-shadow:0 18px 48px rgba(0,0,0,.38),0 2px 6px rgba(0,0,0,.2)}"+
      "#miuXa .xa-hd{display:flex;align-items:baseline;gap:10px;margin:0 0 9px}#miuXa .xa-hd b{font-size:14px}"+
      "#miuXa .xa-hd span{opacity:.7;font-size:12px;flex:1;min-width:0}"+
      "#miuXa button{cursor:pointer;font:inherit;border:0}#miuXa button:disabled{opacity:.45;cursor:default}"+
      "#miuXa .xa-x{background:none;color:inherit;font-size:18px;line-height:1;opacity:.7;padding:0 2px}"+
      "#miuXa .xa-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px}"+
      "#miuXa .xa-tab{display:inline-flex;align-items:center;gap:7px;padding:6px 11px;border-radius:999px;font-weight:600;font-size:12.5px}"+
      "#miuXa .xa-tab .n{min-width:18px;padding:1px 6px;border-radius:999px;font-size:11px;background:rgba(127,127,127,.22);text-align:center}"+
      "#miuXa .xa-tab.on{outline:2px solid #3d7bfd;outline-offset:1px}"+
      "#miuXa .xa-tab .ok{color:#28a745;font-weight:800}"+
      "#miuXa .xa-nav{display:flex;align-items:center;gap:10px;margin:0 0 10px}"+
      "#miuXa .xa-arrow{width:38px;height:34px;border-radius:12px;font-size:15px;font-weight:700}"+
      "#miuXa .xa-where{flex:1;text-align:center;min-width:0}#miuXa .xa-where b{font-size:15px}"+
      "#miuXa .xa-where small{display:block;opacity:.72;font-size:12px;margin-top:2px}"+
      "#miuXa .xa-ft{display:flex;align-items:center;gap:8px}#miuXa .xa-msg{flex:1;font-size:12px;opacity:.85;min-width:0}"+
      "#miuXa .xa-btn{padding:8px 14px;border-radius:999px;font-weight:600}"+
      "#miuXa .xa-save{background:#3d7bfd!important;color:#fff!important}"+
      ".page.miu-xa-cur{outline:3px solid #3d7bfd!important;outline-offset:5px;box-shadow:0 0 0 9px rgba(61,123,253,.16)!important}";
    d.head.appendChild(st);
  }
  let p=d.getElementById("miuXa");
  if(!p){
    p=d.createElement("div"); p.id="miuXa"; p.setAttribute("role","dialog"); p.setAttribute("aria-label","Review before saving all");
    d.body.appendChild(p);
    p.addEventListener("pointerdown",e=>e.stopPropagation());
    p.addEventListener("click",e=>{
      const b=e.target.closest("button"); if(!b||b.disabled)return;
      e.preventDefault(); e.stopPropagation();
      if(b.classList.contains("xa-x")||b.classList.contains("xa-cancel"))return exportAllClose();
      if(b.classList.contains("xa-prev"))return xaGo(XA.i-1);
      if(b.classList.contains("xa-next"))return xaGo(XA.i<0?XA.seq.findIndex(q=>(XA.docs.findIndex(x=>x.id===q.id))>(XA.docs.findIndex(x=>x.id===XA.doc))):XA.i+1);
      if(b.classList.contains("xa-save"))return xaSaveAll();
      if(b.dataset.id)return xaPickDoc(b.dataset.id);
    });
    if(!d.__miuXaKeys){ d.__miuXaKeys=true;
      d.addEventListener("keydown",e=>{
        if(!XA.on||XA.saving||!d.getElementById("miuXa"))return;
        const ae=d.activeElement;
        if(ae&&(ae.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)))return;
        if(e.key==="ArrowRight"||e.key==="ArrowLeft"){
          e.preventDefault(); e.stopImmediatePropagation();
          const nb=d.querySelector("#miuXa ."+(e.key==="ArrowRight"?"xa-next":"xa-prev")); if(nb&&!nb.disabled)nb.click();
        } else if(e.key==="Escape"){ e.preventDefault(); e.stopImmediatePropagation(); exportAllClose(); }
      },true);
    }
  }
  /* the panel wears the tool's own chrome: the ribbon's surface, the log pill's buttons */
  try{
    const tb=d.getElementById("toolbar")||d.getElementById("miniBar"), lg=d.getElementById("logBtn");
    const cs=tb&&d.defaultView.getComputedStyle(tb), bs=lg&&d.defaultView.getComputedStyle(lg);
    if(cs){ p.style.background=cs.backgroundColor&&cs.backgroundColor!=="rgba(0, 0, 0, 0)"?cs.backgroundColor:""; p.style.color=cs.color; }
    p.__btn=bs?{bg:bs.backgroundColor,fg:bs.color,sh:bs.boxShadow}:null;
  }catch(e){}
  if(!p.style.background){ p.style.background="#1e2230"; p.style.color="#eef1f7"; }
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const cur=XA.docs.find(x=>x.id===XA.doc)||XA.docs[0];
  const done=dc=>dc.pages.length&&dc.pages.every(pg=>XA.seen.has(dc.id+"|"+pg));
  const tabs=XA.docs.map(dc=>'<button type="button" class="xa-tab'+(cur&&dc.id===cur.id?" on":"")+'" data-id="'+dc.id+'" title="'+esc(dc.name)+'">'+
      esc(dc.label)+'<span class="n">'+dc.pages.length+'</span>'+(done(dc)?'<span class="ok" title="Every redlined page looked at">✓</span>':"")+'</button>').join("");
  let where;
  if(XA.i>=0&&XA.seq[XA.i]){
    const e=XA.seq[XA.i], dc=XA.docs.find(x=>x.id===e.id)||{pages:[]};
    const j=dc.pages.indexOf(e.page)+1;
    let total=0, marks=0;
    try{ const w=twin(byId(e.id)); total=w._miuReview.pageCount(); marks=w._miuReview.marksOn(e.page); }catch(err){}
    where='<b>Page '+(e.page+1)+(total?' <span style="opacity:.6;font-weight:500">of '+total+'</span>':"")+'</b>'+
          '<small>Redlined page '+j+' of '+dc.pages.length+' in '+esc(dc.label)+(marks?' · '+marks+' mark'+(marks===1?"":"s"):"")+
          ' · '+(XA.i+1)+' of '+XA.seq.length+' overall</small>';
  } else {
    where='<b>'+esc(cur?cur.label:"")+'</b><small>No redlines in this document — it will be saved as it is.</small>';
  }
  const n=XA.docs.length;
  p.innerHTML=
    '<div class="xa-hd"><b>Review before saving all</b><span>Check every redlined page, then save all '+n+' file'+(n===1?"":"s")+' at once.</span>'+
      '<button type="button" class="xa-x" title="Close (Esc)" aria-label="Close">×</button></div>'+
    '<div class="xa-tabs" role="tablist">'+tabs+'</div>'+
    '<div class="xa-nav"><button type="button" class="xa-arrow xa-prev" title="Previous redlined page (←)" aria-label="Previous redlined page">◀</button>'+
      '<div class="xa-where">'+where+'</div>'+
      '<button type="button" class="xa-arrow xa-next" title="Next redlined page (→)" aria-label="Next redlined page">▶</button></div>'+
    '<div class="xa-ft"><span class="xa-msg">'+esc(XA.msg)+'</span>'+
      '<button type="button" class="xa-btn xa-cancel">Cancel</button>'+
      '<button type="button" class="xa-btn xa-save">Save all '+n+' file'+(n===1?"":"s")+'</button></div>';
  const B=p.__btn;
  if(B)p.querySelectorAll(".xa-tab,.xa-arrow,.xa-cancel").forEach(b=>{ b.style.background=B.bg; b.style.color=B.fg; if(B.sh&&B.sh!=="none")b.style.boxShadow=B.sh; });
  const curDocIx=XA.docs.findIndex(x=>x.id===XA.doc);
  const prev=p.querySelector(".xa-prev"), next=p.querySelector(".xa-next");
  prev.disabled=XA.saving||!(XA.i>0||(XA.i<0&&XA.seq.some(q=>XA.docs.findIndex(x=>x.id===q.id)<curDocIx)));
  next.disabled=XA.saving||!(XA.i>=0?XA.i<XA.seq.length-1:XA.seq.some(q=>XA.docs.findIndex(x=>x.id===q.id)>curDocIx));
  if(XA.i<0&&!prev.disabled)prev.onclick=ev=>{ ev.stopPropagation(); let k=-1; XA.seq.forEach((q,ix)=>{ if(XA.docs.findIndex(x=>x.id===q.id)<curDocIx)k=ix; }); if(k>=0)xaGo(k); };
  p.querySelectorAll("button").forEach(b=>{ if(XA.saving&&!b.classList.contains("xa-x"))b.disabled=true; });
}
async function xaSaveAll(){
  if(XA.saving)return;
  XA.saving=true;
  const docs=XA.docs.slice(), bad=[];
  let ok=0;
  for(let k=0;k<docs.length;k++){
    const dc=docs[k], t=byId(dc.id), w=twin(t);
    XA.msg="Saving "+(k+1)+" of "+docs.length+" — "+dc.label+"…"; xaRender();
    if(!t||!w||!w._miuReview){ bad.push(dc.label); continue; }
    try{ w._miuReview.clear(); }catch(e){}
    let r=null;
    try{ r=await w._miuReview.exportNow(); }catch(e){ r={ok:false,msg:String(e&&e.message||e)}; }
    if(r&&r.ok)ok++; else { bad.push(dc.label); log("export all:",dc.label,"—",r&&r.msg); }
    await new Promise(res=>setTimeout(res,350));
  }
  XA.saving=false;
  XA.msg=bad.length?("Saved "+ok+" of "+docs.length+" — not saved: "+bad.join(", ")+" (see that tab's status line)."):
                    ("Saved all "+ok+" file"+(ok===1?"":"s")+".");
  xaRender();
  try{ const w=twin(byId(WS.active)); w._miuSay(XA.msg,!!bad.length); }catch(e){}
  if(!bad.length)setTimeout(()=>{ if(XA.on&&!XA.saving)exportAllClose(); },1800);
}
