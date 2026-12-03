#!/usr/bin/env python3
"""Embed the RFDS Redlining Tool build (pk-rfds).

   python3 tools/embed_rfds.py [path/to/rfds-artifact.html]

With a path, that file is first copied to assets/rfds/rfds-artifact.html (the RFDS build the repo keeps).
Then the kept build is patched (PATCHES below) and written to src/rfds.html — GENERATED — and the
pk-rfds entry in src/manifest.json gets the build's title, sha and embed date (Help shows them).
Rebuild afterwards. Nothing else in Mark It Up depends on what is inside the RFDS build: the workspace
(pk-ws) inflates it into a frame per RFDS tab and drives it from outside.

Also works on an already BUILT file, for a quick swap without the repo:
   python3 tools/embed_rfds.py --into dist/mark-it-up.artifact.html new-rfds.html
"""
import base64, datetime, gzip, hashlib, html, json, os, re, shutil, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
KEPT = os.path.join(ROOT, "assets", "rfds", "rfds-artifact.html")
OUT = os.path.join(ROOT, "src", "rfds.html")
MANIFEST = os.path.join(ROOT, "src", "manifest.json")

# Small, named changes made to the RFDS app script (its pk-app blob) as it is embedded, so a newer RFDS
# build still gets them. A pattern that no longer matches is reported and skipped, never fatal.
PATCHES = [
    # v1.109 — Ced: "select tool should only select items if the item was selected as a whole. add this
    # mode as a default and add a mode where the select is when it was selected not as a whole." The RFDS
    # marquee caught a mark by its top-left corner and a strike by its midpoint; it now follows Mark It
    # Up's choice (ma.selectWhole, one localStorage for every tab): the whole mark inside by default, or
    # anything the box touches — and Alt as you let go takes the other way for that one drag.
    ("marquee: whole items by default (shared choice)",
     r'S\.annos\.forEach\(a=>\{ if\(a\.page!==i\)return; if\(a\.nx>=rx1&&a\.nx<=rx2&&a\.ny>=ry1&&a\.ny<=ry2\) S\.selMulti\.add\(a\.id\); \}\);\s*'
     r'S\.lines\.forEach\(l=>\{ if\(l\.page!==i\)return; const mx=\(l\.x1\+l\.x2\)/2;[^\n]*\n\s*if\(mx>=rx1&&mx<=rx2&&l\.y1>=ry1&&l\.y1<=ry2\) S\.selMultiL\.add\(l\.id\); \}\);',
     "let _whole=true; try{ _whole=localStorage.getItem(\"ma.selectWhole\")!==\"0\"; }catch(_){} if(e&&e.altKey)_whole=!_whole;\n"
     "      const _W=pg.offsetWidth||1,_H=pg.offsetHeight||1;\n"
     "      const _in=(x1,y1,x2,y2)=>_whole?(x1>=rx1&&x2<=rx2&&y1>=ry1&&y2<=ry2):!(x2<rx1||x1>rx2||y2<ry1||y1>ry2);\n"
     "      S.annos.forEach(a=>{ if(a.page!==i)return; const d=document.querySelector('.anno[data-id=\"'+a.id+'\"]');\n"
     "        const w=d&&d.offsetWidth?d.offsetWidth/_W:(a.nw||0), h=d&&d.offsetHeight?d.offsetHeight/_H:(a.nh||0);\n"
     "        if(_in(a.nx,a.ny,a.nx+w,a.ny+h)) S.selMulti.add(a.id); });\n"
     "      S.lines.forEach(l=>{ if(l.page!==i)return;\n"
     "        if(_in(Math.min(l.x1,l.x2),Math.min(l.y1,l.y2),Math.max(l.x1,l.x2),Math.max(l.y1,l.y2))) S.selMultiL.add(l.id); });"),
    # v83 — Ced: "make the stamping the same … also apply the same color". Mark It Up's stamp is the
    # Redline tool's default red (MA_RED #fa3237, v61): on screen and in the exported PDF.
    ("stamp colour = Mark It Up red #fa3237", r'const STAMP_RED_HEX="#[0-9a-fA-F]{6}";', 'let STAMP_RED_HEX="#fa3237";'),
    # v88 — Ced: "make the summary for rfds tool not too specific. for sectors with same redline, just make
    # it per sector." The report's two place helpers are replaced (rfds-patches/report-per-sector.js,
    # appended below) and the value lists are told which positions their line covers.
    ("report values know the antenna positions", r'_rlPairsWithPlace\(g\.items\)(\),\s*where:RL_TAB\.antennaPosition)',
     r'_rlPairsWithPlace(g.items,uPos)\1'),
    ("report values know the port positions", r'const pair=_rlPairList\(_rlPairsWithPlace\(g\.items\)\);',
     'const pair=_rlPairList(_rlPairsWithPlace(g.items,uPort));'),
    # v89 — Ced: "add the total changes on Actual equipment count … only the total value of the changed
    # item". The count line carries what was corrected (rfds-patches/report-count-totals.js).
    # v89 — Ced: "the centering of texts of asbuilt redlined texts of first column in rfds has an offset
    # compared to second row". A centred cell redline whose cover did not sit centred on the printed value
    # pushed its TEXT sideways inside the cover (textDx), so the figure sat off-centre in its own mark and
    # differently from row to row. The cover now moves onto the printed value instead (kept inside the
    # column and still covering the whole printed run); the text only takes whatever is left.
    ("cell redline: move the cover, not the text", r'if\(d>room\)d=room; if\(d<-room\)d=-room;',
     'if(Math.abs(d)>0.0002){ let nx2=a.nx+d;'
     ' if(box.colR!=null&&nx2+a.nw>box.colR)nx2=box.colR-a.nw; if(box.colL!=null&&nx2<box.colL)nx2=box.colL;'
     ' const pL=box.nx, pR=(box.x2!=null?box.x2:box.nx+(box.nw||0));'
     ' if(nx2>=0&&nx2<=pL+1e-6&&nx2+a.nw>=pR-1e-6){ d-=(nx2-a.nx); a.nx=nx2; } }'
     ' if(d>room)d=room; if(d<-room)d=-room;'),
    # v90 — Ced (clip): first-column as-built figures sat left of the design figures above them. A centred
    # cell redline aims at its column's shared centre line when the column has one
    # (rfds-patches/column-centre.js), not at its own cell's printed run.
    ("cell redline aims at the column", r'const cc=printedC!=null\?printedC:\(box\.colL\+box\.colR\)/2;',
     'const cc=(typeof _miuColCentre==="function"?_miuColCentre(pi,box,printedC):printedC)??((box.colL+box.colR)/2);'),
    # v91 — Ced: "also add the added equipment on design summary and rf inventory. ie (Added FB-L98B-235 in
    # Beta)". The general "Equipment added" line is built by rfds-patches/report-added.js instead.
    ("added rows named by their equipment",
     r'if\(addedT\.length\)add\(_rlLine\("Equipment added to the design",\s*\{sector:_rlJoin\(addedS\),where:_rlJoin\(addedT,2\)\}\),"designSummary"\);',
     'if(typeof _miuAddedLines==="function")_miuAddedLines(A,rf,add,uDs,uRf); else if(addedT.length)add(_rlLine("Equipment added to the design",{sector:_rlJoin(addedS),where:_rlJoin(addedT,2)}),"designSummary");'),
    # v92 — Ced: "If a redline was changed on analyze rfds, regardless if there is a redline on that space
    # already, please replace the overlaid redline. only apply the rule of not changing redline if the
    # redline was unchanged." Apply's two "your redline is here, leave it" branches ask _miuHandKeep
    # (rfds-patches/apply-replaces.js): same value → left alone; different → removed and restamped.
    ("apply replaces a changed redline (whole cell)",
     r'const dup=markCoveringCell\(pi,box\);\s*if\(dup&&!dup\.fromAnalyze\)\{.*?return dup\.id;\s*\}',
     'let dup=markCoveringCell(pi,box);\n    if(dup&&!dup.fromAnalyze){ if(typeof _miuHandKeep!=="function"||_miuHandKeep(dup,value))return dup.id; dup=null; }'),
    ("apply replaces a changed redline (cell)",
     r'const dup=markCoveringCell\(page,(\{nx:key\.nx.*?\}\);)\s*if\(dup&&!dup\.fromAnalyze\)\{.*?return dup\.id;\s*\}',
     'let dup=markCoveringCell(page,\\1\n    if(dup&&!dup.fromAnalyze){ if(typeof _miuHandKeep!=="function"||_miuHandKeep(dup,orig))return dup.id; dup=null; }'),
    # v94 — Ced: "match the red color of redlines in rfds and the stamp". Saved sessions with the old
    # default red (#c00000) read as Mark It Up red (rfds-patches/redline-red.js); HTML_PATCHES sets the default.
    ("saved redline red follows the stamp", r'\$\("#c_text"\)\.value=((?:d|data)\.stamp\.tcol)', r'$("#c_text").value=_miuRed(\1)'),
    # v1.106 — a bracket in a redline's text ("INSTALLED (TOP") ended the PDF string early and broke the
    # annotation; the text goes out as a hex string and every other data string is escaped
    ("export: redline text as a hex string", r'Contents:PDFString\.of\(String\(a\.text\)\)',
     'Contents:PDFLib.PDFHexString.fromText(String(a.text))'),
    ("export: data strings escaped", r'PDFString\.of\(JSON\.stringify\((\w+)\)\)', r'PDFString.of(pdfEsc(JSON.stringify(\1)))'),
    ("count line carries the corrected totals", r'\{sector:\(dsCounts&&!ecQty\)\?_rlSecPhrase\(dsSec,uDs\):"",',
     '{sector:(dsCounts&&!ecQty)?_rlSecPhrase(dsSec,uDs):"",pair:(dsCounts&&typeof _miuDsCountPair==="function"?_miuDsCountPair(A,uDs):""),'),
]
# Changes made to the RFDS page itself (outside its packed scripts).
HTML_PATCHES = [
    ("mark bar: one layer up / down", r'(<button data-lay="front" title="Bring to front)',
     '<button data-lay="up" title="Up one layer">⤒</button>\n  <button data-lay="down" title="Down one layer">⤓</button>\n  \\1'),
    # v97 — one design language: the theme panel's foot reads as Mark It Up's (Shift+D works in both)
    ("theme panel foot as Mark It Up", r'<div class="pm-f">Press <kbd>D</kbd> to flip night / day\. Redlines stay red in every theme\.</div>',
     '<div class="pm-f"><kbd>Shift</kbd>+<kbd>D</kbd> flips night / day</div>'),
    # v1.104 — Ced: "in RFDS tool, just remove the text on the logo since it is too small". The words under
    # the mark stay for screen readers (as Mark It Up's do) and leave the screen.
    ("logo: no visible caption", r'<span class="logo-sub">RFDS Redlining Tool</span>',
     '<span class="logo-sub sr-only" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap">RFDS Redlining Tool</span>'),
    ("redline red = stamp red #fa3237", r'(id="c_text" type="color" value=")#c00000(")', r'\1#fa3237\2'),
]
# Whole files appended to the RFDS app script after the patches, when its report helpers are there to replace.
APPENDS = [
    ("report per sector", "rfds-patches/report-per-sector.js", "function _rlPairsWithPlace("),
    ("equipment count totals", "rfds-patches/report-count-totals.js", "function rowCounts("),
    ("column centre", "rfds-patches/column-centre.js", "function columnFrame("),
    ("added equipment", "rfds-patches/report-added.js", "function rfModelCol("),
    ("apply replaces", "rfds-patches/apply-replaces.js", "let _azHandHeld="),
    ("one red", "rfds-patches/redline-red.js", "function rowCounts("),
    ("handoff", "rfds-patches/handoff.js", "function rowCounts("),
    ("layer steps", "rfds-patches/layer-steps.js", "function rowCounts("),
    ("stamp follows the redline colour", "rfds-patches/stamp-follows-text.js", "let STAMP_RED_HEX="),
    ("one stamp size", "rfds-patches/stamp-scale.js", "function startAnnoResize("),
    ("as-built follows a changed design", "rfds-patches/asbuilt-follows-design.js", "function antReDerive("),
    ("analyze reads existing redlines", "rfds-patches/analyze-existing.js", "async function analyzeRFDS("),
]

