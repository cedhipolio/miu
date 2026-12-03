/* ===== Mark It Up v1.103 — one stamp size in RFDS, one undo step (appended to the RFDS app by tools/embed_rfds.py) =====
   Ced: "resizing the cop stamp, this should also be just one step. ctrl z undoes all the resizing in one.
   apply this to rfds tool as well". As in Mark It Up (v100): resizing one stamp gives every stamp in the
   document that size (its scale, stScale), and each is placed again in clear space by the search a new
   stamp uses. The resize pushed one history step when it began; nothing after it pushes another, so a
   single Ctrl+Z puts every stamp back where and how it was. Stamps placed afterwards keep the size. */
let _miuStampK=1;
async function _miuPlaceStamp(a,docType){
  const P=S.pages[a.page]; if(!P)return;
  const W=P.w1||612, H=P.h1||792;
  stampFit(a);
  const sw=a.nw*W, sh=a.nh*H;
  const spot=await stampSpotFor(a.page,sw,sh,a.stPlace||"auto",docType);
  const c=spot||stampCorner("tr",sw,sh,W,H);
  a.nx=Math.max(0,Math.min(1-a.nw,c.dxl/W)); a.ny=Math.max(0,Math.min(1-a.nh,c.dyt/H));
}
async function _miuRescaleStamps(src){
  const k=(src&&src.stScale>0)?src.stScale:1;
  _miuStampK=k;
  const docType=stampDetectType(S.name||"");
  const all=allStamps();
  for(const a of all){ a.stScale=k; await _miuPlaceStamp(a,docType); }
  layoutAnnos(); try{ updateRail(); }catch(e){} try{ autosave(); }catch(e){}
  try{ setStatus(all.length+" stamp"+(all.length===1?"":"s")+" resized together and placed in clear space again — Ctrl+Z undoes it in one step."); }catch(e){}
}
;(function(){
  const rs0=startAnnoResize;
  startAnnoResize=function(ev,a){
    const r=rs0.apply(this,arguments);
    if(a&&a.kind==="stamp"){
      const k0=a.stScale;
      const up=()=>{ window.removeEventListener("pointerup",up,true);
        setTimeout(()=>{ if(a.stScale!==k0&&S.annos.indexOf(a)>=0)_miuRescaleStamps(a); },0); };
      window.addEventListener("pointerup",up,true);
    }
    return r;
  };
  /* a stamp placed after a resize keeps the size */
  const add0=addStamp;
  addStamp=async function(pi,fields,placement,docType,at){
    const a=await add0.apply(this,arguments);
    if(a&&_miuStampK!==1){ a.stScale=_miuStampK; if(at&&at.nx!=null)stampFit(a); else await _miuPlaceStamp(a,docType); }
    return a;
  };
})();
