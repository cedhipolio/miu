/* =================================================================================================
   v1.113 — SAVING, RECOVERING AND SAVING-BY-KEY, MADE DEPENDABLE (Mark It Up, and appended to the RFDS
   tool by tools/embed_rfds.py, so both run the same code).

   Ced: "the tool fails the backup sometimes. the recover does not appear once refreshing, and the auto
   save fails … also the indication of save is not showing well. also reinforce shortcuts, ctrl s is not
   working sometimes along with other shortcuts".

   1 · THE BROWSER'S BIG STORE. Saves went to localStorage (or the artifact host's storage): about 5MB for
       the whole site, shared by every tab and both tools. A document with photos, or three documents
       with Analyze results, filled it — and from then on saves were trimmed or refused. IndexedDB holds
       hundreds of megabytes; every save now goes there first, and small saves are ALSO written where
       they always were, so an older build (or a browser without IndexedDB) still finds them. A read
       takes the newest of all of them. The `store` object both tools already use is extended in place,
       so every caller — autosave, Save, version backups, the recover prompt — gets it at once.
   2 · THE SAVE YOU CAN SEE. The corner flash was a bare tick for a second and a half. It now says what
       happened and when — "Saved · 9:44 AM", "Saved · trimmed", "Not saved" — and stays long enough to
       be read.
   3 · CTRL+S ALWAYS SAVES (and Ctrl+E always exports). The shortcut stood aside while the caret was in
       a redline or a panel field — and stood aside without stopping the browser, which then offered to
       save the web page. It is claimed first now, in every state, before anything else can swallow it.
   4 · A SESSION THAT COMES BACK. When the workspace reopens the documents of the last session after a
       refresh (workspace tail.js), each one is opened with `__miuAutoRecover` set, so its redlines saved
       in this browser come straight back without a second question.
   ================================================================================================= */