def check(rfds):
    if 'id="pk-app"' not in rfds or "<title>" not in rfds:
        raise SystemExit("that does not look like an RFDS Redlining Tool artifact build")
    if 'id="pk-rfds"' in rfds or "<title>Mark It Up" in rfds:
        raise SystemExit("that is a Mark It Up build, not the RFDS tool — check the argument")

def patch(rfds):
    m = re.search(r'(<script id="pk-app" type="text/plain">)([^<]*)(</script>)', rfds)
    if not m:
        print("  ! no pk-app block in the RFDS build — no patches applied"); return rfds
    code = gzip.decompress(base64.b64decode(m.group(2))).decode("utf-8")
    for name, pat, rep in PATCHES:
        code, n = re.subn(pat, rep, code, flags=re.S)
        print(("  patched: " if n else "  ! not found, skipped: ") + name)
    for name, f, needs in APPENDS:
        if needs in code and ("/* MIU-APPEND " + f + " */") not in code:
            code += "\n/* MIU-APPEND " + f + " */\n" + open(os.path.join(HERE, f), encoding="utf-8").read()
            print("  appended: " + name)
        else:
            print("  ! not appended: " + name)
    blob = base64.b64encode(gzip.compress(code.encode("utf-8"), 9, mtime=0)).decode()
    rfds = rfds[:m.start(2)] + blob + rfds[m.end(2):]
    for name, pat, rep in HTML_PATCHES:
        rfds, n = re.subn(pat, rep, rfds)
        print(("  patched page: " if n else "  ! not found, skipped: ") + name)
    return rfds

