/* ===== Mark It Up v94 — one red (appended to the RFDS app by tools/embed_rfds.py) =====
   Ced: "match the red color of redlines in rfds and the stamp". The RFDS tool drew its redlines in
   #c00000 and its stamp (v83) in Mark It Up's red #fa3237 — two reds on one page. Redlines now default to
   #fa3237 too (the colour input's default is patched in the page), and a saved session or project that
   carries the old default is read as the new one. A red you picked yourself is kept as it is. */
function _miuRed(v){ return /^#c00000$/i.test(String(v||"").trim())?"#fa3237":v; }