const MIU_IDB=(function(){
  let dbp=null, dead=false;
  function open(){
    if(dead)return Promise.resolve(null);
    if(dbp)return dbp;
    dbp=new Promise(res=>{
      try{
        const r=indexedDB.open("miu-store",1);
        r.onupgradeneeded=()=>{ try{ r.result.createObjectStore("kv"); }catch(e){} };
        r.onsuccess=()=>res(r.result);
        r.onerror=()=>{ dead=true; res(null); };
        r.onblocked=()=>{};
      }catch(e){ dead=true; res(null); }
    });
    return dbp;
  }
  function req(mode,fn){
    return open().then(db=>{
      if(!db)throw new Error("IndexedDB is not available here");
      return new Promise((res,rej)=>{
        let rq;
        try{ const t=db.transaction("kv",mode); rq=fn(t.objectStore("kv"));
          t.oncomplete=()=>res(rq?rq.result:undefined); t.onerror=()=>rej(t.error); t.onabort=()=>rej(t.error||new Error("aborted")); }
        catch(e){ rej(e); }
      });
    });
  }
  return {
    get:k=>req("readonly",s=>s.get(k)).then(v=>v==null?null:v).catch(()=>null),
    set:(k,v)=>req("readwrite",s=>s.put(v,k)),
    del:k=>req("readwrite",s=>s.delete(k)).catch(()=>{}),
    keys:p=>req("readonly",s=>s.getAllKeys()).then(a=>(a||[]).map(String).filter(k=>!p||k.indexOf(p)===0)).catch(()=>[]),
    usable:()=>open().then(db=>!!db)
  };
})();
(function(){
  "use strict";
  const LOGX=(...a)=>{ try{ if(typeof LOG==="function")LOG(...a); }catch(e){} };
  /* ---------------- 1 · the store ---------------- */
  try{
    if(typeof store!=="undefined"&&store&&!store.__idb){
      const s0={set:store.set.bind(store),get:store.get.bind(store),keys:store.keys.bind(store),remove:store.remove.bind(store)};
      const SMALL=600000;                     /* small enough to keep a second copy in the old place */
      const ts=v=>{ try{ return (typeof _tsOf==="function")?_tsOf(v):0; }catch(e){ return 0; } };
      store.set=async function(k,v){
        let idbOk=false;
        try{ await MIU_IDB.set(k,v); idbOk=true; }catch(e){}
        if(!idbOk||String(v).length<SMALL){
          try{ await s0.set(k,v); }
          catch(e){ if(!idbOk)throw e; }       /* the old place is full — IndexedDB has it, so it is saved */
        } else {
          /* a big entry lives in IndexedDB only; an older copy in localStorage must not keep the quota */
          try{ localStorage.removeItem(k); }catch(e){}
        }
      };
      store.get=async function(k){
        let a=null, b=null;
        try{ a=await s0.get(k); }catch(e){}
        try{ b=await MIU_IDB.get(k); }catch(e){}
        if(a==null)return b; if(b==null)return a;
        return ts(b)>=ts(a)?b:a;
      };
      store.keys=async function(p){
        const out=new Set();
        try{ (await s0.keys(p)).forEach(k=>out.add(k)); }catch(e){}
        try{ (await MIU_IDB.keys(p)).forEach(k=>out.add(k)); }catch(e){}
        return [...out];
      };
      store.remove=async function(k){
        let ok=false;
        try{ ok=await s0.remove(k); }catch(e){}
        try{ await MIU_IDB.del(k); ok=true; }catch(e){}
        return ok;
      };
      store.__idb=true;
      MIU_IDB.usable().then(ok=>LOGX(ok?"Saving to this browser's large store (IndexedDB), with a copy of small saves in local storage"
                                         :"IndexedDB is not available here — saving to local storage only"));
    }
  }catch(e){ LOGX("store upgrade skipped",e&&e.message); }

  /* ---------------- 2 · the save you can see ---------------- */
  try{
    if(typeof saveFlash==="function"&&!saveFlash.__k){
      const f0=saveFlash;
      const css=document.createElement("style"); css.id="miuSaveFlashCss";
      css.textContent="#saveFlash{padding:6px 12px 6px 9px!important;gap:8px!important;font-size:12.5px!important;font-weight:600!important;"+
        "box-shadow:0 6px 20px rgba(0,0,0,.28)!important;letter-spacing:.01em}"+
        "#saveFlash #saveFlashMark{display:inline-grid;place-items:center;width:18px;height:18px;border-radius:50%;"+
        "background:color-mix(in srgb,currentColor 16%,transparent);font-size:12px!important}"+
        "#saveFlash #saveFlashTxt{white-space:nowrap}";
      (document.head||document.documentElement).appendChild(css);
      saveFlash=function(mark,tone,why){
        const r=f0.apply(this,arguments);
        try{
          const box=document.getElementById("saveFlash"), t=document.getElementById("saveFlashTxt");
          const when=(typeof _fmtSaved==="function")?_fmtSaved(Date.now()):new Date().toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});
          if(t)t.textContent=tone==="bad"?"Not saved":(tone==="warn"?"Saved · trimmed · "+when:"Saved · "+when);
          if(box){ clearTimeout(box.__miuT); clearTimeout(typeof _flashT!=="undefined"?_flashT:0);
            box.classList.add("show");
            box.__miuT=setTimeout(()=>box.classList.remove("show"), tone==="bad"?6000:(tone?4000:2600)); }
        }catch(e){}
        return r;
      };
      saveFlash.__k=true;
    }
  }catch(e){}

  /* ---------------- 3 · Ctrl+S saves, Ctrl+E exports — whatever has the caret ---------------- */
  window.addEventListener("keydown",e=>{
    if(!(e.ctrlKey||e.metaKey)||e.altKey||e.shiftKey)return;
    const k=String(e.key||"").toLowerCase(), c=String(e.code||"");
    const isS=(k==="s"||c==="KeyS"), isE=(k==="e"||c==="KeyE");
    if(!isS&&!isE)return;
    if(document.querySelector(".sk-edit"))return;          /* the picture editor keeps its own keys */
    e.preventDefault(); e.stopImmediatePropagation();
    const hasDoc=(typeof S!=="undefined"&&S&&S.doc);
    if(!hasDoc){ try{ setStatus(isS?"Open a PDF first — there is nothing to save yet.":"Open a PDF first — there is nothing to export yet.",true); }catch(_){} return; }
    /* a redline being typed: its text goes in with the save */
    try{ const ae=document.activeElement; if(ae&&ae.classList&&ae.classList.contains("ed"))ae.dispatchEvent(new Event("input",{bubbles:true})); }catch(_){}
    const b=document.getElementById(isS?"saveBtn":"dlPdf");
    if(b&&!b.disabled){ try{ b.click(); }catch(err){ try{ setStatus((isS?"Save":"Export")+" failed: "+(err&&err.message||err),true); }catch(_){} } }
    else if(isS&&typeof manualSave==="function"){ manualSave(); }
    else { try{ setStatus(isS?"Nothing to save yet.":"The export is not ready yet.",true); }catch(_){} }
  },true);

  /* ---------------- 4 · a session coming back answers its own questions ---------------- */
  try{
    if(typeof uiConfirm==="function"&&!uiConfirm.__k){
      const c0=uiConfirm;
      uiConfirm=function(opts){
        if(window.__miuAutoRecover&&opts&&/^Recover redlines/i.test(String(opts.title||"")))return Promise.resolve("yes");
        return c0.apply(this,arguments);
      };
      uiConfirm.__k=true;
    }
    if(typeof _offerBrowserCopy==="function"&&!_offerBrowserCopy.__k){
      const o0=_offerBrowserCopy;
      _offerBrowserCopy=function(){
        const r=o0.apply(this,arguments);
        if(window.__miuAutoRecover){ try{ const u=document.querySelector("#miuPrevNote .ds-btn:not(.ds-btn-ghost)"); if(u)u.click(); }catch(e){} }
        return r;
      };
      _offerBrowserCopy.__k=true;
    }
  }catch(e){}
})();