def attrs(raw, rfds):
    return {"data-title": re.search(r"<title>([^<]*)</title>", rfds).group(1).strip(),
            "data-sha": hashlib.sha256(raw).hexdigest()[:12], "data-bytes": str(len(raw)),
            "data-embedded": datetime.date.today().isoformat()}

def into_built(built, src):
    rfds = open(src, encoding="utf-8").read(); check(rfds); rfds = patch(rfds)
    raw = rfds.encode("utf-8"); a = attrs(raw, rfds)
    tag = '<script id="pk-rfds" type="text/plain"%s>%s</script>' % (
        "".join(' %s="%s"' % (k, html.escape(v, quote=True)) for k, v in a.items()),
        base64.b64encode(gzip.compress(raw, 9, mtime=0)).decode())
    t = open(built, encoding="utf-8").read()
    pat = re.compile(r'<script id="pk-rfds" type="text/plain"[^>]*>[^<]*</script>')
    if not pat.search(t): raise SystemExit(f"{built} has no pk-rfds block")
    open(built, "w", encoding="utf-8").write(pat.sub(lambda _: tag, t, count=1))
    print(f"swapped the RFDS build inside {built}")

def main(argv):
    if argv[:1] == ["--into"]:
        return into_built(argv[1], argv[2])
    if argv:
        check(open(argv[0], encoding="utf-8").read())
        os.makedirs(os.path.dirname(KEPT), exist_ok=True); shutil.copyfile(argv[0], KEPT)
        print(f"kept {argv[0]} as assets/rfds/rfds-artifact.html")
    rfds = open(KEPT, encoding="utf-8").read(); check(rfds); rfds = patch(rfds)
    open(OUT, "w", encoding="utf-8").write(rfds)
    M = json.load(open(MANIFEST, encoding="utf-8"))
    a = attrs(rfds.encode("utf-8"), rfds)
    for b in M["blobs"]:
        if b[0] == "pk-rfds":
            if len(b) > 2: b[2] = a
            else: b.append(a)
    open(MANIFEST, "w", encoding="utf-8").write(json.dumps(M, indent=2, ensure_ascii=False) + "\n")
    print(f"src/rfds.html  {len(rfds)/1048576:.2f} MB  sha {a['data-sha']}  — rebuild now")

if __name__ == "__main__":
    main(sys.argv[1:])
