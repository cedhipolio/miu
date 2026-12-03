/* ===== Mark It Up v94 — what the workspace needs to route a document (appended to the RFDS app by tools/embed_rfds.py) =====
   Ced: "auto read the pdf, if it is an rfds, auto change to rfds, otherwise, if it isnt rfds, go to miu".
   The workspace reads the open document's name, first pages' text and bytes through this, decides which
   tool it belongs in, and moves it there if it was opened in the other one. */
function _miuHandoff(){
  if(!S.doc||!S.docBytes||!S.pages||!S.pages.length)return null;
  const n=Math.min(8,S.pages.length), txt=[];
  for(let i=0;i<n;i++){ const P=S.pages[i]; if(P&&P.items)txt.push(P.items.map(t=>String(t.str||"")).join(" ")); }
  return {bytes:S.docBytes,name:String(S.name||"document"),text:txt.join("\n"),
          marks:(S.annos||[]).length+(S.lines||[]).length,ready:S.pages.slice(0,Math.min(3,S.pages.length)).every(P=>P&&P.items)};
}
/* v97 — and the text straight from the PDF, so the decision does not wait on (or miss) pages the tool
   has not read yet: the first twelve pages, through pdf.js itself. Cached per document. */
async function _miuHandoffText(){
  if(!S.doc)return "";
  if(S._hoFor===S.doc&&S._hoText!=null)return S._hoText;
  const n=Math.min(12,S.doc.numPages||0), out=[];
  for(let i=1;i<=n;i++){ try{ const pg=await S.doc.getPage(i); const tc=await pg.getTextContent();
    out.push(tc.items.map(t=>String(t.str||"")).join(" ")); }catch(e){} }
  S._hoFor=S.doc; S._hoText=out.join("\n"); return S._hoText;
}
