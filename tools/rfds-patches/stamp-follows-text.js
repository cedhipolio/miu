/* ===== Mark It Up v100 — the stamp wears the redline colour (appended to the RFDS app by tools/embed_rfds.py) =====
   Ced: "in rfds tool, changing the color of text should also change color of stamp". The stamp was drawn
   in a fixed red (STAMP_RED_HEX, made `let` by a PATCH); it now follows the redline colour picker, on
   screen and in the export, and a restored session's colour is picked up as it is loaded. */
;(function(){
  const inp=document.getElementById("c_text"); if(!inp)return;
  const sync=()=>{ const v=String(inp.value||"").trim(); if(/^#[0-9a-f]{6}$/i.test(v)&&v.toLowerCase()!==String(STAMP_RED_HEX).toLowerCase()){
    STAMP_RED_HEX=v.toLowerCase(); try{ layoutAnnos(); }catch(e){} } };
  inp.addEventListener("input",sync); inp.addEventListener("change",sync);
  /* a session restore writes the field's value without an event */
  let last=inp.value; setInterval(()=>{ if(inp.value!==last){ last=inp.value; sync(); } },800);
  sync();
})();
