/* ===== Mark It Up v1.110 — the As-Built follows the Design, over an old redline too (appended by tools/embed_rfds.py) =====
   Ced: "the as built should always copy the design. if the design changed and there is a preoverlaid
   redline on top that is not the same, make sure to also change the asbuilt."
   `antReDerive` already copies every Design value to its As-Built partner — unless the As-Built is
   flagged as yours (_radAsBuiltEdited and the rest), and a flag, once set, held for ever: an As-Built typed
   in, or read off a redline already on the page (v1.109), stayed put while its Design moved on, and Apply
   left the old As-Built redline beside a new Design figure.
   Now each row remembers the Design values it last followed (`_desSeen`). When a Design value CHANGES —
   typed, mirrored, linked, or read off a redline — its As-Built partner's flag is dropped and the As-Built
   takes the new Design value; Apply then replaces the As-Built redline that no longer matches (v92). While
   the Design stays where it was, an As-Built you typed or a redline already on the page is kept. */
;(function(){
  if(typeof antReDerive!=="function")return;
  const run0=antReDerive;
  const PAIRS=[["radCenterAsBuilt","radCenterDesign","_radAsBuiltEdited"],
               ["azimuthAsBuilt","azimuthDesign","_azAsBuiltEdited"],
               ["mechDowntiltAsBuilt","mechDowntiltDesign","_mdAsBuiltEdited"],
               ["vendorAsBuilt","vendor","_venAsBuiltEdited"],
               ["modelAsBuilt","model","_modAsBuiltEdited"],
               ["tipHeightAsBuilt","tipHeight","_tipAsBuiltEdited"]];
  const dv=(r,k)=>String(r[k]==null?"":r[k]).trim();
  antReDerive=function(r){
    if(!r||typeof r!=="object")return run0.apply(this,arguments);
    const seen=r._desSeen;
    if(seen)PAIRS.forEach(([ab,des,flag])=>{
      if(seen[des]!==undefined&&seen[des]!==dv(r,des)&&r[flag]){ delete r[flag]; }
    });
    const n=run0.apply(this,arguments);
    const now={}; PAIRS.forEach(([ab,des])=>{ now[des]=dv(r,des); });
    r._desSeen=now;
    return n;
  };
  window.miuAsBuiltPairs=PAIRS;
})();
