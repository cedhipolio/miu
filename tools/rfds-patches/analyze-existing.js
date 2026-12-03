/* ===== Mark It Up v1.109 — Analyze reads the redlines already on the RFDS (appended by tools/embed_rfds.py) =====
   Ced: "when you populate an rfds already redlined with the tool, make sure to take those redlines into
   consideration and already apply those existing redlines to the tables in analyze rfds."
   A reopened RFDS brings its redlines back as marks, but Analyze read only the printed page, so its
   tables showed the printed values as if nothing had been corrected — and a second Apply would have
   offered to redo the work. Analyze now reads the document twice when it carries redlines: once as
   printed (that stays the ORIGINAL every table compares against, and what "Restore default" returns to),
   and once with each redline's text standing in for the printed text it covers. Every value that
   differs between the two is written into the tables as an edit — so the tables open already showing the
   corrections, the report says "X instead of Y" for them, and Apply leaves the existing redlines alone
   (v92: a redline that already reads the value is kept). A partial re-read of chosen pages is unchanged. */
;(function(){
  const run0=analyzeRFDS;
  const isRed=a=>a&&a.kind!=="img"&&a.kind!=="stamp"&&!a.st&&a.page!=null&&String(a.text||"").trim().length>0;
  const TEXT_CACHES=["_lines","_colFrame","_rfHdrX","_ecQtyX"];
  const dropCaches=pis=>pis.forEach(pi=>{ const P=S.pages[pi]; if(P)TEXT_CACHES.forEach(k=>{ try{ delete P[k]; }catch(e){} }); });
  function substitute(){
    const saved=new Map(), byPage=new Map();
    S.annos.filter(isRed).forEach(a=>{ if(!byPage.has(a.page))byPage.set(a.page,[]); byPage.get(a.page).push(a); });
    byPage.forEach((marks,pi)=>{
      const P=S.pages[pi]; if(!P||!P.items)return;
      saved.set(pi,P.items);
      const items=P.items.map(t=>Object.assign({},t));
      marks.forEach(a=>{
        const x0=a.nx, y0=a.ny, x1=a.nx+(a.nw||0), y1=a.ny+(a.nh||a.lineNh||0.012);
        const hit=items.filter(t=>{ if(!String(t.str||"").trim())return false;
          const cx=t.nx+(t.nw||0)/2, cy=t.ny+(t.nh||0)/2;
          return cx>=x0-0.001&&cx<=x1+0.001&&cy>=y0-0.004&&cy<=y1+0.004; });
        if(!hit.length)return;
        hit.sort((p,q)=>(p.ny-q.ny)||(p.nx-q.nx));
        hit[0].str=String(a.text).replace(/\s*\n\s*/g," ").trim();
        hit.slice(1).forEach(t=>{ t.str=""; });
      });
      P.items=items;
    });
    dropCaches([...byPage.keys()]);
    return ()=>{ saved.forEach((it,pi)=>{ S.pages[pi].items=it; }); dropCaches([...saved.keys()]); };
  }
  /* copy every editable value that the redlined reading changed; the originals (orig*, _orig*, printed),
     the geometry and the tool's own bookkeeping (anything starting "_") stay the printed reading's */
  const SKIP=k=>k.charAt(0)==="_"||/^orig/i.test(k)||k==="printed"||k==="page"||k==="pagesFor"||k==="scope"||k==="scopeAll"||k==="notesPages"||k==="anchor"||k==="afterAnchor";
  function merge(a,b){
    let n=0;
    if(Array.isArray(a)&&Array.isArray(b)){
      if(a.length!==b.length)return 0;
      for(let i=0;i<a.length;i++){
        if(a[i]&&b[i]&&typeof a[i]==="object")n+=merge(a[i],b[i]);
      }
      return n;
    }
    if(!a||!b||typeof a!=="object"||typeof b!=="object")return 0;
    Object.keys(b).forEach(k=>{
      if(SKIP(k))return;
      const va=a[k], vb=b[k];
      if(vb&&typeof vb==="object"){ if(va&&typeof va==="object")n+=merge(va,vb); return; }
      if((typeof vb==="string"||typeof vb==="number")&&String(va==null?"":va).trim()!==String(vb).trim()&&String(vb).trim()!==""){
        a[k]=vb; n++;
      }
    });
    return n;
  }
  /* an antenna row keeps the printed cells by their label (`fields`) and the values the tool works
     with under their own names, which the Design→As-Built link may have refilled from the design
     figure. A redline read off the page is the value — under its own name, and marked as yours so the
     link does not put the design figure back over it. */
  const FLAG={radCenterAsBuilt:"_radAsBuiltEdited",azimuthAsBuilt:"_azAsBuiltEdited",mechDowntiltAsBuilt:"_mdAsBuiltEdited",
              vendorAsBuilt:"_venAsBuiltEdited",modelAsBuilt:"_modAsBuiltEdited",tipHeightAsBuilt:"_tipAsBuiltEdited"};
  const ANT=["antennaPosition","antennaExisting","antennaDecom"];
  analyzeRFDS=async function(filterSet){
    const partialReread=!!(filterSet&&filterSet.size>0&&S.analysis);
    const reds=(S.annos||[]).filter(isRed);
    await run0(filterSet);
    if(partialReread||!reds.length||!S.analysis)return;
    const A1=S.analysis;
    const printedFields={}; ANT.forEach(k=>{ printedFields[k]=(A1[k]||[]).map(r=>Object.assign({},r.fields||{})); });
    const hist=_azHist.slice(), fut=_azFuture.slice();
    const restore=substitute();
    let A2=null;
    try{ S.analysis=null; await run0(filterSet); A2=S.analysis; }
    catch(e){ try{ LOG("Analyze (redlined reading) failed: "+e.message); }catch(_){} }
    finally{ restore(); S.analysis=A1; _azHist=hist; _azFuture=fut; }
    /* v1.110 — WHAT THE REDLINES SAY STAYS SAID. Ced: "RF inventory added redlines are not reflecting on
       the table when it is already on document." They were read — and then every render put them back:
       models, vendors and positions are resolved from a document-wide correction map unless the ROW holds
       its own (`_ownFix`, `_ownVendor`, `_ownPos`), and a value read off the page had neither, so
       syncModels returned it to the printed model. Every slot is read before the merge and after it; one
       that a redline changed becomes that row's own value, exactly as if it had been typed into it. */
    const slots=[];
    const tblSlots=(T,tag)=>{ if(!T||!T.rows)return; const mc=rfModelCol(T.columns||[]); if(!mc)return;
      T.rows.forEach(r=>{ if(r.inserted||!r.cells)return; slots.push({tag,get:()=>String(r.cells[mc]==null?"":r.cells[mc]),own:v=>{ r._ownFix=v; }}); }); };
    try{
      (A1.designSummary||[]).forEach(r=>{ if(!r.inserted)slots.push({tag:"model",get:()=>String(r.model==null?"":r.model),own:v=>{ r._ownFix=v; }}); });
      (A1.equipmentCalc||[]).forEach(r=>{ slots.push({tag:"model",get:()=>String(r.model==null?"":r.model),own:v=>{ r._ownFix=v; }}); });
      ANT.forEach(k=>(A1[k]||[]).forEach(r=>{ slots.push({tag:"model",get:()=>String(r.model==null?"":r.model),own:v=>{ r._ownFix=v; }}); }));
      tblSlots(A1.rfInventory,"model"); tblSlots(A1.ecTable,"model");
    }catch(e){}
    const S0=slots.map(s=>s.get());
    let V0=[], P0=[], vs=[], ps=[];
    S.analysis=A1;
    try{ vs=vendorSlots(); V0=vs.map(s=>s.get()); }catch(e){ vs=[]; }
    try{ ps=posSlots(); P0=ps.map(s=>s.get()); }catch(e){ ps=[]; }
    /* the Design values as printed: a Design a redline changes moves its As-Built with it
       (asbuilt-follows-design.js), over an As-Built redline that says something else */
    const DES=["radCenterDesign","azimuthDesign","mechDowntiltDesign","vendor","model","tipHeight"];
    ANT.forEach(k=>(A1[k]||[]).forEach(r=>{ const o={}; DES.forEach(d=>{ o[d]=String(r[d]==null?"":r[d]).trim(); }); r._desSeen=o; }));
    let n=A2?merge(A1,A2):0;
    if(A2)ANT.forEach(k=>{
      const R1=A1[k]||[], R2=A2[k]||[]; if(R1.length!==R2.length)return;
      R1.forEach((r,i)=>{ const f2=(R2[i]&&R2[i].fields)||{}, pf=printedFields[k][i]||{};
        Object.keys(f2).forEach(lbl=>{ const key=antKeyForLabel(lbl); if(!key)return;
          const v=String(f2[lbl]==null?"":f2[lbl]).trim(), printed=String(pf[lbl]==null?"":pf[lbl]).trim();
          if(v&&v!==printed&&String(r[key]==null?"":r[key]).trim()!==v){ r[key]=v; if(FLAG[key])r[FLAG[key]]=true; n++; } }); });
    });
    /* v1.110 — a Design Summary sector is read through normSector, which keeps one letter: a redline
       reading "A | C" came back as "A". The sector is taken from the redline on the row's sector cell
       itself, as written. */
    if(A2)(A1.designSummary||[]).forEach(r=>{
      const g=r._g&&r._g.sector; if(!g||r.inserted)return;
      const pi=(typeof r.page==="number")?r.page:r._page;
      const cx=g.nx+(g.nw||0)/2, cy=g.ny+(g.nh||0)/2;
      const m=reds.find(a=>a.page===pi&&cx>=a.nx-0.001&&cx<=a.nx+(a.nw||0)+0.001&&cy>=a.ny-0.004&&cy<=a.ny+(a.nh||a.lineNh||0.012)+0.004);
      if(!m)return;
      const v=String(m.text).replace(/\s*\n\s*/g," ").trim();
      if(v&&v!==String(r.sector||"")){ r.sector=v; n++; }
    });
    slots.forEach((s,i)=>{ const v=s.get(); if(v!==S0[i]&&v.trim())s.own(v); });
    vs.forEach((s,i)=>{ const v=s.get(); if(v!==V0[i]&&v.trim()&&s.row)s.row._ownVendor=v; });
    ps.forEach((s,i)=>{ const v=s.get(); if(v!==P0[i]&&v.trim()&&s.row)s.row._ownPos=v; });
    try{ renderAnalyze(); azUpdateHistButtons(); }catch(e){}
    try{ LOG("Analyze: "+n+" value(s) taken from the redlines already on the document"); }catch(e){}
    if(n)try{ setStatus("Analyzed the RFDS — "+n+" value"+(n===1?"":"s")+" already redlined on the document "+(n===1?"is":"are")+" in the tables as corrections."); }catch(e){}
  };
})();
