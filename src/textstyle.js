/* =================================================================================================
   v1.114 — BOLD, ITALIC, UNDERLINE AND THE LETTER CASE, ON THE MINI TOOLBAR (Mark It Up, and appended to
   the RFDS tool by tools/embed_rfds.py, so both bars carry the same four controls).
   Ced: "add option to make the texts inside the textbox all caps or all lower case or all sentence case,
   add this is mini toolbar · add bold italic underline in mini toolbar as well in both tools · using bold
   italic underline even if the user did not change them in properties should still retain the property
   change when selecting new redline".

   · B / I / U act on every selected text — on the bar that pops on one mark (#annobar) and on the bar for a
     selection (#multibar). In Mark It Up bold and italic are FACES (the export writes the standard PDF
     fonts, which come as bold and italic cuts), so they swap the face exactly as the properties panel does;
     in the RFDS tool they are flags on the mark, drawn on screen and written with the matching Times face.
   · What you set there sticks: it becomes the style the NEXT redline of that tool is made with, the same
     as setting it in the tool's properties (Mark It Up: the tool's own style; RFDS: its text style).
   · Aa ▾ — UPPER CASE, lower case, Sentence case: rewrites the text of every selected mark, one undo step.
   ================================================================================================= */
(function(){
  "use strict";
  const MIU=(typeof tpFaceToggle==="function");
  const RF_KEY="rfds.textFace";
  const $id=id=>document.getElementById(id);
  const LOGX=(...a)=>{ try{ if(typeof LOG==="function")LOG(...a); }catch(e){} };
  const isText=a=>a&&a.kind!=="img"&&a.kind!=="stamp"&&!a.copRole&&a.maKind!=="shape"&&typeof a.text==="string";
  function selTexts(){
    try{
      const ids=new Set(); if(S.sel!=null)ids.add(S.sel); (S.selMulti||new Set()).forEach(i=>ids.add(i));
      return (S.annos||[]).filter(a=>ids.has(a.id)&&isText(a));
    }catch(e){ return []; }
  }
  /* ---- the three styles, read and written the way each tool keeps them ---- */
  const face=a=>String(a.font||"arial");
  const get={
    b:a=>MIU?/bold/.test(face(a)):!!a.bold,
    i:a=>MIU?/ital/.test(face(a)):!!a.ital,
    u:a=>!!a.uline
  };
  const set={
    b:(a,on)=>{ if(get.b(a)===on)return; if(MIU)a.font=tpFaceToggle(face(a),"bold"); else a.bold=on; },
    i:(a,on)=>{ if(get.i(a)===on)return; if(MIU)a.font=tpFaceToggle(face(a),"ital"); else a.ital=on; },
    u:(a,on)=>{ a.uline=!!on; }
  };
  /* ---- what the next redline is made with ---- */
  function rfFace(){ try{ return JSON.parse(localStorage.getItem(RF_KEY)||"{}")||{}; }catch(e){ return {}; } }
  function stick(k,on,marks){
    try{
      if(MIU){
        const tools=new Set();
        marks.forEach(a=>{ try{ const t=tpKindOfMark(a,false); if(t&&MA_TOOL_STYLES[t])tools.add(t); }catch(e){} });
        if(!tools.size&&MA_TOOL_STYLES.redline)tools.add("redline");
        tools.forEach(t=>{
          const st=MA_TOOL_STYLES[t]=Object.assign({},MA_TOOL_STYLES[t]||{});
          if(k==="u")st.uline=!!on;
          else { const f=String(st.font||"arial"), has=k==="b"?/bold/.test(f):/ital/.test(f);
                 if(has!==on)st.font=tpFaceToggle(f,k==="b"?"bold":"ital"); }
          try{ if(typeof maMarkOverride==="function")maMarkOverride(t,k==="u"?"uline":"font"); }catch(e){}
        });
        try{ maSaveToolStyles(); }catch(e){}
        /* the ribbon's fields hold the tool in hand's font: bring them up to date without restyling */
        try{ const cur=(typeof MA_STYLE_TOOL!=="undefined"&&MA_STYLE_TOOL)||maToolOf(); if(tools.has(cur))maShowToolStyle(cur); }catch(e){}
      } else {
        const f=rfFace(); f[{b:"bold",i:"ital",u:"uline"}[k]]=!!on;
        localStorage.setItem(RF_KEY,JSON.stringify(f));
      }
    }catch(e){ LOGX("text style not kept for new redlines:",e&&e.message); }
  }
  function redraw(){
    try{ layoutAnnos(); }catch(e){}
    try{ if(typeof drawAllLines==="function")drawAllLines(); }catch(e){}
    try{ if(typeof autosave==="function")autosave(); }catch(e){}
    try{ if(typeof positionBar==="function")positionBar(); }catch(e){}
    paint();
  }
  function toggle(k){
    const ms=selTexts(); if(!ms.length){ try{ setStatus("Select a text redline first.",true); }catch(e){} return; }
    const on=!ms.every(get[k]);
    try{ pushHistory(); }catch(e){}
    ms.forEach(a=>set[k](a,on));
    stick(k,on,ms);
    redraw();
    const nm={b:"Bold",i:"Italic",u:"Underline"}[k];
    try{ setStatus(nm+" "+(on?"on":"off")+" — "+ms.length+" redline"+(ms.length===1?"":"s")+". New redlines will be "+(on?"":"not ")+nm.toLowerCase()+" too."); }catch(e){}
  }
  /* ---- the letter case ---- */
  const CASES={
    upper:s=>s.toUpperCase(),
    lower:s=>s.toLowerCase(),
    sentence:s=>s.toLowerCase().replace(/(^\s*|[.!?]\s+|\n\s*)([a-z])/g,(m,p,c)=>p+c.toUpperCase()),
    /* v1.115 — Title Case: every word starts with a capital (Ced: "also add title case") */
    title:s=>s.toLowerCase().replace(/(^|[\s\-\/(\["'])([a-z])/g,(m,p,c)=>p+c.toUpperCase())
  };
  /* v1.115 — Ced: "in case, instead of dropdown, change them in realtime per click". Each click moves the
     selected text to the next case — UPPER → lower → Sentence → Title → UPPER — starting from whichever one
     the text is in now, so the first click always changes something you can see. */
  const ORDER=["upper","lower","sentence","title"];
  function caseOf(s){
    s=String(s||""); if(!/[a-z]/i.test(s))return null;
    for(const k of ORDER)if(CASES[k](s)===s)return k;
    return null;
  }
  function cycleCase(){
    const ms=selTexts(); if(!ms.length){ try{ setStatus("Select a text redline first.",true); }catch(e){} return; }
    const now=caseOf(ms.map(a=>a.text).join("\n"));
    let i=now?ORDER.indexOf(now):-1, next=ORDER[(i+1)%ORDER.length];
    /* a text where two cases read the same (one word, say) steps on until it actually changes */
    for(let n=0;n<ORDER.length&&ms.every(a=>CASES[next](a.text||"")===(a.text||""));n++){ i++; next=ORDER[(i+1)%ORDER.length]; }
    recase(next);
  }
  function recase(kind){
    const ms=selTexts(); if(!ms.length){ try{ setStatus("Select a text redline first.",true); }catch(e){} return; }
    try{ pushHistory(); }catch(e){}
    let n=0;
    ms.forEach(a=>{ const t=CASES[kind](a.text||""); if(t!==a.text){ a.text=t; n++; } });
    redraw();
    const nm={upper:"UPPER CASE",lower:"lower case",sentence:"Sentence case",title:"Title Case"}[kind];
    try{ setStatus(nm+" — "+n+" redline"+(n===1?"":"s")+" changed. Click Aa again for the next case."); }catch(e){}
    groups.forEach(g=>{ const c=g.querySelector("[data-tcase]"); if(c)c.title="Letter case — now "+nm+" (click for the next)"; });
  }
  /* ---- the buttons ---- */
  const BTN_CSS=".miu-ts b,.miu-ts i,.miu-ts u{font-family:Georgia,'Times New Roman',serif;font-size:13px;line-height:1;pointer-events:none}"+
    ".miu-ts i{font-style:italic;font-weight:600}.miu-ts u{text-decoration:underline;text-underline-offset:2px;font-weight:600}"+
    ".miu-ts.on{background:var(--accent,#3A8BD5)!important;color:#fff!important}"+
    ".miu-tcase{font-size:12px;font-weight:700;letter-spacing:-.02em}"+
    ".miu-casemenu{position:fixed;z-index:2147483000;display:flex;flex-direction:column;min-width:150px;padding:5px;border-radius:10px;"+
    "box-shadow:0 8px 24px rgba(0,0,0,.3);font:13px/1.2 system-ui,sans-serif}"+
    ".miu-casemenu button{all:unset;cursor:pointer;padding:7px 10px;border-radius:7px;display:flex;justify-content:space-between;gap:16px}"+
    ".miu-casemenu button:hover{background:color-mix(in srgb,currentColor 12%,transparent)}"+
    ".miu-casemenu button span{opacity:.55;font-size:11px}"+
    ".miu-tsfont{display:inline-flex;align-items:center}.miu-fontbtn{width:auto!important;min-width:64px;padding:0 10px!important;"+
    "border-radius:999px!important;font-size:12.5px;font-weight:600;white-space:nowrap}";
  function mkBtn(html,title,cls,fn){
    const b=document.createElement("button"); b.type="button"; b.className=cls; b.innerHTML=html; b.title=title; b.setAttribute("aria-label",title);
    b.addEventListener("mousedown",e=>e.preventDefault());              /* keep the selection and the caret */
    b.addEventListener("pointerdown",e=>e.stopPropagation());
    b.addEventListener("click",e=>{ e.preventDefault(); e.stopPropagation(); fn(b); });
    return b;
  }
  const groups=[];
  function build(bar,after){
    if(!bar||bar.querySelector(".miu-tsgrp"))return;
    const g=document.createElement("span"); g.className="miu-tsgrp"; g.style.display="contents";
    const sep=document.createElement("span"); sep.className="sep";
    const bb=mkBtn("<b>B</b>","Bold — selected text (new redlines too)","miu-ts",()=>toggle("b")); bb.dataset.ts="b";
    const bi=mkBtn("<i>I</i>","Italic — selected text (new redlines too)","miu-ts",()=>toggle("i")); bi.dataset.ts="i";
    const bu=mkBtn("<u>U</u>","Underline — selected text (new redlines too)","miu-ts",()=>toggle("u")); bu.dataset.ts="u";
    const bc=mkBtn("Aa","Letter case — each click: UPPER, lower, Sentence, Title","miu-tcase",()=>cycleCase()); bc.dataset.tcase="1";
    g.append(bb,bi,bu,bc);
    /* v1.115 — the font, for every selected text at once (Ced: "allow to also change the fonts when a lot of
       texts are selected in both tools"). On the selection bar in both tools, and on the RFDS mark bar,
       which had none; Mark It Up's mark bar already carries its own. */
    if(bar.id==="multibar"||!MIU){ const fs=document.createElement("span"); fs.className="miu-tsfont"; fs.dataset.tsfont="1"; g.append(fs); }
    g.append(sep);
    if(after&&after.parentNode===bar){
      /* after the size buttons and the separator that follows them */
      let ref=after.nextSibling; while(ref&&ref.nodeType!==1)ref=ref.nextSibling;
      if(ref&&ref.classList&&ref.classList.contains("sep"))bar.insertBefore(g,ref.nextSibling); else bar.insertBefore(g,after.nextSibling);
    } else bar.appendChild(g);
    groups.push(g);
  }
  /* ---- the font, for the whole selection ---- */
  const RF_FAMS=[["times","Times New Roman","'Times New Roman',Times,'Liberation Serif',serif"],
                 ["arial","Arial","Arial,Helvetica,'Liberation Sans',sans-serif"],
                 ["courier","Courier New","'Courier New',Courier,'Liberation Mono',monospace"]];
  const rfFam=a=>(a&&a.ffam)||"times";
  function setFont(k){
    const ms=selTexts(); if(!ms.length)return;
    try{ pushHistory(); }catch(e){}
    ms.forEach(a=>{
      if(MIU){ a.font=k; try{ if(typeof fitCellBox==="function")fitCellBox(a); }catch(e){} }
      else a.ffam=k;
    });
    redraw();
    const lbl=MIU?((typeof MARK_FONTS!=="undefined"&&MARK_FONTS[k]&&MARK_FONTS[k].label)||k):(RF_FAMS.find(f=>f[0]===k)||[0,k])[1];
    try{ setStatus("Font: "+lbl+" — "+ms.length+" redline"+(ms.length===1?"":"s")+"."); }catch(e){}
  }
  function rfFontMenu(anchor){
    document.querySelectorAll(".miu-casemenu").forEach(n=>n.remove());
    const m=document.createElement("div"); m.className="miu-casemenu"; m.setAttribute("role","menu");
    const bar=anchor.closest("#annobar,#multibar")||anchor.parentElement;
    try{ const cs=getComputedStyle(bar); m.style.background=cs.backgroundColor&&cs.backgroundColor!=="rgba(0, 0, 0, 0)"?cs.backgroundColor:"#1d2128"; m.style.color=cs.color; }catch(e){}
    const cur=selTexts().map(rfFam);
    RF_FAMS.forEach(([k,l,css])=>{ const b=document.createElement("button"); b.type="button"; b.setAttribute("role","menuitemradio");
      b.style.fontFamily=css; b.innerHTML=l+"<span>"+(cur.length&&cur.every(x=>x===k)?"✓":"")+"</span>";
      b.addEventListener("mousedown",e=>e.preventDefault()); b.onclick=e=>{ e.stopPropagation(); m.remove(); setFont(k); }; m.appendChild(b); });
    document.body.appendChild(m);
    const r=anchor.getBoundingClientRect();
    m.style.left=Math.max(8,Math.min(innerWidth-m.offsetWidth-8,r.left))+"px";
    m.style.top=(r.bottom+6+m.offsetHeight>innerHeight-8?r.top-6-m.offsetHeight:r.bottom+6)+"px";
    const away=ev=>{ if(!m.contains(ev.target)&&ev.target!==anchor){ m.remove(); document.removeEventListener("pointerdown",away,true); } };
    setTimeout(()=>document.addEventListener("pointerdown",away,true),0);
  }
  function paintFont(slot,ms){
    const key=MIU?(ms.length&&ms.every(a=>face(a)===face(ms[0]))?face(ms[0]):"")
                 :(ms.length&&ms.every(a=>rfFam(a)===rfFam(ms[0]))?rfFam(ms[0]):"");
    if(slot.dataset.k===key&&slot.firstChild)return;
    slot.dataset.k=key; slot.innerHTML="";
    if(MIU&&typeof tpFontPicker==="function"){
      try{ const pk=tpFontPicker(key||"arial",k=>setFont(k)); pk.classList.add("ab-fontpick"); slot.appendChild(pk);
        if(!key){ const l=pk.querySelector(".tp-fontname,.tp-fname,span"); if(l)l.textContent="Mixed"; } return; }catch(e){}
    }
    const lbl=key?(RF_FAMS.find(f=>f[0]===key)||[0,key])[1]:"Mixed";
    const b=mkBtn(lbl+" ▾","Font — every selected text","miu-fontbtn",x=>rfFontMenu(x));
    if(key)b.style.fontFamily=(RF_FAMS.find(f=>f[0]===key)||[0,0,""])[2];
    slot.appendChild(b);
  }
  function paint(){
    const ms=selTexts();
    groups.forEach(g=>{ const s=g.querySelector("[data-tsfont]"); if(s)paintFont(s,ms); });
    groups.forEach(g=>{
      /* never disabled: a selection made any way at all (a click, a key, a script) finds them ready */
      g.querySelectorAll("[data-ts]").forEach(b=>{ const k=b.dataset.ts; b.classList.toggle("on",!!ms.length&&ms.every(get[k])); });
    });
  }
  function install(){
    try{
      if(!$id("miuTsCss")){ const s=document.createElement("style"); s.id="miuTsCss"; s.textContent=BTN_CSS; (document.head||document.documentElement).appendChild(s); }
      const ab=$id("annobar"); if(ab)build(ab,ab.querySelector('[data-fs="1"]'));
      const mb=$id("multibar"); if(mb)build(mb,mb.querySelector('[data-mbfs="1"]'));
      paint();
    }catch(e){ LOGX("text style buttons not added:",e&&e.message); }
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",install); else install();
  ["pointerup","keyup"].forEach(ev=>document.addEventListener(ev,()=>setTimeout(paint,0),true));
  /* and whenever a bar comes up, so it opens showing the selection's own state */
  try{ const mo=new MutationObserver(()=>paint());
    ["annobar","multibar"].forEach(id=>{ const n=$id(id); if(n)mo.observe(n,{attributes:true,attributeFilter:["class","style"]}); }); }catch(e){}

  /* ---- RFDS: the flags drawn on screen, and given to every new redline ---- */
  if(!MIU){
    try{
      const lay0=layoutAnnos;
      layoutAnnos=function(){
        const r=lay0.apply(this,arguments);
        try{ (S.annos||[]).forEach(a=>{
          if(!a||!(a.bold||a.ital||a.uline||a.ffam||a._tsWas))return;
          const ed=document.querySelector('.anno[data-id="'+a.id+'"] .ed'); if(!ed)return;
          ed.style.fontWeight=a.bold?"700":""; ed.style.fontStyle=a.ital?"italic":""; ed.style.textDecoration=a.uline?"underline":"";
          const fam=RF_FAMS.find(f=>f[0]===a.ffam); ed.style.fontFamily=(fam&&a.ffam!=="times")?fam[2]:"";
          a._tsWas=!!(a.bold||a.ital||a.uline||a.ffam);
        }); }catch(e){}
        return r;
      };
      const add0=addText;
      addText=function(){
        const id=add0.apply(this,arguments);
        try{
          if(typeof _azApplying!=="undefined"&&_azApplying)return id;     /* Analyze's own redlines keep the form's look */
          const f=rfFace(); if(!(f.bold||f.ital||f.uline))return id;
          const a=(S.annos||[]).find(z=>z.id===id); if(!a||!isText(a))return id;
          if(f.bold)a.bold=true; if(f.ital)a.ital=true; if(f.uline)a.uline=true;
          setTimeout(()=>{ try{ layoutAnnos(); }catch(e){} },0);
        }catch(e){}
        return id;
      };
    }catch(e){ LOGX("RFDS text styles not wired:",e&&e.message); }
  }
  window.miuTextStyle={toggle,recase,cycleCase,setFont,paint,selTexts};
})();
