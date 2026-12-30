#!/usr/bin/env python3
"""v78–v88 — the workspace: tabs, RFDS mode, alignment, look sync, the stamp card in RFDS tabs.

   python3 test/workspace.py dist/mark-it-up.artifact.html [fixture.pdf]

Real browser (Playwright/Chromium). Each case prints PASS/FAIL; the exit code is the number of failures.
Without a fixture a 10-page synthetic PDF is written (needs reportlab).
"""
import asyncio, shutil, os, sys, tempfile

from playwright.async_api import async_playwright

ART = sys.argv[1] if len(sys.argv) > 1 else "dist/mark-it-up.artifact.html"
PDF = sys.argv[2] if len(sys.argv) > 2 and sys.argv[2] else None
TMP = tempfile.mkdtemp(prefix="miu-ws-")
PAGE = os.path.join(TMP, "page.html")
open(PAGE, "w", encoding="utf-8").write("<!doctype html>\n" + open(ART, encoding="utf-8").read())
if not PDF:
    from reportlab.pdfgen import canvas
    PDF = os.path.join(TMP, "ten.pdf")
    c = canvas.Canvas(PDF)
    for i in range(10):
        c.drawString(100, 700, "Page %d" % (i + 1)); c.showPage()
    c.save()

fails = 0
def check(name, ok, info=""):
    global fails
    print(("PASS " if ok else "FAIL ") + name + (("  — " + str(info)) if info and not ok else ""))
    if not ok: fails += 1

async def frame_of(pg, tid):
    for f in pg.frames:
        if f == pg.main_frame: continue
        if await (await f.frame_element()).get_attribute("data-tab") == tid: return f

async def fresh(p, w=1500, h=900, init=None, route=False):
    b = await p.chromium.launch()
    ctx = await b.new_context(viewport={"width": w, "height": h}, accept_downloads=True)
    pg = await ctx.new_page()
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.add_init_script("window.__MIU_NOROUTE=" + ("0" if route else "1") + ";window.__MIU_NOWARM=" + ("0" if route else "1"))
    if init: await pg.add_init_script(init)
    await pg.goto("file://" + PAGE); await pg.wait_for_timeout(4000)
    return b, pg, errs

GEO = """()=>{const o={}; const R=e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.round)};
 ['#toolbar','aside#rail','#logBtn','#drop','#pages','#modeTabs'].forEach(s=>{const e=document.querySelector(s); if(e)o[s]=R(e)});
 ['openBtn','homeBtn','saveBtn','undoBtn','redoBtn','snapBtn','findInput','themeBtn','modeBtn','helpBtn','zoomIn'].forEach(id=>{const e=document.getElementById(id); if(e&&e.offsetParent)o[id]=R(e)});
 return o}"""

async def main():
    async with async_playwright() as p:
        # ---- tabs: open, switch, close, Home isolation ----
        b, pg, errs = await fresh(p)
        tabs = await pg.evaluate("MIU_WS.tabs()")
        check("workspace starts with one Mark It Up tab", len(tabs) == 1 and tabs[0]["tool"] == "miu", tabs)

        m = await frame_of(pg, "t1"); await m.set_input_files("#file", PDF); await pg.wait_for_timeout(1500)
        await m.click("#modeTabs .mplus"); await m.click("#modeMenu button[data-tool=rfds]"); await pg.wait_for_timeout(4500)
        r = await frame_of(pg, "t2"); await r.set_input_files("#file", PDF); await pg.wait_for_timeout(2500)
        await pg.evaluate('MIU_WS.open("miu")'); await pg.wait_for_timeout(4500)
        m2 = await frame_of(pg, "t3"); await m2.set_input_files("#file", PDF); await pg.wait_for_timeout(1500)
        tabs = await pg.evaluate("MIU_WS.tabs()")
        tones = await m.evaluate("""()=>[...document.querySelectorAll("#modeTabs .mtab[data-tool]:not(.on)")].map(t=>t.dataset.tool+":"+getComputedStyle(t.querySelector("i")).backgroundColor)""")
        # v1.121 — on the band the tabs carry no fill of their own; the tool's tone is on its mark
        check("v86/v1.121 Mark It Up and RFDS tabs wear different tones (on their marks)", len(set(x.split(":",1)[1] for x in tones)) >= 2, tones)
        check("three tabs, each with its own document", len(tabs) == 3 and all(t["name"] for t in tabs), tabs)
        await r.evaluate("1"); await pg.evaluate('MIU_WS.activate("t2")'); await pg.wait_for_timeout(800)
        await r.click("#homeBtn"); await pg.wait_for_timeout(400)
        await r.locator("#dlg button", has_text="go home").first.click(); await pg.wait_for_timeout(5000)
        tabs = await pg.evaluate("MIU_WS.tabs()")
        check("Home in one tab leaves the others' documents open",
              tabs[1]["name"] is None and tabs[0]["name"] and tabs[2]["name"], tabs)
        await pg.evaluate('MIU_WS.activate("t1")'); await pg.wait_for_timeout(600)
        await m.click("#modeTabs .mtab[data-tab=t3] .mx"); await pg.wait_for_timeout(500)
        btn = m.locator("#dlg button", has_text="Close tab")
        if await btn.count(): await btn.first.click()
        await pg.wait_for_timeout(800)
        check("closing a tab with a document asks, then closes", len(await pg.evaluate("MIU_WS.tabs()")) == 2)
        check("no page errors (tabs)", not errs, errs)
        await b.close()

        # ---- nothing moves between the two tools ----
        b, pg, errs = await fresh(p)
        m = await frame_of(pg, "t1"); await m.set_input_files("#file", PDF); await pg.wait_for_timeout(1500)
        await pg.evaluate("MIU_WS.toggle()"); await pg.wait_for_timeout(4500)
        r = await frame_of(pg, "t2"); await r.set_input_files("#file", PDF); await pg.wait_for_timeout(2500)
        await pg.evaluate('MIU_WS.activate("t1")'); await pg.wait_for_timeout(700)
        await pg.evaluate('MIU_WS.activate("t2")'); await pg.wait_for_timeout(900)
        gr = await r.evaluate(GEO); await pg.evaluate('MIU_WS.activate("t1")'); await pg.wait_for_timeout(800); gm = await m.evaluate(GEO)
        # the log pill's WIDTH follows its count, which differs per document — its place and height must not
        for g in (gm, gr):
            if "#logBtn" in g: g["#logBtn"] = g["#logBtn"][:2] + g["#logBtn"][3:]
        diff = {k: (gm.get(k), gr.get(k)) for k in set(gm) | set(gr) if gm.get(k) != gr.get(k)}
        check("ribbon, shared tools, rail, log pill, drop zone, pages and the switch line up", not diff, diff)
        # theme carries across
        await m.evaluate('setPaletteById("pal-teal"); applyThemeMode("light")')
        await pg.evaluate('MIU_WS.activate("t2")'); await pg.wait_for_timeout(900)
        cls = await r.evaluate("document.documentElement.className")
        check("the look carries across tabs", "pal-teal" in cls and "light" in cls, cls)
        # no self-scroll
        await pg.mouse.move(700, 500)
        for _ in range(5): await pg.mouse.wheel(0, 500); await pg.wait_for_timeout(120)
        await pg.wait_for_timeout(1200); y0 = await r.evaluate("(document.scrollingElement).scrollTop")
        for _ in range(8):
            await r.evaluate('document.body.classList.toggle("chromeshow")'); await pg.wait_for_timeout(200)
        await pg.wait_for_timeout(1200); y1 = await r.evaluate("(document.scrollingElement).scrollTop")
        check("pages do not scroll on their own", y0 == y1, (y0, y1))
        # v87 — the tab pills sit on the log pill's line, and nothing docked at the foot covers them
        await pg.evaluate('MIU_WS.activate("t1")'); await pg.wait_for_timeout(800)
        await m.evaluate('(()=>{ setZoom(3); const id=addText(0,0.1,0.1,"x"); selectAnno(id); })()'); await pg.wait_for_timeout(1500)
        g = await m.evaluate("""()=>{ const R=e=>{const r=e.getBoundingClientRect(); return [r.left,r.top,r.right,r.bottom]};
          const t=document.querySelector("#modeTabs .mtab"), l=document.getElementById("rail"), s=document.querySelector(".selbar:not([hidden])"), b=document.getElementById("modeTabs");
          return {t:R(t), l:R(l), b:R(b), s:s&&s.offsetParent!==null?R(s):null} }""")
        mid = lambda r: (r[1] + r[3]) / 2
        # v1.120 — the strip is a band on the page list's bottom line (the log lives in the list now)
        lg = await m.evaluate("(()=>{ const r=document.getElementById('logBtn').getBoundingClientRect(); return [r.left,r.top,r.right,r.bottom,innerHeight]; })()")
        check("v87/v1.121 the tab band runs along the very foot, and the log sits inside the page list",
              abs(g["b"][3] - lg[4]) < 1.5 and lg[0] >= g["l"][0] and lg[2] <= g["l"][2] and lg[3] <= g["l"][3] + 0.5 and lg[1] >= g["l"][1], (g, lg))
        sb = g["s"]; tb = g["t"]
        check("v87 the selection bar does not cover the tabs",
              sb is None or sb[3] <= tb[1] or sb[1] >= tb[3] or sb[2] <= tb[0] or sb[0] >= tb[2], g)
        await m.evaluate('selectAnno(null)')
        # v87 — sending the OTHER tab Home must not shut this tab's page list
        await pg.evaluate('MIU_WS.activate("t2")'); await pg.wait_for_timeout(800)
        await r.click("#homeBtn"); await pg.wait_for_timeout(400)
        await r.locator("#dlg button", has_text="go home").first.click(); await pg.wait_for_timeout(5000)
        await pg.evaluate('MIU_WS.activate("t1")'); await pg.wait_for_timeout(900)
        check("v87 the page list stays open after the other tab goes Home", await m.evaluate('document.body.classList.contains("railon")'))
        check("no page errors (alignment)", not errs, errs)
        await b.close()

        # ---- the stamp card in an RFDS tab ----
        b, pg, errs = await fresh(p)
        await pg.evaluate("MIU_WS.toggle()"); await pg.wait_for_timeout(4500)
        r = await frame_of(pg, "t2"); await r.set_input_files("#file", PDF); await pg.wait_for_timeout(2500)
        check("RFDS stamp red is Mark It Up red", (await r.evaluate("STAMP_RED_HEX")).lower() == "#fa3237")
        await r.click("#stampBtn"); await pg.wait_for_timeout(600)
        check("the stamp button opens Mark It Up's card", await r.evaluate('!!document.querySelector("#maPanel.show #copStatus")'))
        check("v91 the card's close glyph is centred", await r.evaluate('getComputedStyle(document.getElementById("maClose")).justifyContent') == "center")
        await r.click(".ma-stampgo"); await pg.wait_for_timeout(3500)
        n = await r.evaluate("allStamps().length")
        check("Stamp places one stamp per page", n == 10, n)
        await r.select_option("#copStatus", "AS-BUILT"); await pg.wait_for_timeout(400)
        check("changing the card updates every stamp live", await r.evaluate('allStamps().every(a=>a.st.status==="AS-BUILT")'))
        bad = []
        for mode in ("dark", "light"):
            for pal in ("pal-ontel", "pal-slate", "pal-plum", "pal-sand"):
                await r.evaluate(f'applyThemeMode("{mode}"); setPaletteById("{pal}")'); await pg.wait_for_timeout(120)
                bg = await r.evaluate('getComputedStyle(document.getElementById("maPanel")).backgroundColor')
                if bg in ("rgba(0, 0, 0, 0)", "transparent"): bad.append(mode + " " + pal)
        check("the card has a background on every theme", not bad, bad)
        await pg.keyboard.press("Escape")
        async with pg.expect_download(timeout=30000) as dl:
            await r.click("#dlPdf")
        await dl.value; await pg.wait_for_timeout(2500)
        check("no stamp-tool prompt after saving", not await r.evaluate('!!document.querySelector("#dlg.show")'))
        check("no page errors (stamp)", not errs, errs)
        await b.close()

        # ---- v88 tab titles read the document; crossout panel = line panel; RFDS report per sector ----
        from reportlab.pdfgen import canvas as _cv
        def doc(name, lines):
            f = os.path.join(TMP, name); c = _cv.Canvas(f)
            for pg_lines in lines:
                y = 700
                for ln in pg_lines: c.drawString(80, y, ln); y -= 20
                c.showPage()
            c.save(); return f
        kinds = [(doc("ma.pdf", [["SITE: SOH3361", "MOUNT ANALYSIS REPORT"], ["Refer to the construction drawings."]]), "Mount Analysis · SOH3361"),
                 (doc("sa.pdf", [["TOWER STRUCTURAL ANALYSIS REPORT"], ["Structural analysis results"]]), "Structural Analysis"),
                 (doc("cd.pdf", [["CONSTRUCTION DRAWINGS", "SHEET INDEX", "T-1 TITLE SHEET"]]), "Construction Drawings"),
                 (doc("other.pdf", [["Meeting notes"]]), "MIU")]
        b, pg, errs = await fresh(p)
        got = []
        for i, (f, want) in enumerate(kinds):
            if i: await pg.evaluate('MIU_WS.open("miu")'); await pg.wait_for_timeout(4000)
            fr = await frame_of(pg, "t%d" % (i + 1)); await fr.set_input_files("#file", f); await pg.wait_for_timeout(1800)
        await pg.wait_for_timeout(1500)
        tabs = await pg.evaluate("MIU_WS.tabs()")
        got = [t["title"] for t in tabs]
        check("v88 Mark It Up tabs are titled by document type (MIU when unknown)", got == [w for _, w in kinds], got)
        m = await frame_of(pg, "t1")
        shown = await m.evaluate('[...document.querySelectorAll("#modeTabs .mtab[data-tab] b")].map(b=>b.textContent)')
        check("v88 the strip shows those titles", shown == got, shown)
        await pg.evaluate('MIU_WS.open("rfds")'); await pg.wait_for_timeout(4500)
        tabs = await pg.evaluate("MIU_WS.tabs()")
        check("v88 an empty RFDS tab is titled RFDS", tabs[-1]["title"] == "RFDS", tabs[-1])
        r = await frame_of(pg, tabs[-1]["id"]); await r.set_input_files("#file", kinds[0][0]); await pg.wait_for_timeout(2500)
        t = (await pg.evaluate("MIU_WS.tabs()"))[-1]["title"]
        check("v88 an RFDS tab is titled from its detection (Final / Preliminary RFDS)", t.split(" · ")[0] in ("Final RFDS", "Preliminary RFDS"), t)
        U = '["A-1","A-2","B-1","B-2","C-1","C-2"]'
        per = await r.evaluate("""U=>[_rlPosPhrase(["A-1","A-2","B-1"],U), _rlPosPhrase(["A-1","A-2","B-1","B-2"],U),
            _rlPairsWithPlace([{place:"A-1",pair:"30°"},{place:"A-2",pair:"30°"},{place:"B-1",pair:"150°"},{place:"B-2",pair:"150°"}],U),
            _rlPairsWithPlace([{place:"A-1",pair:"120'"},{place:"A-2",pair:"120'"},{place:"B-1",pair:"120'"},{place:"B-2",pair:"120'"},{place:"C-1",pair:"90'"},{place:"C-2",pair:"95'"}],U)]""", __import__("json").loads(U))
        check("v88 RFDS report: a sector whose positions share a redline is named as the sector",
              per == ["Alpha and B-1", "Alpha and Beta", ["Alpha 30°", "Beta 150°"], ["Alpha and Beta 120'", "C-1 90'", "C-2 95'"]], per)
        await pg.evaluate('MIU_WS.activate("t1")'); await pg.wait_for_timeout(700)
        await m.evaluate('tpOpen("crossout")'); await pg.wait_for_timeout(300)
        cx = await m.evaluate('document.getElementById("toolpop").innerText.toUpperCase()')
        await m.evaluate('tpOpen("line")'); await pg.wait_for_timeout(300)
        lx = await m.evaluate('document.getElementById("toolpop").innerText.toUpperCase()')
        sec = lambda x: [k for k in ("LINE STYLE", "LINE ENDINGS", "TIP SIZE", "PATTERN") if k in x]
        check("v88 the cross out panel has the line panel's properties", sec(cx) == sec(lx) == ["LINE STYLE", "LINE ENDINGS", "TIP SIZE", "PATTERN"], (sec(cx), sec(lx)))
        # v89 — a selected cross out shows the line's mini bar, acting on both strokes
        await pg.keyboard.press("Escape")
        st = await m.evaluate("""()=>{ const n0=S.lines.length; crossOutBox(0,.3,.2,.5,.35);
            const ids=S.lines.slice(n0).map(l=>l.id); selectGroup(S.lines[n0].group); positionMultibar();
            const r=[$("#linebar").classList.contains("show"), multibar.classList.contains("show")];
            document.querySelector("#linebar [data-larrow]").click();
            r.push(S.lines.filter(l=>ids.indexOf(l.id)>=0).every(l=>l.arrow==="end"));
            document.querySelector("#linebar [data-ldel]").click();
            r.push(S.lines.filter(l=>ids.indexOf(l.id)>=0).length, $("#linebar").classList.contains("show"));
            return r; }""")
        check("v89 a cross out gets the line's mini bar, on both strokes", st == [True, False, True, 0, False], st)
        ct = await r.evaluate("""()=>{
            const R=(sector,type,b,a,ob,oa,pr,man)=>({sector,type,before:b,after:a,origBefore:ob,origAfter:oa,printed:pr,manual:man});
            const P=(e,r,ad,f)=>({existing:e,removals:r,additions:ad,final:f});
            const A={designSummary:[R("Alpha","RRH",3,0,2,0,P(2,2,0,0),{lead:"removal",removal:3}),R("Beta","RRH",3,0,2,0,P(2,2,0,0),{lead:"removal",removal:3}),
              R("Gamma","RRH",3,0,2,0,P(2,2,0,0),{lead:"removal",removal:3}),R("Site","DC_TRUNK",5,5,4,4,P(4,0,0,4)),
              R("Beta","FIBER_TRUNK",1,1,0,0,P(0,0,0,0)),R("Alpha","SQUID",1,2,1,1,P(1,0,0,1)),R("Beta","SQUID",1,2,1,1,P(1,0,0,1))]};
            return _miuDsCountPair(A,["Alpha","Beta","Gamma","Site-wide"]); }""")
        check("v89 the equipment count line carries the corrected totals", ct ==
              "9 RRH removals, 5 DC trunks total, 1 fiber trunk total in Beta, 4 squids total (Alpha and Beta)", ct)
        # v90 — a centred as-built correction aims at its column's centre line, not its own off-axis print
        cc = await r.evaluate("""()=>{ const P={items:[], wPt:612}; const W=612,H=792;
            const T=(s,cx,y)=>({str:s,nx:(cx-10)/W,nw:20/W,ny:y/H,nh:10/H});
            P.items=[T("B-1",250,90),T("283",250,120),T("287",250,180),T("14",250,210),T("96",250,240)];
            const keep=S.pages[0]; S.pages[0]=P;
            const box={nx:237/W,nw:20/W,ny:150/H,nh:10/H,y2:160/H,colL:200/W,colR:300/W};
            const c=_miuColCentre(0,box,247/W); S.pages[0]=keep; return Math.round(c*W*10)/10; }""")
        check("v90 a centred redline aims at its column's centre line", cc == 250, cc)
        # v91 — added rows are named by their equipment; the stamp card's close glyph is centred
        ad = await r.evaluate("""()=>{ const out=[]; const add=t=>out.push(t);
            const A={designSummary:[{inserted:true,model:"FB-L98B-235",type:"FILTER",sector:"Beta"},{sector:"Alpha",model:"X"}],
                     antennaPosition:[{inserted:true,secPos:"C-1"}]};
            const rf={columns:["Sector","Equipment Type","Model"],rows:[{inserted:true,cells:{"Sector":"Beta","Equipment Type":"FILTER","Model":"FB-L98B-235"}},
                     {inserted:true,cells:{"Sector":"Alpha","Equipment Type":"SQUID","Model":""}}]};
            _miuAddedLines(A,rf,add,["Alpha","Beta","Gamma"],["Alpha","Beta","Gamma"]); return out; }""")
        check("v91 added rows on Design Summary / RF Inventory name their equipment",
              ad[:2] == ["Added FB-L98B-235 in Beta on Design Summary and RF Inventory", "Added squid in Alpha on RF Inventory"]
              and len(ad) == 3 and ad[2].startswith("Equipment added to the design"), ad)
        # v92 — Apply leaves a redline that already reads the value; replaces one that does not
        ap = await r.evaluate("""()=>{
 const t=S.pages[0].items.filter(t=>t.str.trim()).sort((a,b)=>a.nw-b.nw)[0];
 const box={nx:t.nx,ny:t.ny,nw:t.nw,nh:t.nh,x2:t.nx+t.nw,y2:t.ny+t.nh,lines:1,colL:Math.max(0,t.nx-0.05),colR:Math.min(1,t.nx+t.nw+0.05)};
 const texts=()=>S.annos.filter(a=>a.page===0&&a.kind!=="stamp").map(a=>(a.fromAnalyze?"A:":"H:")+a.text).sort().join(",");
 const out=[];
 const hand=v=>{ _azApplying=false; const id=addText(0,t.nx,t.ny,v); const a=S.annos.find(x=>x.id===id); a.nw=t.nw+0.004; a.nh=t.nh; a.nx=t.nx-0.002; return a; };
 const apply=v=>{ _azApplying=true; try{ stampWholeCell(0,box,v,"center"); } finally{ _azApplying=false; } };
 S.annos=S.annos.filter(a=>a.page!==0);
 hand("280"); apply("283"); out.push(texts());           // changed: hand replaced
 S.annos=S.annos.filter(a=>a.page!==0);
 hand("283"); apply("283"); out.push(texts());           // unchanged: hand kept
 S.annos=S.annos.filter(a=>a.page!==0);
 apply("283"); hand("281"); apply("284"); out.push(texts()); // analyze updated: overlay removed
 hand("285"); apply("284"); out.push(texts());           // unchanged analyze: overlay kept
 return out;
}""")
        check("v92 Apply replaces a changed redline, keeps an unchanged one", ap == ["A:283", "H:283", "A:284", "A:284,H:285"], ap)
        # v93 — a position number corrected in every sector reads "POS n in all sectors"
        pz = await r.evaluate("""()=>{ const U=["A-1","A-2","A-3","B-1","B-2","B-3","C-1","C-2","C-3"];
            const it=(p,v)=>({place:p,pair:v});
            return _rlPairsWithPlace([it("A-1","288' instead of 283'"),it("B-1","288' instead of 283'"),it("C-1","288' instead of 283'"),
              it("A-3","287' instead of 283'"),it("B-3","287' instead of 283'"),it("C-3","287' instead of 283'")],U); }""")
        check("v93 'POS 1 in all sectors'", pz == ["POS 1 in all sectors 288' instead of 283'", "POS 3 in all sectors 287' instead of 283'"], pz)
        # v94 — the multi bar carries the selection's properties; text bar's layer controls follow the font
        await m.evaluate('window._ids=[addText(0,.2,.3,"ONE"), addText(0,.2,.4,"TWO"), addLine(0,.5,.5,.7,.6)]'); await pg.wait_for_timeout(500)
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        mb = await m.evaluate("""()=>{ const [a,b,l]=window._ids; clearMulti(); S.sel=null; S.selLine=null;
            S.selMulti.add(a); S.selMulti.add(b); S.selMultiL.add(l); paintMulti(); positionMultibar();
            const vis=[...multibar.querySelectorAll("[data-mbfs],[data-mbsw],[data-mbarrow],[data-mbprops]")].every(n=>getComputedStyle(n).display!=="none");
            multibar.querySelector('[data-mbfs="1"]').click(); multibar.querySelector("[data-mbarrow]").click();
            const r=[vis, S.annos.filter(x=>x.id===a||x.id===b).map(x=>x.size), S.lines.find(x=>x.id===l).arrow];
            S.annos=S.annos.filter(x=>x.id!==a&&x.id!==b); S.lines=S.lines.filter(x=>x.id!==l); clearMulti(); layoutAnnos(); drawAllLines(); return r; }""")
        check("v94 the multi bar has text size, thickness, arrowhead and properties for the selection", mb == [True, [9, 9], "end"], mb)
        order = await m.evaluate('[...document.querySelectorAll("#annobar > *")].map(n=>n.dataset.lay||(n.matches("[data-abfont]")?"FONT":"")).filter(Boolean).join(" ")')
        check("v94 the text bar's layer controls sit right of the font", order.startswith("FONT up down front back under"), order)
        check("v94 RFDS redlines are the stamp's red", await r.evaluate('document.getElementById("c_text").value') == "#fa3237")
        await pg.evaluate('MIU_WS.activate("%s")' % tabs[-1]["id"]); await pg.wait_for_timeout(800)
        await r.click("#stampBtn"); await pg.wait_for_timeout(500)
        pb = await r.evaluate('(()=>{const q=document.querySelector(".page").getBoundingClientRect();return [Math.max(q.x+40,Math.min(q.right-40,innerWidth*0.35)),Math.max(q.y+40,Math.min(q.bottom-40,innerHeight*0.5))]})()')
        fe = await (await r.frame_element()).bounding_box()
        was = await r.evaluate('document.getElementById("maPanel").classList.contains("show")')
        await pg.mouse.click(fe["x"] + pb[0], fe["y"] + pb[1]); await pg.wait_for_timeout(400)
        check("v94 the RFDS stamp card closes on a press on the document", was and not await r.evaluate('document.getElementById("maPanel").classList.contains("show")'))
        # v95 — every mini bar has one-step and all-the-way layer controls, with the shared icons
        lay = await m.evaluate("""()=>{ const has=(sel)=>!!document.querySelector(sel);
            const mask=(sel)=>{ const e=document.querySelector(sel); return e?getComputedStyle(e,"::before").webkitMaskImage:""; };
            return [has('#annobar [data-lay="up"]')&&has('#annobar [data-lay="front"]'), has('#linebar [data-llay="up"]')&&has('#linebar [data-llay="front"]'),
                    has('#multibar [data-lay3="up"]')&&has('#multibar [data-lay3="front"]'),
                    mask('#annobar [data-lay="up"]')===mask('#linebar [data-llay="up"]'), mask('#annobar [data-lay="front"]')===mask('#multibar [data-lay3="front"]'),
                    mask('#annobar [data-lay="up"]')!==mask('#annobar [data-lay="front"]')]; }""")
        check("v95 every bar has one-step and front/back layering with one icon set", all(lay), lay)
        rl = await r.evaluate("""()=>!!document.querySelector('#annobar [data-lay="up"]')&&!!document.querySelector('#annobar [data-lay="down"]')""")
        check("v95 the RFDS mark bar has one-step layering too", rl)
        # v96 — a double-click on a selected text box's edge handle opens its text
        await pg.evaluate('MIU_WS.activate("t1")'); await pg.wait_for_timeout(600)
        tid = await m.evaluate('(()=>{const id=addText(0,.3,.3,"EDGE"); const a=S.annos.find(x=>x.id===id); a.nw=0.25; a.nh=0.06; layoutAnnos(); return id;})()')
        await pg.wait_for_timeout(500); await pg.keyboard.press("Escape")
        await m.evaluate(f'selectAnno({tid}); document.querySelector(".anno[data-id=\\"{tid}\\"]").scrollIntoView({{block:"center"}})'); await pg.wait_for_timeout(400)
        fe = await (await m.frame_element()).bounding_box()
        hr = await m.evaluate('(()=>{const h=document.querySelector(".annoui .rz.e"); const r=h.getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]})()')
        await pg.mouse.dblclick(fe["x"] + hr[0], fe["y"] + hr[1]); await pg.wait_for_timeout(400)
        check("v96 double-clicking a text box's handle opens its text", await m.evaluate(f'document.querySelector(".anno[data-id=\\"{tid}\\"]:not(.selui)").classList.contains("editing")'))
        await pg.keyboard.press("Escape")
        # v97 — one design language: the RFDS tab draws with Mark It Up's stylesheet; the eyedropper picks a page colour
        check("v97 the RFDS tab wears Mark It Up's stylesheet", await r.evaluate('!!document.getElementById("wsMiuAllCss")&&document.getElementById("wsMiuAllCss").textContent.length>50000'))
        await pg.evaluate('MIU_WS.activate("t1")'); await pg.wait_for_timeout(600)
        await m.evaluate('tpOpen("box")'); await pg.wait_for_timeout(300)
        check("v97 the colour row has an eyedropper", await m.evaluate('!!document.querySelector("#toolpop .tp-drop")'))
        await m.evaluate('window.__pick=null; window.EyeDropper=undefined; miuPickColour().then(v=>window.__pick=v); 1')
        pq = await m.evaluate('(()=>{const q=document.querySelector(".page").getBoundingClientRect();return [q.x+q.width*0.15,Math.max(q.y+20,Math.min(q.bottom-20,innerHeight*0.5))]})()')
        fe = await (await m.frame_element()).bounding_box()
        await pg.mouse.click(fe["x"] + pq[0], fe["y"] + pq[1]); await pg.wait_for_timeout(300)
        check("v97 the eyedropper reads the page's colour", await m.evaluate('window.__pick') == "#ffffff", await m.evaluate('window.__pick'))
        # v98 — the RFDS tool's marks keep their own look: Times, drag only when selected, layering stacks
        rv = await r.evaluate("""()=>{ const ids=[addText(0,.3,.3,"AAAAAA"),addText(0,.31,.302,"BBBBBB")]; selectAnno(null);
            const el=id=>document.querySelector('.anno[data-id="'+id+'"]');
            const ed=el(ids[0]).querySelector(".ed")||el(ids[0]);
            const font=getComputedStyle(ed).fontFamily;
            const movs=[...document.querySelectorAll(".anno:not(.sel) .mov")].filter(m=>getComputedStyle(m).display!=="none"&&getComputedStyle(m).visibility!=="hidden"&&getComputedStyle(m).opacity!=="0").length;
            selectAnno(ids[0]); document.querySelector('#annobar [data-lay="up"]').click();
            const z=[+getComputedStyle(el(ids[0])).zIndex||0, +getComputedStyle(el(ids[1])).zIndex||0];
            S.annos=S.annos.filter(a=>ids.indexOf(a.id)<0); selectAnno(null); layoutAnnos();
            return [/Times/.test(font), movs, z[0]>z[1]]; }""")
        check("v98 RFDS redlines in Times, drag handle only when selected, layer up stacks", rv == [True, 0, True], rv)
        # v99 — a selected RFDS mark wears Mark It Up's furniture; layering never goes below the page
        rf = await r.evaluate("""()=>{ const ids=[addText(0,.3,.3,"AAAAAA"),addText(0,.305,.302,"BBBBBB")]; selectAnno(ids[0]);
            const d=document.querySelector('.anno[data-id="'+ids[0]+'"]'), q=d.getBoundingClientRect();
            const off=c=>{ const e=d.querySelector(":scope > ."+c); if(!e||getComputedStyle(e).display==="none")return null; const r=e.getBoundingClientRect(); return [Math.round(r.left-q.left),Math.round(r.top-q.top-q.height/2)]; };
            const o={x:off("x"),rot:off("rot"),mov:off("mov"),lup:off("lup"),ldn:off("ldn")};
            document.querySelector('#annobar [data-lay="back"]').click(); document.querySelector('#annobar [data-lay="back"]').click();
            const zs=S.annos.filter(a=>a.page===0).map(a=>a.z);
            S.annos=S.annos.filter(a=>ids.indexOf(a.id)<0); selectAnno(null); layoutAnnos();
            return {o, minZ:Math.min(...zs)}; }""")
        check("v99 RFDS selection furniture: delete, rotate, move and layer discs are all there", all(rf["o"][k] is not None for k in rf["o"]), rf)
        check("v99 RFDS layering never sends a mark below the page", rf["minZ"] >= 1, rf)
        # v100 — RFDS layering shows on the selected mark at once; the stamp follows the redline colour
        lz = await r.evaluate("""()=>{ const ids=[addText(0,.3,.3,"AAAAAA"),addText(0,.305,.302,"BBBBBB")]; selectAnno(ids[1]);
            document.querySelector('#annobar [data-lay="back"]').click();
            const z=ids.map(i=>+getComputedStyle(document.querySelector('.anno[data-id="'+i+'"]')).zIndex);
            S.annos=S.annos.filter(a=>ids.indexOf(a.id)<0); selectAnno(null); layoutAnnos(); return z; }""")
        check("v100 RFDS: Send to back takes effect while the mark is still selected", lz[1] < lz[0], lz)
        sc = await r.evaluate("""()=>{ const i=document.getElementById("c_text"), was=i.value; i.value="#1f6feb"; i.dispatchEvent(new Event("input",{bubbles:true}));
            const v=STAMP_RED_HEX; i.value=was; i.dispatchEvent(new Event("input",{bubbles:true})); return v; }""")
        check("v100 RFDS: the stamp takes the redline colour", sc == "#1f6feb", sc)
        await pg.evaluate('MIU_WS.activate("t1")'); await pg.wait_for_timeout(600)
        rs = await m.evaluate("""async()=>{ const f=Object.assign({},copFields(),{gc:"TSC CONSTRUCTION LLC",poc:"JOSHUA BEAVER",place:"auto"});
            await copPlaceOn(0,f); await copPlaceOn(1,f); const gs=copStampsOn(null);
            const b=copPartsOf(gs[0]).box; b.nh*=1.5; const n=await copRescaleAll(gs[0]);
            const h=copStampsOn(null).map(g=>copPartsOf(g).box.nh); copRemoveFrom(0); copRemoveFrom(1); S.copKrel=1; layoutAnnos();
            return [n, Math.abs(h[0]-h[1])<1e-6, S.copKrel]; }""")
        check("v100 resizing one COP stamp resizes and re-places every stamp", rs[0] == 2 and rs[1], rs)
        # v1.101 — a selected RFDS mark's handles stay on top of every redline, even when it is at the back
        hv = await r.evaluate("""()=>new Promise(res=>{ const ids=[addText(0,.3,.35,"TPA65R-BU8Dv2B"),addText(0,.27,.345,"DC9-48-60-24-8C-EV-LONG")];
            selectAnno(ids[0]); document.querySelector('#annobar [data-lay="back"]').click();
            requestAnimationFrame(()=>requestAnimationFrame(()=>{ const m=document.querySelector(".miu-selhost .miu-selmirror");
              const out=m?["x","mov","rot","lup","ldn"].map(c=>{ const n=m.querySelector(":scope > ."+c); if(!n)return false; const q=n.getBoundingClientRect();
                const e=document.elementFromPoint(q.x+q.width/2,q.y+q.height/2); return e===n||n.contains(e); }):["no frame"];
              S.annos=S.annos.filter(a=>ids.indexOf(a.id)<0); selectAnno(null); layoutAnnos(); res(out); })); })""")
        check("v1.101 RFDS: the selected mark's handles are never under another redline", hv == [True]*5, hv)
        # v1.103 — a stamp resize (every stamp redrawn and re-placed) is ONE undo step, in both tools
        um = await m.evaluate("""async()=>{ const f=Object.assign({},copFields(),{gc:"TSC CONSTRUCTION LLC",poc:"JOSHUA BEAVER",place:"auto"});
            await copPlaceOn(0,f); await copPlaceOn(1,f); const gs=copStampsOn(null);
            const hs=()=>copStampsOn(null).map(g=>+copPartsOf(g).box.nh.toFixed(5)); const before=hs(), L=S.history.length;
            pushHistory(); copPartsOf(gs[0]).box.nh*=1.5; await copRescaleAll(gs[0]); const steps=S.history.length-L; undo();
            const ok=JSON.stringify(hs())===JSON.stringify(before); copRemoveFrom(0); copRemoveFrom(1); S.copKrel=1; layoutAnnos(); return [steps, ok]; }""")
        check("v1.103 Mark It Up: resizing every stamp is one undo step", um == [1, True], um)
        ur = await r.evaluate("""async()=>{ await stampDocument({status:"REDLINED",gc:"TSC CONSTRUCTION LLC",poc:"JOSHUA BEAVER",date:"11/20/2026"},"auto");
            const ks=()=>allStamps().map(a=>+a.nw.toFixed(4)); const before=ks(), L=S.history.length; const a=allStamps()[0];
            pushHistory(); a.stScale=1.6; stampFit(a); await _miuRescaleStamps(a); const after=ks(); const steps=S.history.length-L; undo();
            const ok=JSON.stringify(ks())===JSON.stringify(before), all=after.every(v=>v===after[0]); S.annos=S.annos.filter(x=>x.kind!=="stamp"); _miuStampK=1; layoutAnnos();
            return [steps, ok, all]; }""")
        check("v1.103 RFDS: one stamp's resize sizes them all, and is one undo step", ur == [1, True, True], ur)
        # v1.104 — RFDS: a photo goes under the redlines already on the page, and a new redline over a photo
        ph = await r.evaluate("""()=>{ const before=addText(0,.3,.3,"OLD");
            const img={id:seq++,page:0,kind:"img",src:"data:image/gif;base64,R0lGODlhAQABAAAAACw=",nx:.25,ny:.25,nw:.2,nh:.1,text:"",orig:"",align:"center",size:8,manualW:true};
            S.annos.push(img); layoutAnnos(); const after=addText(0,.32,.3,"NEW"); layoutAnnos(); selectAnno(null);
            const z=id=>S.annos.find(a=>a.id===id).z; const r=[z(img.id)<z(before), z(img.id)<z(after)];
            S.annos=S.annos.filter(a=>[before,after,img.id].indexOf(a.id)<0); layoutAnnos(); return r; }""")
        check("v1.104 RFDS: redlines stay over a photo, before and after it is added", ph == [True, True], ph)
        cap = await r.evaluate('(()=>{const e=document.querySelector(".logo-sub"); return e?e.getBoundingClientRect().width:0})()')
        check("v1.104 RFDS: no visible caption under the logo", cap <= 2, cap)
        # v1.105 — RFDS: a photo is placed under strokes and text redlines, at once
        pu = await r.evaluate("""async()=>{ const c=document.createElement("canvas"); c.width=60; c.height=40; const x=c.getContext("2d"); x.fillStyle="#1e78dc"; x.fillRect(0,0,60,40);
            const bl=await new Promise(res=>c.toBlob(res,"image/png")); const lid=addLine(0,.2,.3,.6,.3); const tid=addText(0,.3,.28,"REDLINE");
            const id=await addPhotoFromFile(new File([bl],"p.png",{type:"image/png"}),{nx:.4,ny:.3}); selectAnno(null);
            await new Promise(r=>requestAnimationFrame(()=>r()));
            const q=document.querySelector(".page").getBoundingClientRect(); const at=(nx,ny)=>{ const e=document.elementFromPoint(q.left+nx*q.width,q.top+ny*q.height); return e.tagName.toLowerCase(); };
            const img=S.annos.find(a=>a.id===id); const r=[!!img.under, at(.45,.3)];
            S.annos=S.annos.filter(a=>a.id!==id&&a.id!==tid); S.lines=S.lines.filter(l=>l.id!==lid); layoutAnnos(); drawAllLines(); return r; }""")
        check("v1.105 RFDS: a new photo sits under the strokes and redlines", pu == [True, "line"], pu)
        # v1.106 — a bracket, backslash or accent in a redline's text survives the export, in both tools
        import pypdf as _pp, logging as _lg; _lg.disable(_lg.CRITICAL)
        TR = ["INSTALLED (TOP", "A) B\\C", "ÄÖ 5° ±"]
        async def _exp(fr, click):
            ids = await fr.evaluate('ts=>ts.map((t,i)=>addText(0,.2,.2+i*.05,t))', TR); await pg.wait_for_timeout(400); await pg.keyboard.press("Escape")
            async with pg.expect_download(timeout=60000) as dl:
                if click: await fr.click(click)
                else: await fr.evaluate("exportPdf()")
            path = os.path.join(TMP, "exp%d.pdf" % len(ids)); await (await dl.value).save_as(path)
            await fr.evaluate('ids=>{ S.annos=S.annos.filter(a=>ids.indexOf(a.id)<0); layoutAnnos(); }', ids)
            rd = _pp.PdfReader(path, strict=True); got = []
            for pg_ in rd.pages:
                for an in (pg_.get("/Annots") or []):
                    o = an.get_object()
                    if o.get("/Subtype") == "/FreeText" and str(o.get("/Contents")) in TR and o.get("/AP"): got.append(str(o.get("/Contents")))
            return sorted(got)
        await pg.evaluate('MIU_WS.activate("t1")'); await pg.wait_for_timeout(600)
        check("v1.106 Mark It Up: brackets and accents in a redline survive the export", await _exp(m, None) == sorted(TR))
        await pg.evaluate('MIU_WS.activate("%s")' % tabs[-1]["id"]); await pg.wait_for_timeout(600)
        check("v1.106 RFDS: brackets and accents in a redline survive the export", await _exp(r, "#dlPdf") == sorted(TR))
        mg = await r.evaluate("""()=>{ const o=window.__b0; return typeof buildRedlineReport==="function" && /design and as-built/.test(buildRedlineReport.toString()); }""")
        check("v1.106 RFDS report merges a field with its as-built twin", mg)
        # v1.107 — motion: presses, opening bars and menus animate in both tools, and only through scale/translate/opacity
        mo = await m.evaluate("""()=>{ const s=[...document.styleSheets].map(x=>{ try{ return [...x.cssRules].map(r=>r.cssText).join("\\n"); }catch(e){ return ""; } }).join("\\n");
            return [/@keyframes moTap/.test(s), /@keyframes moPop/.test(s), !/@keyframes mo[A-Za-z]+\\s*\\{[^}]*(width|height|left|top|margin|padding)\\s*:/.test(s)]; }""")
        check("v1.107 motion is in Mark It Up and never animates layout", mo == [True, True, True], mo)
        rm = await r.evaluate('[...document.scripts].some(s=>/mo-tap/.test(s.textContent)) && /moPop/.test((document.getElementById("wsMiuAllCss")||{}).textContent||"")')
        check("v1.107 the RFDS tab has the same motion", rm)
        # v1.108 — every enabled clickable control on screen answers a press, in both tools
        COV = """()=>{ const all=[...document.querySelectorAll("body *")].filter(n=>{ const r=n.getBoundingClientRect(); if(r.width<6||r.height<6||r.width>420||r.height>140)return false;
   const cs=getComputedStyle(n); if(cs.visibility==="hidden"||cs.display==="none"||cs.display==="inline")return false;
   if(n.closest(".page,.anno,svg.draw"))return false;
   return n.matches("button,[role=button],a[href],select,summary")||cs.cursor==="pointer"; })
  .filter(n=>!n.parentElement.closest("button,[role=button]"));  // outermost clickable only
  const miss=[]; let ok=0;
  all.forEach(n=>{ const r=n.getBoundingClientRect(); const x=r.left+r.width/2, y=r.top+r.height/2; const top=document.elementFromPoint(x,y); if(!top||!(n===top||n.contains(top)))return;
    top.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,button:0,clientX:x,clientY:y}));
    if(n.disabled){ return; } if(n.classList.contains("mo-tap")||n.querySelector(".mo-tap")||n.closest(".mo-tap"))ok++; else miss.push((n.id?"#"+n.id:"")+"."+String(n.className).split(" ").slice(0,2).join(".")+"<"+n.tagName.toLowerCase()); 
    document.querySelectorAll(".mo-tap").forEach(x=>x.classList.remove("mo-tap")); });
  return {ok, miss}; }"""
        await pg.evaluate('MIU_WS.activate("t1")'); await pg.wait_for_timeout(500)
        cm = await m.evaluate(COV); await pg.evaluate('MIU_WS.activate("%s")' % tabs[-1]["id"]); await pg.wait_for_timeout(500); cr = await r.evaluate(COV)
        check("v1.108 every clickable control animates on press (Mark It Up and RFDS)", not cm["miss"] and not cr["miss"] and cm["ok"] > 15 and cr["ok"] > 15, (cm, cr))
        check("no page errors (v88)", not errs, errs)
        await b.close()

        # ---- v94 a document goes to its tool ----
        rf_pdf = doc("SOH3361 RFDS.pdf", [["RFDS Details", "Site Details"], ["Design Summary", "RF Inventory (Final)"]])
        b, pg, errs = await fresh(p, route=True)
        m = await frame_of(pg, "t1"); await m.set_input_files("#file", rf_pdf); await pg.wait_for_timeout(7000)
        tabs = await pg.evaluate("MIU_WS.tabs()")
        check("v94 an RFDS opened in Mark It Up moves to the RFDS tool", len(tabs) == 1 and tabs[0]["tool"] == "rfds" and tabs[0]["name"], tabs)
        r = await frame_of(pg, tabs[0]["id"]); await r.set_input_files("#file", kinds[0][0]); await pg.wait_for_timeout(7000)
        tabs = await pg.evaluate("MIU_WS.tabs()")
        check("v94 anything else opened in RFDS moves to Mark It Up (the RFDS tab keeps its own document)",
              any(t["tool"] == "miu" and t["title"].startswith("Mount Analysis") for t in tabs) and any(t["tool"] == "rfds" and t["name"] for t in tabs), tabs)
        # v1.102 — by name, before it opens: the file never draws in the wrong tool, and the hand-over is quick
        import time as _t
        tabs = await pg.evaluate("MIU_WS.tabs()"); mt = [t for t in tabs if t["tool"] == "miu"][0]
        await pg.evaluate('MIU_WS.open("miu")'); await pg.wait_for_timeout(2500)
        tabs = await pg.evaluate("MIU_WS.tabs()"); empty = [t for t in tabs if t["tool"] == "miu" and not t["name"]][0]
        e = await frame_of(pg, empty["id"]); n0 = len(tabs); t0 = _t.time()
        await e.evaluate('window.__drawn=0; const o=S; 1')
        await e.set_input_files("#file", doc("KSL06195_RFDS.pdf", [["anything"]]))
        for _ in range(60):
            tabs = await pg.evaluate("MIU_WS.tabs()")
            if any(t["tool"] == "rfds" and t["name"] and "KSL06195" in t["name"] for t in tabs): break
            await pg.wait_for_timeout(100)
        dt = _t.time() - t0
        await pg.wait_for_timeout(600); tabs = await pg.evaluate("MIU_WS.tabs()")
        check("v1.102 an RFDS dropped on an empty Mark It Up tab opens in RFDS, and the empty tab goes",
              any(t["tool"] == "rfds" and "KSL06195" in (t["name"] or "") for t in tabs) and all(t["id"] != empty["id"] for t in tabs), (tabs, round(dt, 1)))
        check("v1.102 the hand-over takes under three seconds", dt < 3, round(dt, 1))
        # v95 — even a scan (no text at all) opened in RFDS goes to Mark It Up
        scan = os.path.join(TMP, "scan.pdf"); c = _cv.Canvas(scan); c.rect(100, 100, 300, 400, fill=1); c.showPage(); c.save()
        await pg.evaluate('MIU_WS.open("rfds")'); await pg.wait_for_timeout(4500)
        tabs = await pg.evaluate("MIU_WS.tabs()"); rid = tabs[-1]["id"]
        r = await frame_of(pg, rid); await r.set_input_files("#file", scan); await pg.wait_for_timeout(9000)
        tabs = await pg.evaluate("MIU_WS.tabs()")
        check("v95 a non-RFDS with no text opened in RFDS moves to Mark It Up",
              all(t["id"] != rid for t in tabs) and any(t["tool"] == "miu" and t["name"] and "scan" in t["name"] for t in tabs), tabs)
        check("no page errors (v94 routing)", not errs, errs)
        await b.close()

        # ---- v86 the WEB build (what Vercel serves) puts the page in <body>; the icon must reach <head> ----
        web = os.path.join(os.path.dirname(os.path.abspath(ART)), "..", "public", "index.html")
        if os.path.exists(web):
            b = await p.chromium.launch(); pg = await b.new_page()
            await pg.goto("file://" + os.path.abspath(web)); await pg.wait_for_timeout(4500)
            ico = await pg.evaluate("""()=>{ const l=document.getElementById("favIcon"); return [l&&l.parentElement.tagName,
              document.querySelectorAll('link[rel~="icon"]').length] }""")
            check("v86 web build: the tool's icon is in <head>, and the only one", ico == ["HEAD", 1], ico)
            await b.close()
        else:
            print("skip web-build icon check (no public/index.html — run node build.mjs --target=both)")

        # ---- v1.109 ----
        from reportlab.pdfgen import canvas as _cv
        ANT = os.path.join(TMP, "ant.pdf"); c = _cv.Canvas(ANT, pagesize=(792, 612)); c.setFont("Helvetica-Bold", 12)
        c.drawString(40, 570, "Antenna Position Details (Final)"); c.setFont("Times-Roman", 10)
        rows = [("Sec-Pos", "A-1", "B-1", "C-1"), ("Vendor", "COMMSCOPE", "COMMSCOPE", "COMMSCOPE"),
                ("Model", "NNH4-65C-R6-V3", "NNH4-65C-R6-V3", "NNH4-65C-R6-V3"), ("Rad Center (Design)", "283", "283", "283"),
                ("Rad Center (As-Built)", "283", "283", "283"), ("Azimuth (Design)", "14", "134", "254")]
        for i, r in enumerate(rows):
            y = 520 - i * 26; c.drawString(40, y, r[0])
            for j, v in enumerate(r[1:]):
                w = c.stringWidth(v, "Times-Roman", 10); c.drawString(300 + j * 150 - w / 2, y, v)
            c.line(30, y - 8, 760, y - 8)
        for j in range(4): c.line(220 + j * 150, 540, 220 + j * 150, 370)
        c.showPage(); c.save()
        b, pg, errs = await fresh(p)
        m = await frame_of(pg, "t1"); await m.set_input_files("#file", PDF); await pg.wait_for_timeout(1500)
        await pg.evaluate('MIU_WS.open("rfds")'); await pg.wait_for_timeout(4500)
        r = await frame_of(pg, "t2"); await r.set_input_files("#file", ANT); await pg.wait_for_timeout(2500)
        # 1. Analyze takes the redlines already on the document into its tables
        await r.evaluate("""()=>{ const t=S.pages[0].items.filter(t=>t.str.trim()==="283").sort((a,b)=>(a.ny-b.ny)||(a.nx-b.nx))[4];
            addText(0,t.nx-0.004,t.ny-0.002,"288"); const a=S.annos[S.annos.length-1]; a.nw=t.nw+0.01; a.nh=t.nh+0.004; layoutAnnos(); }""")
        await pg.keyboard.press("Escape")
        await r.evaluate('async()=>{ S.analysis=null; await analyzeRFDS(); }'); await pg.wait_for_timeout(1500)
        az = await r.evaluate('JSON.stringify(S.analysis.antennaPosition.map(x=>[x.secPos,x.radCenterAsBuilt,x._orig_radCenterAsBuilt,!!x._radAsBuiltEdited]))')
        check("v1.109 Analyze reads a redline already on the RFDS into its table (B-1 as-built 288, printed 283)",
              az == '[["A-1","283","283",false],["B-1","288","283",true],["C-1","283","283",false]]', az)
        # 3. a theme changed in one tool reaches the other at once, and both save it
        await r.evaluate('setPaletteById("pal-forest"); 1'); await pg.wait_for_timeout(400)
        th = await m.evaluate('[document.documentElement.classList.contains("pal-forest"), localStorage.getItem("ma.paletteId"), localStorage.getItem("rfds.paletteId")]')
        check("v1.109 a theme chosen in RFDS reaches the Mark It Up tab live and is saved for both", th == [True, "pal-forest", "pal-forest"], th)
        await pg.evaluate('MIU_WS.activate("t1")'); await pg.wait_for_timeout(900)
        # 5. the select box takes whole marks by default; touching is the other choice
        async def box(a, bb, alt=False):
            rr = await m.evaluate('(()=>{const r=document.querySelector(".page").getBoundingClientRect(); return [r.x,r.y,r.width,r.height];})()')
            fe = await (await m.frame_element()).bounding_box()
            X = lambda nx: fe["x"] + rr[0] + nx * rr[2]; Y = lambda ny: fe["y"] + rr[1] + ny * rr[3]
            await pg.mouse.move(X(a[0]), Y(a[1])); await pg.mouse.down(); await pg.mouse.move(X(bb[0]), Y(bb[1]), steps=8)
            if alt: await pg.keyboard.down("Alt")
            await pg.mouse.up()
            if alt: await pg.keyboard.up("Alt")
            await pg.wait_for_timeout(300)
            return await m.evaluate('S.selMulti.size')
        await m.evaluate('(()=>{ window._sv=[addText(0,.30,.50,"AAAAAAAAAA"),addText(0,.30,.70,"BBBBBBBBBB")]; layoutAnnos(); selectAnno(null); setMode("select"); })()')
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        sv = [await box((0.27, 0.47), (0.33, 0.76)), await box((0.27, 0.47), (0.33, 0.76), alt=True), await box((0.25, 0.45), (0.75, 0.80))]
        await m.evaluate('skSetSelWhole(false)'); sv.append(await box((0.27, 0.47), (0.33, 0.56))); await m.evaluate('skSetSelWhole(true)')
        check("v1.109 select box: whole marks by default, Alt/touching takes what it crosses", sv == [0, 2, 2, 1], sv)
        # 4. a group keeps its frame after a drag and an undo
        await m.evaluate('(()=>{ clearMulti(); _sv.forEach(i=>S.selMulti.add(i)); paintMulti(); groupSelected(); paintMulti(); })()'); await pg.wait_for_timeout(300)
        gb = await m.evaluate('(()=>{const q=document.querySelector(".gframe").getBoundingClientRect(); return [q.x+q.width/2,q.y+q.height/2];})()')
        fe = await (await m.frame_element()).bounding_box()
        await pg.mouse.move(fe["x"] + gb[0], fe["y"] + gb[1]); await pg.mouse.down(); await pg.mouse.move(fe["x"] + gb[0] + 40, fe["y"] + gb[1] + 25, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(300)
        await pg.keyboard.press("Control+z"); await pg.wait_for_timeout(400)
        gf = await m.evaluate('[multiCount(), document.querySelectorAll(".gframe").length]')
        check("v1.109 a group keeps its frame/dragger after a drag and Ctrl+Z", gf[0] >= 2 and gf[1] == 1, gf)
        await m.evaluate('(()=>{ clearMulti(); selectAnno(null); })()')
        # 6. picture editor: a click outside keeps the edit, and reopening has Undo/Redo
        await m.evaluate('''(()=>{ const c=document.createElement("canvas"); c.width=120; c.height=60; const g=c.getContext("2d"); g.fillStyle="#d00"; g.fillRect(10,10,50,30);
          const a={id:900001,kind:"img",page:0,nx:.3,ny:.3,nw:.2,nh:.1,src:c.toDataURL("image/png")}; S.annos.push(a); layoutAnnos(); skEditor(a); })()''')
        await pg.wait_for_timeout(1200)
        await m.evaluate('document.querySelector(\'.sk-edb[data-k="turnleft"]\').click()'); await pg.wait_for_timeout(400)
        await pg.mouse.click(fe["x"] + 8, fe["y"] + fe["height"] - 8); await pg.wait_for_timeout(600)
        kept = await m.evaluate('[!!document.querySelector(".sk-edit"), S.annos.find(a=>a.id===900001).nw<0.2]')
        await m.evaluate('skEditor(S.annos.find(a=>a.id===900001))'); await pg.wait_for_timeout(1200)
        ur = [await m.evaluate('document.querySelector(\'.sk-edb[data-k="undo"]\').disabled')]
        await m.evaluate('document.querySelector(\'.sk-edb[data-k="undo"]\').click()'); await pg.wait_for_timeout(400)
        ur.append(await m.evaluate('(()=>{const c=document.querySelector(".sk-edit canvas"); return [c.width,c.height];})()'))
        await m.evaluate('document.querySelector(\'.sk-edb[data-k="redo"]\').click()'); await pg.wait_for_timeout(400)
        ur.append(await m.evaluate('(()=>{const c=document.querySelector(".sk-edit canvas"); return [c.width,c.height];})()'))
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        check("v1.109 picture edit: a click outside keeps it; reopened, Undo and Redo still work",
              kept == [False, True] and ur == [False, [120, 60], [60, 120]], (kept, ur))
        # 2. a PDF dropped on a tab that holds a document opens in a new tab
        n0 = len(await pg.evaluate("MIU_WS.tabs()"))
        pdf_b64 = __import__("base64").b64encode(open(PDF, "rb").read()).decode()
        await m.evaluate("""b=>{ const by=Uint8Array.from(atob(b),c=>c.charCodeAt(0)); const f=new File([by],"dropped.pdf",{type:"application/pdf"});
            const dt=new DataTransfer(); dt.items.add(f); const el=document.querySelector(".page");
            el.dispatchEvent(new DragEvent("dragover",{dataTransfer:dt,bubbles:true,cancelable:true}));
            el.dispatchEvent(new DragEvent("drop",{dataTransfer:dt,bubbles:true,cancelable:true})); }""", pdf_b64)
        await pg.wait_for_timeout(5000)
        tabs = await pg.evaluate("MIU_WS.tabs()")
        check("v1.109 a PDF dropped on a tab with a document opens in a new tab (the first keeps its own)",
              len(tabs) == n0 + 1 and "dropped" in (tabs[-1]["name"] or "") and tabs[-1]["active"] and "dropped" not in (tabs[0]["name"] or ""), tabs)
        check("no page errors (v1.109)", not errs, errs)
        await b.close()

        # ---- v1.110 ----
        RF = os.path.join(TMP, "rf.pdf"); c = _cv.Canvas(RF, pagesize=(842, 595)); c.setFont("Helvetica-Bold", 11)
        c.drawString(20, 560, "RF Inventory Details (Final)"); c.setFont("Helvetica", 7)
        cols = [("Sec- Pos", 20), ("Equipment Type", 60), ("Vendor", 130), ("Model", 200), ("Linked Cells", 300), ("Technology", 400),
                ("RRH Position", 470), ("From/Cpri Info", 540), ("Common Name", 620), ("Status", 720)]
        for nme, x in cols: c.drawString(x, 530, nme)
        c.line(15, 524, 830, 524)
        rows = [("A-1", "ANTENNA", "COMMSCOPE", "NNH4-65C-R6", "CELL_A1", "-", "-", "-/-", "-", "UPDATE"),
                ("A-1", "SQUID", "RAYCAP", "DC6-48-60-18-8F", "-", "-", "-", "-/-", "-", "UPDATE"),
                ("A-3", "SQUID", "RAYCAP", "DC6-48-60-18-8F", "-", "-", "-", "-/-", "-", "UPDATE"),
                ("B-1", "ANTENNA", "COMMSCOPE", "NNH4-65C-R6", "CELL_B1", "-", "-", "-/-", "-", "UPDATE")]
        for i, rw in enumerate(rows):
            y = 508 - i * 22
            for (nme, x), v in zip(cols, rw): c.drawString(x, y, v)
            c.line(15, y - 8, 830, y - 8)
        c.showPage(); c.save()
        b, pg, errs = await fresh(p)
        await pg.evaluate('MIU_WS.open("rfds")'); await pg.wait_for_timeout(4500)
        r = await frame_of(pg, "t2"); await r.set_input_files("#file", RF); await pg.wait_for_timeout(2500)
        await r.evaluate('''()=>{ const it=S.pages[0].items; const put=(t,v,w)=>{ addText(0,t.nx-0.002,t.ny-0.002,v); const a=S.annos[S.annos.length-1]; a.nw=Math.max(t.nw+0.006,w||0); a.nh=t.nh+0.004; };
           const dc=it.filter(t=>t.str.trim()==="DC6-48-60-18-8F").sort((a,b)=>a.ny-b.ny); put(dc[0],"DC6-48-60-18-8C-EV",0.09); put(dc[1],"DC6-48-60-18-8C-EV",0.09);
           put(it.find(t=>t.str.trim()==="A-3"),"C-3"); layoutAnnos(); }''')
        await pg.keyboard.press("Escape")
        await r.evaluate('async()=>{ S.analysis=null; await analyzeRFDS(); renderAnalyze(); renderAnalyze(); }'); await pg.wait_for_timeout(1000)
        rf = await r.evaluate('JSON.stringify(S.analysis.rfInventory.rows.map(x=>[x.cells["Sec- Pos"],x.cells.Model]))')
        check("v1.110 RF Inventory redlines already on the document stay in the table through a render",
              rf == '[["A-1","NNH4-65C-R6"],["A-1","DC6-48-60-18-8C-EV"],["C-3","DC6-48-60-18-8C-EV"],["B-1","NNH4-65C-R6"]]', rf)
        # the As-Built follows a Design that changed, over an older As-Built redline; an unchanged Design keeps its As-Built redline
        await r.evaluate('()=>{ S.annos=S.annos.filter(a=>a.kind==="stamp"); layoutAnnos(); }')
        await r.set_input_files("#file", ANT); await pg.wait_for_timeout(2500)
        await r.evaluate('''()=>{ const it=S.pages[0].items.filter(t=>t.str.trim()==="283").sort((a,b)=>(a.ny-b.ny)||(a.nx-b.nx));
           const put=(t,v)=>{ addText(0,t.nx-0.004,t.ny-0.002,v); const a=S.annos[S.annos.length-1]; a.nw=t.nw+0.01; a.nh=t.nh+0.004; };
           put(it[1],"288"); put(it[4],"290"); put(it[5],"295"); layoutAnnos(); }''')
        await pg.keyboard.press("Escape")
        await r.evaluate('async()=>{ S.analysis=null; await analyzeRFDS(); }'); await pg.wait_for_timeout(1500)
        ab = [await r.evaluate('JSON.stringify(S.analysis.antennaPosition.map(x=>[x.radCenterDesign,x.radCenterAsBuilt]))')]
        await r.evaluate('()=>{ const x=S.analysis.antennaPosition[2]; azBeginEdit(); antSet(x,"radCenterDesign","300"); x._radDesEdited=true; antReDerive(x); renderAnalyze(); }')
        ab.append(await r.evaluate('JSON.stringify(S.analysis.antennaPosition.map(x=>[x.radCenterDesign,x.radCenterAsBuilt]))'))
        await r.evaluate('()=>{ applyAnalysis("add",null); }'); await pg.wait_for_timeout(1500)
        ab.append(await r.evaluate('S.annos.filter(a=>a.page===0&&a.kind!=="stamp"&&!a.st&&String(a.text||"").trim()).map(a=>a.text).sort().join(",")'))
        check("v1.110 As-Built follows a changed Design over an old As-Built redline; Apply replaces it",
              ab == ['[["283","283"],["288","288"],["283","295"]]', '[["283","283"],["288","288"],["300","300"]]', "288,288,300,300"], ab)
        # Update puts stamps back where the placer puts them, and off-page stamps back on the page (RFDS, then Mark It Up)
        await r.evaluate('()=>{ document.querySelector(".ma-stampgo").click(); }'); await pg.wait_for_timeout(3000)
        s0 = await r.evaluate('S.annos.filter(a=>a.kind==="stamp").map(a=>[a.nx.toFixed(3),a.ny.toFixed(3)]).join(" ")')
        await r.evaluate('()=>{ const s=S.annos.filter(a=>a.kind==="stamp")[0]; s.nx=0.97; s.ny=0.5; layoutAnnos(); selectAnno(null); document.querySelector(".ma-stampgo").click(); }')
        await pg.wait_for_timeout(3000)
        s1 = await r.evaluate('S.annos.filter(a=>a.kind==="stamp").map(a=>[a.nx.toFixed(3),a.ny.toFixed(3)]).join(" ")')
        await pg.evaluate('MIU_WS.activate("t1")'); await pg.wait_for_timeout(800)
        m = await frame_of(pg, "t1"); await m.set_input_files("#file", PDF); await pg.wait_for_timeout(2000)
        await m.evaluate('()=>{ maSetTab("stamp"); maPanelOpen(true); }'); await pg.wait_for_timeout(600)
        await m.evaluate('()=>{ document.querySelector(".ma-stampgo").click(); }'); await pg.wait_for_timeout(5000)
        POS = 'copStampsOn(null).map(g=>{const p=copPartsOf(g); return p.box.nx.toFixed(3)+","+p.box.ny.toFixed(3)+"/"+p.title.nx.toFixed(3);}).join(" ")'
        m0 = await m.evaluate(POS)
        await m.evaluate('()=>{ const g=copStampsOn(null); S.annos.forEach(a=>{ if(a.group===g[0]&&a.copRole){ a.nx+=0.2; } if(a.group===g[1]&&a.copRole){ a.nx-=0.3; a.ny+=0.4; } }); layoutAnnos(); selectAnno(null); clearMulti(); document.querySelector(".ma-stampgo").click(); }')
        await pg.wait_for_timeout(5000)
        m1 = await m.evaluate(POS)
        check("v1.110 Update stamp realigns moved and off-page stamps (RFDS and Mark It Up)", s0 == s1 and m0 == m1 and len(m0) > 0, (s0, s1, m0, m1))
        check("no page errors (v1.110)", not errs, errs)
        await b.close()

        # ---- v1.111 — a redlined RFDS routed from Mark It Up by its pages keeps its redlines ----
        RFS = os.path.join(TMP, "rfsrc.pdf"); c = _cv.Canvas(RFS, pagesize=(842, 595)); c.setFont("Helvetica", 10)
        for txt in ["RFDS Details  Site Details  Supplier Redline As Built RFDS", "Antenna Position Details (Final)  Rad Center (Design) 283",
                    "RF Inventory Details (Final)  Sec- Pos  Equipment Type"]:
            c.drawString(60, 520, txt); c.drawString(300, 400, "283"); c.showPage()
        c.save()
        b, pg, errs = await fresh(p)
        await pg.evaluate('MIU_WS.open("rfds")'); await pg.wait_for_timeout(4500)
        r = await frame_of(pg, "t2"); await r.set_input_files("#file", RFS); await pg.wait_for_timeout(3000)
        await r.evaluate('''()=>{ const it=S.pages[1].items.find(x=>x.str.trim()==="283"); const id=addText(1,it.nx-0.003,it.ny-0.002,"288");
           const a=S.annos.find(z=>z.id===id); a.nw=it.nw+0.012; a.nh=it.nh+0.004; layoutAnnos(); }''')
        await pg.keyboard.press("Escape")
        async with pg.expect_download(timeout=30000) as dl: await r.evaluate('()=>{ exportPdf(); }')
        RED = os.path.join(TMP, "SITE9.pdf"); await (await dl.value).save_as(RED)
        await b.close()
        b, pg, errs = await fresh(p, route=True)
        await pg.wait_for_timeout(5000)
        m = await frame_of(pg, "t1"); await m.set_input_files("#file", RED); await pg.wait_for_timeout(14000)
        tabs = await pg.evaluate("MIU_WS.tabs()")
        rt = [t for t in tabs if t["tool"] == "rfds" and t["name"]]
        got = (await (await frame_of(pg, rt[0]["id"])).evaluate('S.annos.filter(a=>a.kind!=="stamp").map(a=>a.text+"@"+a.page)')) if rt else None
        check("v1.111 a redlined RFDS opened in Mark It Up and moved to RFDS keeps its redlines, editable", got == ["288@1"], (tabs, got))
        check("no page errors (v1.111)", not errs, errs)
        await b.close()

        # ---- v1.112 — encrypted PDFs (owner password) unlock on open and export plain, in both tools ----
        import pypdf
        ENC = {}
        for alg in ["AES-256", "RC4-128"]:
            w = pypdf.PdfWriter(clone_from=PDF); w.encrypt(user_password="", owner_password="owner", algorithm=alg)
            ENC[alg] = os.path.join(TMP, "enc-%s.pdf" % alg); w.write(ENC[alg])
        b, pg, errs = await fresh(p)
        m = await frame_of(pg, "t1"); await m.set_input_files("#file", ENC["AES-256"]); await pg.wait_for_timeout(3000)
        await m.evaluate('()=>{ addText(0,.3,.3,"FIELD (OK)"); layoutAnnos(); }'); await pg.keyboard.press("Escape")
        async with pg.expect_download(timeout=60000) as dl: await m.evaluate('()=>{ exportPdf(); }')
        mo = os.path.join(TMP, "enc-miu-out.pdf"); await (await dl.value).save_as(mo)
        await pg.evaluate('MIU_WS.open("rfds")'); await pg.wait_for_timeout(4500)
        r = await frame_of(pg, "t2"); await r.set_input_files("#file", ENC["RC4-128"]); await pg.wait_for_timeout(3000)
        await r.evaluate('()=>{ addText(0,.3,.3,"288"); layoutAnnos(); }'); await pg.keyboard.press("Escape")
        async with pg.expect_download(timeout=60000) as dl: await r.evaluate('()=>{ exportPdf(); }')
        ro = os.path.join(TMP, "enc-rfds-out.pdf"); await (await dl.value).save_as(ro)
        res = []
        for f, want in [(mo, "FIELD (OK)"), (ro, "288")]:
            rd = pypdf.PdfReader(f)
            res.append([rd.is_encrypted, len(rd.pages), [str(a.get_object().get("/Contents", "")) for a in (rd.pages[0].get("/Annots") or [])], "Page 2" in (rd.pages[1].extract_text() or "")])
        check("v1.112 an encrypted PDF (AES-256 in Mark It Up, RC4 in RFDS) exports plain, with its redline and its text",
              res == [[False, 10, ["FIELD (OK)"], True], [False, 10, ["288"], True]], res)
        check("no page errors (v1.112)", not errs, errs)
        await b.close()

        # ---- v1.113 — host services reach the tabs; saves survive a full local store; Ctrl+S always saves ----
        HOST = '''if(window===window.top){ window.__saved=[]; window.__kv={};
          window.claude={use:async n=>n==="downloads"?{save:async o=>{ window.__saved.push(o.filename); }}:null};
          window.storage={get:async k=>(k in window.__kv?{key:k,value:window.__kv[k]}:null),set:async(k,v)=>{ window.__kv[k]=v; return {key:k,value:v}; },
            list:async p=>({keys:Object.keys(window.__kv).filter(k=>!p||k.indexOf(p)===0)}),delete:async k=>{ delete window.__kv[k]; return {deleted:true}; }}; }'''
        b, pg, errs = await fresh(p, init=HOST)
        m = await frame_of(pg, "t1"); await m.set_input_files("#file", PDF); await pg.wait_for_timeout(2500)
        await m.evaluate('()=>{ addText(0,.3,.3,"NOTE"); layoutAnnos(); autosave(true); }'); await pg.wait_for_timeout(1500)
        await m.evaluate('()=>{ exportPdf(); }'); await pg.wait_for_timeout(3000)
        await pg.evaluate('MIU_WS.open("rfds")'); await pg.wait_for_timeout(4500)
        r = await frame_of(pg, "t2"); await r.set_input_files("#file", PDF); await pg.wait_for_timeout(2500)
        await r.evaluate('()=>{ addText(0,.3,.3,"288"); layoutAnnos(); }'); await pg.keyboard.press("Escape")
        await r.evaluate('()=>{ exportPdf(); }'); await pg.wait_for_timeout(3000)
        hs = await pg.evaluate('[window.__saved, Object.keys(window.__kv).filter(k=>/autosave/.test(k)).length]')
        check("v1.113 on claude.ai both tabs export through the host's downloads and save to its storage", len(hs[0]) == 2 and hs[1] >= 1, hs)
        check("no page errors (v1.113 host)", not errs, errs)
        await b.close()
        b, pg, errs = await fresh(p)
        m = await frame_of(pg, "t1"); await m.set_input_files("#file", PDF); await pg.wait_for_timeout(2500)
        q = await m.evaluate('''async()=>{ const real=Storage.prototype.setItem;
            Storage.prototype.setItem=function(k){ if(/autosave/.test(k))throw new DOMException("quota","QuotaExceededError"); return real.apply(this,arguments); };
            addText(0,.3,.3,"KEEP ME"); layoutAnnos();
            const r=await saveObj(saveKey(), savePayload()); const back=await _lsUnpack(await store.get(saveKey()));
            Storage.prototype.setItem=real; return [r.ok, r.shed.length, (back&&back.annos||[]).map(a=>a.text)]; }''')
        check("v1.113 a save still lands when local storage is full (the large store has it)", q == [True, 0, ["KEEP ME"]], q)
        # Ctrl+S while a redline is being typed, and while focus is on the workspace page itself
        await m.evaluate('()=>{ window.__nSave=0; document.getElementById("saveBtn").addEventListener("click",()=>window.__nSave++); }')
        await m.evaluate('()=>{ const e=document.querySelector(".anno .ed"); if(e){ e.focus(); } }')
        await pg.keyboard.press("Control+s"); await pg.wait_for_timeout(600)
        n1 = await m.evaluate('window.__nSave')
        await pg.evaluate('()=>{ document.activeElement&&document.activeElement.blur(); window.focus(); document.body.focus(); }')
        await pg.keyboard.press("Control+s"); await pg.wait_for_timeout(800)
        n2 = await m.evaluate('window.__nSave')
        fl = await m.evaluate('(document.getElementById("saveFlashTxt")||{}).textContent||""')
        check("v1.113 Ctrl+S saves while typing a redline and while the workspace page has focus", n1 == 1 and n2 == 2, (n1, n2))
        check("v1.113 the save flash says when it saved", fl.startswith("Saved · "), fl)
        # an encrypted file that reached the export still encrypted is unlocked by the load itself
        import pypdf
        w = pypdf.PdfWriter(clone_from=PDF); w.encrypt(user_password="", owner_password="o", algorithm="AES-128")
        EN = os.path.join(TMP, "enc113.pdf"); w.write(EN)
        await m.evaluate('()=>{ window.__isEnc=MIU_DECRYPT.isEncrypted; MIU_DECRYPT.isEncrypted=()=>false; }')
        await m.set_input_files("#file", EN); await pg.wait_for_timeout(3000)
        await m.evaluate('()=>{ MIU_DECRYPT.isEncrypted=window.__isEnc; addText(0,.3,.3,"X"); layoutAnnos(); }')
        async with pg.expect_download(timeout=60000) as dl: await m.evaluate('()=>{ exportPdf(); }')
        eo = os.path.join(TMP, "enc113-out.pdf"); await (await dl.value).save_as(eo)
        check("v1.113 an encrypted file that slipped past the open still exports (the load unlocks it)", not pypdf.PdfReader(eo).is_encrypted)
        check("no page errors (v1.113)", not errs, errs)
        await b.close()
        # the last session comes back after a refresh
        b, pg, errs = await fresh(p)
        m = await frame_of(pg, "t1"); await m.set_input_files("#file", PDF); await pg.wait_for_timeout(2500)
        await m.evaluate('()=>{ addText(0,.3,.3,"MIU NOTE"); layoutAnnos(); autosave(true); }')
        await pg.evaluate('MIU_WS.open("rfds")'); await pg.wait_for_timeout(4500)
        r = await frame_of(pg, "t2"); await r.set_input_files("#file", PDF); await pg.wait_for_timeout(2500)
        await r.evaluate('()=>{ addText(0,.4,.4,"288"); layoutAnnos(); autosave(true); }'); await pg.keyboard.press("Escape")
        await pg.wait_for_timeout(4000)
        await pg.reload(); await pg.wait_for_timeout(6000)
        t1 = await frame_of(pg, "t1")
        ttl = await t1.evaluate('(()=>{ const d=document.getElementById("dlg"); return d&&d.classList.contains("show")?document.getElementById("dlgTitle").textContent:""; })()')
        await t1.evaluate('()=>{ const b=[...document.querySelectorAll("#dlgBtns button")].find(b=>/Recover/.test(b.textContent)); b&&b.click(); }')
        await pg.wait_for_timeout(12000)
        tabs = await pg.evaluate("MIU_WS.tabs()"); got = []
        for t in tabs:
            if t["name"]:
                fr = await frame_of(pg, t["id"]); got.append([t["tool"], await fr.evaluate('S.annos.filter(a=>a.kind!=="stamp").map(a=>a.text)'), t["active"]])
        check("v1.113 after a refresh the last session is offered and comes back, in order, with its redlines",
              ttl == "Recover your last session?" and got == [["miu", ["MIU NOTE"], False], ["rfds", ["288"], True]], (ttl, got))
        check("no page errors (v1.113 session)", not errs, errs)
        await b.close()

        # ---- v1.114 ----
        import pypdf, base64 as _b64
        b, pg, errs = await fresh(p)
        m = await frame_of(pg, "t1"); await m.set_input_files("#file", PDF); await pg.wait_for_timeout(2500)
        # a PDF dropped on a tab with a document opens in a new tab — and that tab exports (no "type NaN")
        b64 = _b64.b64encode(open(PDF, "rb").read()).decode()
        await m.evaluate("""b=>{ const by=Uint8Array.from(atob(b),c=>c.charCodeAt(0)); const f=new File([by],"dropped.pdf",{type:"application/pdf"});
            const dt=new DataTransfer(); dt.items.add(f); const el=document.querySelector(".page");
            el.dispatchEvent(new DragEvent("dragover",{dataTransfer:dt,bubbles:true,cancelable:true})); el.dispatchEvent(new DragEvent("drop",{dataTransfer:dt,bubbles:true,cancelable:true})); }""", b64)
        await pg.wait_for_timeout(5000)
        tabs = await pg.evaluate("MIU_WS.tabs()"); n = await frame_of(pg, tabs[-1]["id"])
        await n.evaluate('()=>{ addText(0,.3,.3,"X"); layoutAnnos(); }')
        async with pg.expect_download(timeout=60000) as dl: await n.evaluate('()=>{ exportPdf(); }')
        nd = os.path.join(TMP, "dropped-out.pdf"); await (await dl.value).save_as(nd)
        check("v1.114 a PDF opened by drag-drop into a new tab exports (no 'type NaN')", len(pypdf.PdfReader(nd).pages) > 0)
        # B / I / U and the case on the mini toolbar in Mark It Up; new redlines keep them; the export writes them
        await pg.evaluate('MIU_WS.activate("t1")'); await pg.wait_for_timeout(600)
        id1 = await m.evaluate('(()=>{ setMode("redline"); const id=addText(0,.3,.5,"field verified. new mount"); layoutAnnos(); selectAnno(id); return id; })()')
        btns = await m.evaluate('[...document.querySelectorAll("#annobar .miu-tsgrp button")].map(b=>b.textContent)')
        for k in ["b", "i", "u"]: await m.evaluate(f'()=>document.querySelector("#annobar [data-ts={k}]").click()')
        await m.evaluate('()=>miuTextStyle.recase("sentence")')
        mk = await m.evaluate(f'(()=>{{ const a=S.annos.find(z=>z.id==={id1}); return [a.font,!!a.uline,a.text]; }})()')
        nw = await m.evaluate('(()=>{ selectAnno(null); setMode("redline"); maShowToolStyle("redline"); const id=addText(0,.3,.6,"next"); layoutAnnos(); const a=S.annos.find(z=>z.id===id); return [a.font,!!a.uline]; })()')
        check("v1.114 Mark It Up mini toolbar: B/I/U and Aa act on the text, and the next redline keeps B/I/U",
              btns == ["B", "I", "U", "Aa"] and mk == ["arialbolditalic", True, "Field verified. New mount"] and nw == ["arialbolditalic", True], (btns, mk, nw))
        # RFDS: the same four, a double-click on the box (not the letters) edits, a corner sizes the whole redline
        await pg.evaluate('MIU_WS.open("rfds")'); await pg.wait_for_timeout(4500)
        rt = [x for x in await pg.evaluate("MIU_WS.tabs()") if x["tool"] == "rfds"][-1]["id"]
        r = await frame_of(pg, rt); await r.set_input_files("#file", PDF); await pg.wait_for_timeout(2500)
        rid = await r.evaluate('(()=>{ const id=addText(0,.3,.5,"MODEL A"); layoutAnnos(); selectAnno(id); return id; })()')
        await pg.keyboard.press("Escape"); await r.evaluate(f'()=>selectAnno({rid})'); await pg.wait_for_timeout(400)
        for k in ["b", "u"]: await r.evaluate(f'()=>document.querySelector("#annobar [data-ts={k}]").click()')
        await r.evaluate('()=>miuTextStyle.recase("lower")')
        rk = await r.evaluate(f'(()=>{{ const a=S.annos.find(z=>z.id==={rid}); return [!!a.bold,!!a.uline,a.text]; }})()')
        fe = await (await r.frame_element()).bounding_box()
        h = await r.evaluate('()=>{ const e=[...document.querySelectorAll(".miu-selhost .rz.se, .anno.sel > .rz.se")].filter(e=>e.getBoundingClientRect().width>0).pop(); const q=e.getBoundingClientRect(); return [q.x+q.width/2,q.y+q.height/2]; }')
        s0 = await r.evaluate(f'S.annos.find(z=>z.id==={rid}).size')
        await pg.mouse.move(fe["x"]+h[0], fe["y"]+h[1]); await pg.mouse.down(); await pg.mouse.move(fe["x"]+h[0]+40, fe["y"]+h[1]+20, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(400)
        s1 = await r.evaluate(f'S.annos.find(z=>z.id==={rid}).size')
        await r.evaluate('()=>{ document.activeElement&&document.activeElement.blur(); }')
        pt = await r.evaluate(f'(()=>{{ const d=document.querySelector(\'.annolayer .anno[data-id="{rid}"], .annolayer-under .anno[data-id="{rid}"]\'); const q=d.getBoundingClientRect(); return [q.x+1,q.y+q.height/2]; }})()')
        await pg.mouse.dblclick(fe["x"]+pt[0], fe["y"]+pt[1]); await pg.wait_for_timeout(300)
        ed = await r.evaluate('[!!(document.activeElement&&document.activeElement.classList.contains("ed")), !!document.querySelector(".anno.editing")]')
        await pg.keyboard.press("Escape")
        rn = await r.evaluate('(()=>{ selectAnno(null); const id=addText(0,.3,.7,"NEW"); layoutAnnos(); const a=S.annos.find(z=>z.id===id); return [!!a.bold,!!a.uline]; })()')
        async with pg.expect_download(timeout=60000) as dl: await r.evaluate('()=>{ exportPdf(); }')
        ro = os.path.join(TMP, "rfds-bold.pdf"); await (await dl.value).save_as(ro)
        fonts = set(); ul = False
        for a in pypdf.PdfReader(ro).pages[0].get("/Annots") or []:
            a = a.get_object(); apn = a.get("/AP")
            if not apn: continue
            nn = apn["/N"].get_object(); res = nn.get("/Resources")
            if res and "/Font" in res:
                for _, v in res["/Font"].get_object().items(): fonts.add(str(v.get_object().get("/BaseFont")))
            if " l S" in nn.get_data().decode("latin1"): ul = True
        check("v1.114 RFDS mini toolbar: B/U and Aa act on the text; the next redline keeps them; the export is Times-Bold and underlined",
              rk == [True, True, "model a"] and rn == [True, True] and "/Times-Bold" in fonts and ul, (rk, rn, fonts, ul))
        check("v1.114 RFDS: a corner handle sizes the whole text", s1 > s0 * 1.5, (s0, s1))
        check("v1.114 RFDS: a double-click on the text box (not the letters) opens the text", ed == [True, True], ed)
        # lighter when idle: no endless decoration, no per-frame work, almost no style passes
        await r.evaluate('()=>{ selectAnno(null); }'); await pg.wait_for_timeout(5000)
        cdp = await pg.context.new_cdp_session(pg); await cdp.send("Performance.enable")
        g = lambda ms: {x["name"]: x["value"] for x in ms["metrics"]}
        m0 = g(await cdp.send("Performance.getMetrics")); await pg.wait_for_timeout(5000); m1 = g(await cdp.send("Performance.getMetrics"))
        inf = await r.evaluate('document.getAnimations().filter(a=>{ try{ return a.effect.getComputedTiming().iterations===Infinity; }catch(e){ return false; } }).map(a=>a.animationName)')
        check("v1.114 idle: no endless decoration and almost no style work", not inf and (m1["RecalcStyleCount"] - m0["RecalcStyleCount"]) < 100 and (m1["TaskDuration"] - m0["TaskDuration"]) < 0.4,
              (inf, m1["RecalcStyleCount"] - m0["RecalcStyleCount"], round(m1["TaskDuration"] - m0["TaskDuration"], 3)))
        check("no page errors (v1.114)", not errs, errs)
        await b.close()

        # ---- v1.115 — case per click (with Title), fonts for a selection, RFDS selection frame and Mark It Up's bar ----
        BAR = '''()=>{ const b=document.getElementById("multibar"); return [...b.children].filter(e=>getComputedStyle(e).display!=="none"&&!e.hidden&&!e.classList.contains("sep")&&!e.classList.contains("mb-lbl"))
            .map(e=>e.classList.contains("miu-tsgrp")?[...e.querySelectorAll("[data-ts],[data-tcase],[data-tsfont]")].map(x=>Object.keys(x.dataset)[0]).join("+"):Object.keys(e.dataset).map(k=>k+"="+e.dataset[k]).join(",")); }'''
        b, pg, errs = await fresh(p)
        m = await frame_of(pg, "t1"); await m.set_input_files("#file", PDF); await pg.wait_for_timeout(2500)
        await m.evaluate('(()=>{ window._ids=[addText(0,.3,.3,"field one"),addText(0,.3,.4,"field two"),addText(0,.3,.5,"field three")]; layoutAnnos(); })()')
        await pg.wait_for_timeout(800); await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        await m.evaluate('()=>{ selectAnno(null); _ids.forEach(i=>S.selMulti.add(i)); paintMulti(); }'); await pg.wait_for_timeout(500)
        seq = []
        for i in range(4):
            await m.evaluate('()=>document.querySelector("#multibar [data-tcase]").click()'); seq.append(await m.evaluate('S.annos.find(a=>a.id===_ids[0]).text'))
        await m.evaluate('()=>miuTextStyle.setFont("times")')
        mf = await m.evaluate('_ids.map(i=>S.annos.find(a=>a.id===i).font)')
        check("v1.115 Aa changes the case on each click — Sentence, Title, UPPER, lower — on every selected text",
              seq == ["Field one", "Field One", "FIELD ONE", "field one"], seq)
        check("v1.115 Mark It Up: one font for every selected text, from the selection bar", mf == ["times"] * 3 and await m.evaluate('!!document.querySelector("#multibar [data-tsfont] *")'), mf)
        miubar = [x for x in await m.evaluate(BAR) if x not in ("mbprops=1", "mbsw=1", "mbarrow=1")]
        await pg.evaluate('MIU_WS.open("rfds")'); await pg.wait_for_timeout(4500)
        rt = [x for x in await pg.evaluate("MIU_WS.tabs()") if x["tool"] == "rfds"][-1]["id"]
        r = await frame_of(pg, rt); await r.set_input_files("#file", PDF); await pg.wait_for_timeout(2500)
        await r.evaluate('(()=>{ window._ids=[addText(0,.3,.3,"MODEL A"),addText(0,.3,.4,"MODEL B"),addText(0,.4,.5,"MODEL C")]; layoutAnnos(); })()')
        await pg.wait_for_timeout(800); await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        await r.evaluate('()=>{ selectAnno(null); _ids.forEach(i=>S.selMulti.add(i)); paintMulti(); }'); await pg.wait_for_timeout(500)
        rfbar = await r.evaluate(BAR)
        check("v1.115 the RFDS selection bar is Mark It Up's, control for control and in order", rfbar == miubar, (rfbar, miubar))
        fe = await (await r.frame_element()).bounding_box()
        g = await r.evaluate('(()=>{ const f=document.querySelector(".miu-gframe .miu-gmove"); if(!f)return null; const q=f.getBoundingClientRect(); return [q.x+q.width/2,q.y+q.height/2]; })()')
        before = await r.evaluate('_ids.map(i=>S.annos.find(z=>z.id===i).nx)')
        if g:
            await pg.mouse.move(fe["x"]+g[0], fe["y"]+g[1]); await pg.mouse.down(); await pg.mouse.move(fe["x"]+g[0]+60, fe["y"]+g[1]+30, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(400)
        after = await r.evaluate('_ids.map(i=>S.annos.find(z=>z.id===i).nx)')
        check("v1.115 RFDS: a selection of several gets a frame whose grip moves all of it", g is not None and all(a2 > b2 + 0.03 for a2, b2 in zip(after, before)), (g, before, after))
        await r.evaluate('()=>miuTextStyle.setFont("arial")'); await r.evaluate('()=>document.querySelector("#multibar [data-ts=b]").click()')
        rf = await r.evaluate('_ids.map(i=>{ const a=S.annos.find(z=>z.id===i); return [a.ffam,!!a.bold]; })')
        async with pg.expect_download(timeout=60000) as dl: await r.evaluate('()=>{ exportPdf(); }')
        ro = os.path.join(TMP, "rfds-fonts.pdf"); await (await dl.value).save_as(ro)
        fonts = set()
        for a in pypdf.PdfReader(ro).pages[0].get("/Annots") or []:
            nn = a.get_object()["/AP"]["/N"].get_object(); res = nn.get("/Resources")
            if res and "/Font" in res:
                for _, v in res["/Font"].get_object().items(): fonts.add(str(v.get_object().get("/BaseFont")))
        check("v1.115 RFDS: a font for every selected text, drawn and exported (Arial Bold → Helvetica-Bold)",
              rf == [["arial", True]] * 3 and fonts == {"/Helvetica-Bold"}, (rf, fonts))
        check("no page errors (v1.115)", not errs, errs)
        await b.close()

        # ---- v1.116 — the RFDS selection frame sizes every selected text, and its inside drags all of it, live ----
        b, pg, errs = await fresh(p)
        await pg.evaluate('MIU_WS.open("rfds")'); await pg.wait_for_timeout(4500)
        rt = [x for x in await pg.evaluate("MIU_WS.tabs()") if x["tool"] == "rfds"][-1]["id"]
        r = await frame_of(pg, rt); await r.set_input_files("#file", PDF); await pg.wait_for_timeout(2500)
        await r.evaluate('(()=>{ window._ids=[addText(0,.35,.40,"WR-VG86ST-BRD"),addText(0,.35,.42,"WR-VG66ST-BRD"),addText(0,.35,.44,"FB-L98B-034")]; layoutAnnos(); })()')
        await pg.wait_for_timeout(800); await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        await r.evaluate('()=>{ selectAnno(null); _ids.forEach(i=>S.selMulti.add(i)); paintMulti(); }'); await pg.wait_for_timeout(500)
        fe = await (await r.frame_element()).bounding_box()
        GEO116 = '''_ids.map(i=>{ const d=[...document.querySelectorAll('.anno[data-id="'+i+'"]')].find(n=>!n.classList.contains("miu-selmirror")); const q=d.getBoundingClientRect(); const a=S.annos.find(z=>z.id===i); return [Math.round(q.left),Math.round(q.right),Math.round(q.top),+(+a.size).toFixed(2)]; })'''
        async def handle(pos, dx, dy):
            h = await r.evaluate('(p)=>{ const e=document.querySelector(".miu-gframe .miu-grz."+p); if(!e)return null; const q=e.getBoundingClientRect(); return [q.x+q.width/2,q.y+q.height/2]; }', pos)
            if h:
                await pg.mouse.move(fe["x"]+h[0], fe["y"]+h[1]); await pg.mouse.down()
                await pg.mouse.move(fe["x"]+h[0]+dx, fe["y"]+h[1]+dy, steps=6); await pg.mouse.up(); await pg.wait_for_timeout(400)
            return h
        g0 = await r.evaluate(GEO116)
        await handle("e", 40, 0); g1 = await r.evaluate(GEO116)
        check("v1.116 RFDS: the frame's right handle widens every selected text, left edges held",
              all(b1[0] == a1[0] and b1[1] - b1[0] >= a1[1] - a1[0] + 35 for a1, b1 in zip(g0, g1)) and await r.evaluate("S.selMulti.size") == 3, (g0, g1))
        await handle("w", -30, 0); g2 = await r.evaluate(GEO116)
        check("v1.116 RFDS: the left handle widens them the other way, right edges held",
              all(abs(b2[1] - a2[1]) <= 1 and b2[0] <= a2[0] - 25 for a2, b2 in zip(g1, g2)), (g1, g2))
        await handle("s", 0, 20); g3 = await r.evaluate(GEO116)
        check("v1.116 RFDS: the bottom handle grows the text of every selected mark", all(c[3] > 9.5 for c in g3), g3)
        await r.evaluate("undo()"); await pg.wait_for_timeout(400); g3u = await r.evaluate(GEO116)
        check("v1.116 RFDS: one undo takes back one whole handle drag", [c[3] for c in g3u] == [c[3] for c in g2], (g2, g3u))
        await r.evaluate('()=>{ selectAnno(null); _ids.forEach(i=>S.selMulti.add(i)); paintMulti(); }'); await pg.wait_for_timeout(400)
        g3u = await r.evaluate(GEO116)
        await handle("se", 30, 20); g4 = await r.evaluate(GEO116)
        check("v1.116 RFDS: a corner sizes text and width together", all(b4[3] > a4[3] and b4[1] - b4[0] > a4[1] - a4[0] for a4, b4 in zip(g3u, g4)), (g3u, g4))
        c = await r.evaluate('(()=>{ const q=document.querySelector(".miu-gframe").getBoundingClientRect(); return [q.left+q.width*0.8,q.top+q.height*0.5,q.left,q.top]; })()')
        x, y = fe["x"]+c[0], fe["y"]+c[1]
        await pg.mouse.move(x, y); await pg.mouse.down(); await pg.mouse.move(x+40, y+25, steps=5); await pg.wait_for_timeout(80)
        mid = await r.evaluate(GEO116); fmid = await r.evaluate('(()=>{ const q=document.querySelector(".miu-gframe").getBoundingClientRect(); return [q.left,q.top]; })()')
        await pg.mouse.up(); await pg.wait_for_timeout(300)
        check("v1.116 RFDS: dragging inside the frame moves every selected text live, frame following",
              all(m2[0] >= a5[0] + 30 and m2[2] >= a5[2] + 18 for a5, m2 in zip(g4, mid)) and fmid[0] >= c[2] + 30 and await r.evaluate("S.selMulti.size") == 3, (g4, mid, c, fmid))
        t = await r.evaluate('(()=>{ const d=[...document.querySelectorAll(\'.anno[data-id="\'+_ids[1]+\'"]\')].find(n=>!n.classList.contains("miu-selmirror")); const q=d.getBoundingClientRect(); return [q.left+q.width/2,q.top+q.height/2]; })()')
        await pg.mouse.dblclick(fe["x"]+t[0], fe["y"]+t[1]); await pg.wait_for_timeout(400)
        st = await r.evaluate("[document.activeElement.isContentEditable, String(S.sel)===String(_ids[1])]")
        check("v1.116 RFDS: a double-click inside the frame opens that text for editing", st == [True, True], st)
        check("no page errors (v1.116)", not errs, errs)
        await b.close()

        # ---- v1.117 — Port Level Details is redlined even when Analyze did not read its pages ----
        from reportlab.pdfgen import canvas as _cv2
        PLV = os.path.join(TMP, "plv RFDS.pdf"); c = _cv2.Canvas(PLV, pagesize=(792, 612))
        c.setFont("Helvetica-Bold", 14); c.drawString(40, 570, "Antenna Position Details (Final)"); c.setFont("Times-Roman", 10)
        rows = [("Sec-Pos", "A-1", "B-1", "C-1"), ("Vendor", "CCI", "CCI", "CCI"), ("Model", "TPA65R-BU8DA-K", "TPA65R-BU8DA-K", "TPA65R-BU8DA-K"),
                ("Rad Center (Design)", "283", "283", "283"), ("Azimuth (Design)", "14", "134", "254")]
        for i, rr in enumerate(rows):
            y = 520 - i * 26; c.drawString(40, y, rr[0])
            for j, v in enumerate(rr[1:]):
                w = c.stringWidth(v, "Times-Roman", 10); c.drawString(300 + j * 150 - w / 2, y, v)
            c.line(30, y - 8, 760, y - 8)
        for j in range(4): c.line(220 + j * 150, 540, 220 + j * 150, 400)
        c.showPage(); c.setFont("Helvetica-Bold", 14); c.drawString(40, 570, "Port Level Details (Final)"); c.setFont("Times-Roman", 10)
        cols = [("Sec-Pos", 60), ("Port", 160), ("Technology", 260), ("Vendor", 380), ("Model", 540)]
        for n, x in cols: c.drawString(x, 520, n)
        c.line(30, 512, 760, 512)
        k = 0
        for sp in ["A-1", "B-1", "C-1"]:
            for port, tech in [("1", "LTE 700"), ("2", "LTE 1900")]:
                y = 495 - k * 22; k += 1
                for (n, x), v in zip(cols, (sp, port, tech, "CCI", "TPA65R-BU8DA-K")): c.drawString(x, y, v)
                c.line(30, y - 8, 760, y - 8)
        c.showPage(); c.save()
        b, pg, errs = await fresh(p)
        await pg.evaluate('MIU_WS.open("rfds")'); await pg.wait_for_timeout(4500)
        rt = [x for x in await pg.evaluate("MIU_WS.tabs()") if x["tool"] == "rfds"][-1]["id"]
        r = await frame_of(pg, rt); await r.set_input_files("#file", PLV); await pg.wait_for_timeout(2500)
        PLVN = '[1].map(i=>S.annos.filter(a=>a.page===i&&a.kind!=="stamp").map(a=>a.text))[0]'
        await r.evaluate('async()=>{ S.analysis=null; await analyzeRFDS(new Set([0])); }'); await pg.wait_for_timeout(800)
        unread = await r.evaluate('(S.analysis.portLevel.rows||[]).length')
        await r.evaluate('()=>{ S.analysis.antennaPosition.forEach(x=>{ if(x.secPos==="A-1"){ x.model="TPA65R-BU8DA"; x._ownFix=x.model; } }); applyAnalysis("add",null); }'); await pg.wait_for_timeout(600)
        got = await r.evaluate(PLVN)
        check("v1.117 a narrowed Analyze still holds Port Level, and Apply redlines it", unread == 6 and got == ["TPA65R-BU8DA"] * 2, (unread, got))
        await r.evaluate('()=>{ S.annos=S.annos.filter(a=>a.page!==1); layoutAnnos(); S.analysis.antennaPosition.forEach(x=>{ if(x.secPos==="B-1"){ x.model="TPA65R-BU8DA"; x._ownFix=x.model; } }); applyAnalysis("replace","antennaPosition"); }'); await pg.wait_for_timeout(600)
        got2 = await r.evaluate(PLVN)
        check("v1.117 Replace redlines → This tab on Antenna Position re-checks Port Level", sorted(got2) == ["TPA65R-BU8DA"] * 4, got2)
        nd = await r.evaluate('(()=>{ const c=portLevelCheck(); return [c.mismatch.length, c.redlined.length]; })()')
        check("v1.117 the Port Level check then reads those rows as redlined", nd == [4, 4], nd)
        check("no page errors (v1.117)", not errs, errs)
        await b.close()

        # ---- v1.118 — redlines move between tabs (copy/paste and drag onto a tab); RFDS as-built summary in one line ----
        b, pg, errs = await fresh(p)
        m = await frame_of(pg, "t1"); await m.set_input_files("#file", PDF); await pg.wait_for_timeout(2500)
        await pg.evaluate('MIU_WS.open("rfds")'); await pg.wait_for_timeout(4500)
        rt = [x for x in await pg.evaluate("MIU_WS.tabs()") if x["tool"] == "rfds"][-1]["id"]
        r = await frame_of(pg, rt); await r.set_input_files("#file", PLV); await pg.wait_for_timeout(2500)
        await pg.evaluate('MIU_WS.activate("t1")'); await pg.wait_for_timeout(800)
        await m.evaluate("""()=>{ addText(0,.30,.12,"XFER ONE"); const t=S.annos[S.annos.length-1]; t.font="timesbold"; t.uline=true;
            addText(0,.30,.16,"XFER BOX"); S.annos[S.annos.length-1].shape="rect";
            const l={id:seq++,page:0,x1:.3,y1:.22,x2:.5,y2:.22}; S.lines.push(l);
            window._xa=S.annos.slice(-2).map(a=>a.id); window._xl=l.id; layoutAnnos(); drawAllLines(); }""")
        await pg.wait_for_timeout(800); await pg.keyboard.press("Escape")
        await m.evaluate('()=>{ selectAnno(null); clearMulti(); _xa.forEach(i=>S.selMulti.add(i)); S.selMultiL.add(_xl); paintMulti(); copySelectedAnnos(false); }')
        await pg.evaluate(f'MIU_WS.activate("{rt}")'); await pg.wait_for_timeout(900)
        fr = await (await r.frame_element()).bounding_box()
        pt = await r.evaluate('(()=>{ const q=document.querySelector(".page").getBoundingClientRect(); return [q.left+q.width*.5, Math.min(q.top+q.height*.5, innerHeight-150)]; })()')
        await pg.mouse.move(fr["x"]+pt[0], fr["y"]+pt[1])
        n0 = await r.evaluate("S.annos.length"), await r.evaluate("S.lines.length")
        await pg.keyboard.press("Control+v"); await pg.wait_for_timeout(600)
        got = await r.evaluate("[S.annos.length, S.lines.length, (a=>[a.text,a.ffam,!!a.bold,!!a.uline])(S.annos[S.annos.length-1])]")
        check("v1.118 Mark It Up → RFDS: Ctrl+V in the other tab brings the text (font, bold, underline) and the line; the box stays behind",
              got == [n0[0]+1, n0[1]+1, ["XFER ONE", "times", True, True]], (n0, got))
        await r.evaluate('()=>{ const a=S.annos[S.annos.length-1]; selectAnno(a.id); copySelectedAnnos(false); }')
        await pg.evaluate('MIU_WS.activate("t1")'); await pg.wait_for_timeout(900)
        fm = await (await m.frame_element()).bounding_box()
        pt = await m.evaluate('(()=>{ const q=document.querySelector(".page").getBoundingClientRect(); return [q.left+q.width*.6, Math.max(q.top+40, 200)]; })()')
        await pg.mouse.move(fm["x"]+pt[0], fm["y"]+pt[1]); k0 = await m.evaluate("S.annos.length")
        await pg.keyboard.press("Control+v"); await pg.wait_for_timeout(600)
        got = await m.evaluate("[S.annos.length, (a=>[a.text,a.font,a.col,!!a.uline])(S.annos[S.annos.length-1])]")
        check("v1.118 RFDS → Mark It Up: Ctrl+V brings the redline in its own face and red", got == [k0+1, ["XFER ONE", "timesbold", "#fa3237", True]], got)
        await m.evaluate('()=>{ selectAnno(_xa[0]); copySelectedAnnos(true); }')
        await pg.evaluate(f'MIU_WS.activate("{rt}")'); await pg.wait_for_timeout(900)
        await pg.mouse.move(fr["x"]+pt[0], fr["y"]+300); await pg.keyboard.press("Control+v"); await pg.wait_for_timeout(600)
        gone = await m.evaluate("!S.annos.some(a=>a.id===_xa[0])")
        check("v1.118 a Mark It Up cut pasted in another tab moves the mark", gone and await r.evaluate('S.annos[S.annos.length-1].text') == "XFER ONE", gone)
        async def drag_to_tab(f, grab, tab):
            fe = await (await f.frame_element()).bounding_box()
            a = await f.evaluate(grab)
            t = await f.evaluate('(id)=>{ const q=document.querySelector("#modeTabs .mtab[data-tab=\\""+id+"\\"]").getBoundingClientRect(); return [q.x+q.width/2,q.y+q.height/2]; }', tab)
            await pg.mouse.move(fe["x"]+a[0], fe["y"]+a[1]); await pg.mouse.down()
            await pg.mouse.move(fe["x"]+a[0]+20, fe["y"]+a[1]+20, steps=4); await pg.mouse.move(fe["x"]+t[0], fe["y"]+t[1], steps=12); await pg.wait_for_timeout(150)
            tip = await f.evaluate('(document.getElementById("miuXferTip")||{}).textContent||""')
            await pg.mouse.up(); await pg.wait_for_timeout(900)
            return tip
        await pg.evaluate('MIU_WS.activate("t1")'); await pg.wait_for_timeout(800)
        await m.evaluate('()=>{ addText(0,.30,.12,"DRAG ONE"); addText(0,.30,.16,"DRAG TWO"); window._dg=S.annos.slice(-2).map(a=>a.id); layoutAnnos(); }')
        await pg.wait_for_timeout(800); await pg.keyboard.press("Escape")
        await m.evaluate('()=>{ selectAnno(null); _dg.forEach(i=>S.selMulti.add(i)); paintMulti(); }'); await pg.wait_for_timeout(300)
        pre = await m.evaluate('JSON.stringify([S.annos.filter(a=>_dg.includes(a.id)).map(a=>[a.nx,a.ny]), S.history.length])')
        r0 = await r.evaluate("S.annos.length")
        tip = await drag_to_tab(m, '(()=>{ const q=document.querySelector(\'.anno[data-id="\'+_dg[0]+\'"]\').getBoundingClientRect(); return [q.x+q.width/2,q.y+q.height/2]; })()', rt)
        post = await m.evaluate('JSON.stringify([S.annos.filter(a=>_dg.includes(a.id)).map(a=>[a.nx,a.ny]), S.history.length])')
        rg = await r.evaluate('S.annos.slice(-2).map(a=>[a.text,a.page,+a.nx.toFixed(3),+a.ny.toFixed(3),(a.nw||0)>0])')
        check("v1.118 dragging a selection onto another tab copies it to the same page and place there; the source is untouched",
              tip.startswith("Copy 2 redlines to") and pre == post and await pg.evaluate("MIU_WS.active()") == rt and await r.evaluate("S.annos.length") == r0+2
              and rg[0] == ["DRAG ONE", 0, 0.3, 0.12, True] and rg[1][0] == "DRAG TWO", (tip, pre, post, rg))
        await r.evaluate('()=>{ clearMulti(); addText(0,.5,.55,"BACK ONE"); addText(0,.5,.60,"BACK TWO"); window._bk=S.annos.slice(-2).map(a=>a.id); layoutAnnos(); }')
        await pg.wait_for_timeout(900); await pg.keyboard.press("Escape")
        await r.evaluate('()=>{ selectAnno(null); _bk.forEach(i=>S.selMulti.add(i)); paintMulti(); }'); await pg.wait_for_timeout(300)
        k0 = await m.evaluate("S.annos.length")
        tip = await drag_to_tab(r, '(()=>{ const q=document.querySelector(".miu-gframe").getBoundingClientRect(); return [q.x+q.width*.5,q.y+q.height*.5]; })()', "t1")
        mg = await m.evaluate('S.annos.slice(-2).map(a=>[a.text,a.page,+a.nx.toFixed(3),+a.ny.toFixed(3)])')
        check("v1.118 and from RFDS onto a Mark It Up tab", await pg.evaluate("MIU_WS.active()") == "t1" and await m.evaluate("S.annos.length") == k0+2 and mg[0] == ["BACK ONE", 0, 0.5, 0.55]
              and await r.evaluate('JSON.stringify(_bk.map(i=>{ const a=S.annos.find(z=>z.id===i); return [a.nx,a.ny]; }))') == "[[0.5,0.55],[0.5,0.6]]", (tip, mg))
        # the as-built side of the RFDS summary is one plain line
        await r.set_input_files("#file", ANT); await pg.wait_for_timeout(2500)
        await r.evaluate("""async()=>{ S.analysis=null; await analyzeRFDS(); const R=S.analysis.antennaPosition;
            R[1].radCenterDesign="290"; R[1].radCenterAsBuilt="290"; R[2].azimuthAsBuilt="250"; addText(0,.9,.9,"x"); }""")
        rep = await r.evaluate("buildRedlineReport()")
        ab = [x for x in rep if "as-built" in x]
        check("v1.118 RFDS summary: the as-built side is one line, the design correction keeps its values",
              ab == ["Actual as-built values in every position on Antenna Position"] and any(x.startswith("Actual rad center in") and "290" in x for x in rep), rep)
        check("no page errors (v1.118)", not errs, errs)
        await b.close()

        # ---- v1.119 — Export all: review every redlined page of every open document, then save them all ----
        b, pg, errs = await fresh(p)
        got_dl = []; got_dl_obj = []; pg.on("download", lambda d: (got_dl.append(d.suggested_filename), got_dl_obj.append(d)))
        m = await frame_of(pg, "t1"); await m.set_input_files("#file", PDF); await pg.wait_for_timeout(2500)
        one = await m.evaluate('!!document.querySelector("#modeTabs .mxa")')
        await pg.evaluate('MIU_WS.open("rfds")'); await pg.wait_for_timeout(4500)
        rt = [x for x in await pg.evaluate("MIU_WS.tabs()") if x["tool"] == "rfds"][-1]["id"]
        r = await frame_of(pg, rt); await r.set_input_files("#file", PLV); await pg.wait_for_timeout(2500)
        await m.evaluate("""()=>{ addText(0,.3,.3,"A"); addText(2,.3,.3,"B"); addText(1,.8,.05,"STAMP");
            const s=S.annos[S.annos.length-1]; s.copRole="status"; s.group=999; layoutAnnos(); }""")
        await r.evaluate('()=>{ addText(1,.4,.4,"R1"); layoutAnnos(); }')
        await pg.wait_for_timeout(1500)
        two = await r.evaluate('!!document.querySelector("#modeTabs .mxa")')
        check("v1.119 the strip offers Export all once two documents are open", (one, two) == (False, True), (one, two))
        await r.evaluate('()=>document.querySelector("#modeTabs .mxa").click()'); await pg.wait_for_timeout(1200)
        async def xs():
            a = await pg.evaluate("MIU_WS.active()"); f = await frame_of(pg, a)
            return a, await f.evaluate("""(()=>{ const p=document.getElementById("miuXa"); if(!p)return null;
                return [[...p.querySelectorAll(".xa-tab")].map(b=>b.firstChild.textContent+":"+b.querySelector(".n").textContent),
                        [...document.querySelectorAll(".page.miu-xa-cur")].map(x=>+x.dataset.idx),
                        (p.querySelector(".xa-check")||{}).textContent||"", !!p.querySelector(".xa-prev,.xa-next"),
                        p.querySelector(".xa-msg").textContent]; })()""")
        async def click_in_panel(sel):
            a = await pg.evaluate("MIU_WS.active()"); f = await frame_of(pg, a)
            await f.evaluate('(s)=>document.querySelector("#miuXa "+s).click()', sel); await pg.wait_for_timeout(900)
            return await xs()
        s0 = await xs()
        check("v1.119 the review opens on the RFDS first, with a tab per open document (named by kind, else by file) and its count of redlined pages (the stamp-only page is not one)",
              s0[0] == rt and s0[1][0][0] == "RFDS:0/1" and s0[1][0][1].endswith(":0/2") and len(s0[1][0]) == 2 and s0[1][1] == [1], s0)
        check("v1.120 no arrows: a page is checked with \"✓ Page looks good\"", s0[1][2].strip() == "✓ Page looks good" and s0[1][3] is False, s0)
        c1 = await click_in_panel(".xa-check")
        c2 = await click_in_panel(".xa-check")
        check("v1.120 checking a page moves on to the next unchecked one, into the next document, and the tab takes its ✓",
              c1[0] == "t1" and c1[1][1] == [0] and c1[1][0][0] == "RFDS:✓ 1/1" and c2[1][1] == [2], (c1, c2))
        c3 = await click_in_panel(".xa-check")
        check("v1.120 when every page is checked the review says so", "Every redlined page is checked" in c3[1][4] and c3[1][0][1].endswith(":✓ 2/2"), c3)
        c4 = await click_in_panel('.xa-pg[data-k="1"]')
        c5 = await click_in_panel(".xa-un")
        check("v1.120 a page chip goes back to a page, and Undo takes its check off", c4[1][1] == [0] and "Checked" in c4[1][2] and c5[1][0][1].endswith(":1/2"), (c4, c5))
        await pg.keyboard.press("Enter"); await pg.wait_for_timeout(900)
        s1 = await xs()
        check("v1.120 Enter checks the page", s1[1][0][1].endswith(":✓ 2/2"), s1)
        a = await pg.evaluate("MIU_WS.active()"); f = await frame_of(pg, a)
        await f.evaluate('()=>document.querySelector("#miuXa .xa-save").click()')
        for _ in range(40):
            await pg.wait_for_timeout(500)
            if len(got_dl) >= 1 and (await xs())[1] is None: break
        zn = []
        if got_dl_obj:
            zp = os.path.join(TMP, "exportall.zip"); await got_dl_obj[0].save_as(zp)
            import zipfile; zf = zipfile.ZipFile(zp); zn = [i.filename for i in zf.infolist()] if zf.testzip() is None else ["BAD ZIP"]
        check("v1.119/v1.120 Save all puts every open document in one zip and closes the review",
              len(got_dl) == 1 and got_dl[0].endswith(".zip") and len(zn) == 2 and any("RFDS" in x for x in zn) and any("ten" in x for x in zn) and (await xs())[1] is None, (got_dl, zn))
        check("no page errors (v1.119)", not errs, errs)
        await b.close()

        # ---- v1.120 — RFDS grids (typed types, Sec-Pos from antennas, copies, sectors); the strip as a band; the log in the rail ----
        NAMED = os.path.join(TMP, "KSL05195 - ISABELLA MO - 14563592 - AE202 Redlined Final Construction Drawings.pdf")
        shutil.copyfile(PDF, NAMED)
        b, pg, errs = await fresh(p)
        m = await frame_of(pg, "t1"); await m.set_input_files("#file", NAMED); await pg.wait_for_timeout(2500)
        await pg.evaluate('MIU_WS.open("rfds")'); await pg.wait_for_timeout(4500)
        rt = [x for x in await pg.evaluate("MIU_WS.tabs()") if x["tool"] == "rfds"][-1]["id"]
        r = await frame_of(pg, rt); await r.set_input_files("#file", PLV); await pg.wait_for_timeout(2500)
        await r.evaluate("""async()=>{ S.analysis=null; await analyzeRFDS(); const A=S.analysis;
          const cols=["Sec-Pos","Equipment Type","Vendor","Model","Linked Cells","Technology","RRH Position","Cascaded From/Cpri Info","Common Name","Status"];
          const mk=(sp,ty,mo)=>{ const c={"Sec-Pos":sp,"Equipment Type":ty,"Vendor":"CCI","Model":mo,"Linked Cells":"KSL_7A_1","Technology":"LTE","RRH Position":"1","Cascaded From/Cpri Info":"-/-","Common Name":"RRH-1","Status":"EXISTING"};
             return {cells:Object.assign({},c),_orig:Object.assign({},c),page:1,struck:false}; };
          A.rfInventory={columns:cols,rows:[mk("A-1","ANTENNA","TPA65R-BU8DA-K"),mk("A-1","RRH","4490")]};
          const ds=(sec)=>({page:0,sector:sec,origSector:sec,type:"ANTENNA",origType:"ANTENNA",model:"TPA65R",origModel:"TPA65R",before:1,after:1,origBefore:1,origAfter:1,printed:{existing:1,removals:0,additions:0,final:1},struck:false});
          A.designSummary=[ds("A"),ds("B")];
          openAnalyze(); _azTab="rfInventory"; renderAnalyze(); }""")
        await pg.wait_for_timeout(600)
        g = await r.evaluate("""(()=>{ const t=document.querySelector("#analyzeModal table.az"); const ths=[...t.querySelectorAll("thead th")].map(x=>x.textContent); const tr=t.querySelector("tbody tr");
              const ss=tr.children[ths.indexOf("Sec-Pos")].querySelector("select"), ts=tr.children[ths.indexOf("Equipment Type")].querySelector("select");
              return [ss&&[...ss.options].map(o=>o.value), ts&&ts.options[ts.options.length-1].textContent]; })()""")
        check("v1.120 RF Inventory Sec-Pos is a list of the Antenna Position positions (or your own); Equipment Type takes a written value",
              g == [["A-1", "B-1", "C-1", "__miu_type__"], "✎ Type a value…"], g)
        await r.evaluate("""(()=>{ const t=document.querySelector("#analyzeModal table.az"); const ths=[...t.querySelectorAll("thead th")].map(x=>x.textContent);
              const ss=t.querySelectorAll("tbody tr")[1].children[ths.indexOf("Sec-Pos")].querySelector("select"); ss.value="B-1"; ss.dispatchEvent(new Event("change",{bubbles:true})); })()""")
        moved = await r.evaluate('S.analysis.rfInventory.rows[1].cells["Sec-Pos"]')
        await r.evaluate('()=>{ _azTab="rfInventory"; renderAnalyze(); }'); await pg.wait_for_timeout(300)
        await r.evaluate("""(()=>{ const t=document.querySelector("#analyzeModal table.az"); const ths=[...t.querySelectorAll("thead th")].map(x=>x.textContent);
              const ts=t.querySelector("tbody tr").children[ths.indexOf("Equipment Type")].querySelector("select"); ts.focus(); ts.value="__miu_type__"; ts.dispatchEvent(new Event("change",{bubbles:true})); })()""")
        await pg.wait_for_timeout(200); await pg.keyboard.press("Control+a"); await pg.keyboard.type("MICROWAVE DISH"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(300)
        typed = await r.evaluate('S.analysis.rfInventory.rows.some(x=>x.cells["Equipment Type"]==="MICROWAVE DISH")')
        check("v1.120 picking a position writes it to the row, and a typed equipment type is kept", moved == "B-1" and typed, (moved, typed))
        await r.evaluate("""()=>{ _azTab="rfInventory"; renderAnalyze(); document.querySelector('#analyzeModal table.az tbody tr button[title="Duplicate this row"]').click(); }"""); await pg.wait_for_timeout(300)
        dup = await r.evaluate('S.analysis.rfInventory.rows.find(x=>x.inserted).cells')
        check("v1.120 a duplicated RF row leaves Linked Cells, Technology, RRH Position, Cascaded and Common Name behind",
              [dup[k] for k in ["Linked Cells","Technology","RRH Position","Cascaded From/Cpri Info","Common Name"]] == [""]*5 and dup["Model"] == "TPA65R-BU8DA-K" and dup["Vendor"] == "CCI", dup)
        await r.evaluate('()=>{ _azTab="designSummary"; _dsSub="sec:A"; renderAnalyze(); }'); await pg.wait_for_timeout(300)
        await r.evaluate("""(()=>{ const s=document.querySelector("#analyzeModal table.az tbody tr select.az-sec"); s.value="C"; s.dispatchEvent(new Event("change",{bubbles:true})); })()""")
        await pg.wait_for_timeout(300)
        stay = await r.evaluate('[_dsSub, document.querySelectorAll("#analyzeModal table.az tbody tr").length, document.querySelector("#analyzeModal table.az tbody tr select.az-sec").value, S.analysis.designSummary[0].sector]')
        check("v1.120 a Design Summary row given another sector stays on its own sector tab, showing the new sector", stay == ["sec:A", 1, "C", "C"], stay)
        await r.evaluate("""(()=>{ const s=document.querySelector("#analyzeModal table.az tbody tr select.az-sec"); s.value="__multi__"; s.dispatchEvent(new Event("change",{bubbles:true})); })()""")
        await pg.wait_for_timeout(300)
        await r.evaluate("""()=>{ const b=document.querySelector(".miu-secpick"); b.querySelectorAll("input").forEach(i=>i.checked=(i.value==="A"||i.value==="B")); b.querySelector('[data-k="ok"]').click(); }""")
        await pg.wait_for_timeout(300)
        mul = await r.evaluate('[S.analysis.designSummary[0].sector, !!S.analysis.designSummary[0]._secTyped, (s=>s.options[s.selectedIndex].textContent)(document.querySelector("#analyzeModal table.az tbody tr select.az-sec")), document.querySelectorAll("#analyzeModal table.az tbody tr").length]')
        check("v1.120 'Multiple sectors…' asks which sectors and writes them as one value, still on the same tab", mul == ["A | B", True, "Multiple — A | B", 1], mul)
        mv = await r.evaluate("""(()=>{ const A=S.analysis, T=A.rfInventory, c=T.columns, row=T.rows.find(x=>!x.inserted&&x.cells["Sec-Pos"]==="B-1");
              const d=A.designSummary[1]; d.sector="C";
              const before=[_miuRfHome(row,c), Object.keys(bySector(A.designSummary)).filter(k=>bySector(A.designSummary)[k].includes(d))[0]];
              applyAnalysis("add",null);
              const after=[_miuRfHome(row,c), Object.keys(bySector(A.designSummary)).filter(k=>bySector(A.designSummary)[k].includes(d))[0]];
              return [before, after]; })()""")
        check("v1.121 a row given another sector stays on its tab while editing and moves to that sector's tab once applied (RF Inventory and Design Summary)",
              mv == [["A", "B"], ["B", "C"]], mv)
        await r.evaluate("closeAnalyze()"); await pg.wait_for_timeout(800)
        band = await r.evaluate("""(()=>{ const b=document.getElementById("modeTabs"), on=b.querySelector(".mtab.on"), off=b.querySelector(".mtab:not(.on):not(.mplus):not(.mxa)");
              const cs=getComputedStyle(b), oc=getComputedStyle(on);
              const rl=document.getElementById("rail").getBoundingClientRect(), lg=document.getElementById("logBtn").getBoundingClientRect(), br=b.getBoundingClientRect();
              const xi=b.querySelector(".mxa .xai"), mi=b.querySelector('.mtab[data-tool="miu"] i');
              return [b.classList.contains("band"), decodeURIComponent(cs.backgroundImage.split('"),')[0]).indexOf('fill-rule="evenodd"')>=0 && decodeURIComponent(cs.backgroundImage.split('"),')[0]).split("Z").length>2,
                      cs.backgroundImage.indexOf("linear-gradient")>=0 && oc.backgroundColor==="rgba(0, 0, 0, 0)" && oc.textShadow.indexOf("rgb")>=0, (off?oc.color===getComputedStyle(off).color:true), off?getComputedStyle(off).backgroundColor:null,
                      lg.left>=rl.left&&lg.right<=rl.right&&lg.bottom<=rl.bottom&&lg.top>=rl.top, Math.round(br.left), Math.round(innerWidth-br.right), getComputedStyle(document.getElementById("logBtn")).fontSize,
                      !!xi, xi?(getComputedStyle(xi).maskImage||getComputedStyle(xi).webkitMaskImage||"").indexOf("fill-opacity")>=0:false,
                      Math.round(innerHeight-br.bottom), Math.round(parseFloat(cs.paddingLeft)-rl.right), mi?[getComputedStyle(mi).backgroundColor!=="rgba(0, 0, 0, 0)"&&getComputedStyle(mi).backgroundColor!==cs.backgroundColor, mi.getBoundingClientRect().height]:null,
                      !!document.getElementById("miuRailFade")]; })()""")
        check("v1.121/v1.123 the band spans the whole foot; the selected tab is cut out of it (no fill), its name in the tabs' ink over a fade behind",
              band[0] and band[1] and band[2] and band[3] is True and band[4] in ("rgba(0, 0, 0, 0)", "transparent") and band[6] == 0 and band[7] == 0 and band[11] == 0, band)
        check("v1.121 the log is a single icon at the foot of the page list, the list fading out behind it",
              band[5] and band[8] == "0px" and band[14], band)
        check("v1.121 the Mark It Up mark on a tab is drawn in a visible colour, tall enough to read", band[13] is not None and band[13][0] and band[13][1] >= 17, band)
        check("v1.120 Export all wears the export tick, stacked, the ticks behind fainter", band[9] and band[10], band)
        nm = await pg.evaluate(f'[JSON.stringify(MIU_WS.naming()), MIU_WS.nameFor("t1"), MIU_WS.nameFor("{rt}")]')
        check("v1.120 a file already named SITE - LOCATION - SITE ID - … fills the session's names, and every file of the site takes that prefix",
              nm == ['{"site":"KSL05195","loc":"ISABELLA MO","id":"14563592"}', "KSL05195 - ISABELLA MO - 14563592 - AE202 Redlined Final Construction Drawings",
                     "KSL05195 - ISABELLA MO - 14563592 - PM201 Redlined RFDS"], nm)
        await r.evaluate('()=>{ addText(0,.5,.5,"Z"); layoutAnnos(); }'); await m.evaluate('()=>{ addText(0,.5,.5,"Z"); layoutAnnos(); }'); await pg.wait_for_timeout(1200)
        await r.evaluate('()=>document.querySelector("#modeTabs .mxa").click()'); await pg.wait_for_timeout(1200)
        a = await pg.evaluate("MIU_WS.active()"); f = await frame_of(pg, a)
        await pg.mouse.move(300, 300); await pg.wait_for_timeout(400)
        pn = await f.evaluate("""(()=>{ const p=document.getElementById("miuXa"), r=p.getBoundingClientRect();
              return [Math.round(innerWidth-r.right), r.width<=344, getComputedStyle(p).opacity, [...p.querySelectorAll("input[data-n]")].map(i=>i.value)]; })()""")
        check("v1.120 the review sits compact on the right, faded while the pointer is elsewhere, with the site's names filled in",
              pn == [16, True, "0.5", ["KSL05195", "ISABELLA MO", "14563592"]], pn)
        await f.evaluate("""()=>document.querySelector('#miuXa [data-mode="pdfs"]').click()"""); await pg.wait_for_timeout(300)
        a = await pg.evaluate("MIU_WS.active()"); f = await frame_of(pg, a)
        md = await f.evaluate('[document.querySelector("#miuXa .xa-save").textContent, document.querySelector(\'#miuXa [data-mode="pdfs"]\').classList.contains("on")]')
        await f.evaluate("""()=>document.querySelector('#miuXa [data-mode="zip"]').click()"""); await pg.wait_for_timeout(300)
        check("v1.121 Export all saves as one zip or as separate PDFs, your choice", md == ["Save all 2 PDFs", True], md)
        await f.evaluate('()=>document.querySelector("#miuXa .xa-x").click()'); await pg.wait_for_timeout(300)
        bn = await r.evaluate("""[[...document.querySelectorAll(".db-site input")].map(i=>i.id+(i.id==="s_site"?"":"="+i.value)), (document.getElementById("detectFname")||{}).textContent]""")
        check("v1.121 each tool's own banner carries the namer (site, location, site ID) and shows the name the file will take",
              bn == [["s_site", "miu_nm_loc=ISABELLA MO", "miu_nm_id=14563592"], "Export name: KSL05195 - ISABELLA MO - 14563592 - PM201 Redlined RFDS.pdf"], bn)
        await r.evaluate("""()=>{ const i=document.getElementById("miu_nm_id"); i.value="99999999"; i.dispatchEvent(new Event("input",{bubbles:true})); }"""); await pg.wait_for_timeout(1600)
        bn2 = await m.evaluate('[(document.getElementById("miu_nm_id")||{}).value, (document.getElementById("detectFname")||{}).textContent]')
        check("v1.121 a name typed in one tab's banner reaches every tab", bn2 == ["99999999", "Export name: KSL05195 - ISABELLA MO - 99999999 - AE202 Redlined Final Construction Drawings.pdf"], bn2)
        check("no page errors (v1.120)", not errs, errs)
        await b.close()

        # ---- v1.122 — centred tabs, icon-only Export all, red ×, lifted corner logo, log above its fade, folder switch;
        #      the review follows the theme and can be dragged; an RFDS gives site, location and FA code ----
        SITEPDF = os.path.join(TMP, "site details RFDS.pdf"); c = _cv2.Canvas(SITEPDF, pagesize=(792, 612))
        c.setFont("Helvetica-Bold", 14); c.drawString(40, 570, "RFDS Details"); c.setFont("Helvetica", 9)
        for x, lbl, val in [(40, "Site ID", "SIKS001316"), (160, "USID", "136147"), (280, "FA Code", "12569631"), (400, "ATOLL Site Name", "KSL05447"), (540, "Location Name", "CCT_OLPE")]:
            c.drawString(x, 360, lbl); c.drawString(x, 340, val)
        c.showPage(); c.save()
        b, pg, errs = await fresh(p)
        m = await frame_of(pg, "t1"); await m.set_input_files("#file", PDF); await pg.wait_for_timeout(2500)
        await pg.evaluate('MIU_WS.open("rfds")'); await pg.wait_for_timeout(4500)
        rt = [x for x in await pg.evaluate("MIU_WS.tabs()") if x["tool"] == "rfds"][-1]["id"]
        r = await frame_of(pg, rt); await r.set_input_files("#file", SITEPDF); await pg.wait_for_timeout(3000)
        await m.evaluate('()=>{ addText(0,.3,.3,"A"); layoutAnnos(); }'); await r.evaluate('()=>{ addText(0,.5,.8,"R"); layoutAnnos(); }'); await pg.wait_for_timeout(1500)
        si = await r.evaluate("JSON.stringify(_miuReview.siteInfo())")
        nmg = await pg.evaluate("JSON.stringify(MIU_WS.naming())")
        check("v1.122 an RFDS gives its site name, location name and FA code, and they fill the session's names",
              si == '{"site":"KSL05447","loc":"CCT_OLPE","fa":"12569631"}' and nmg == '{"site":"KSL05447","loc":"CCT_OLPE","id":"12569631"}', (si, nmg))
        lbl = await r.evaluate('[...document.querySelectorAll(".db-site .miu-nm label")].map(l=>l.textContent)')
        check("v1.122 the third name is the FA code", lbl == ["LOCATION", "FA CODE"], lbl)
        st = await r.evaluate("""(()=>{ const b=document.getElementById("modeTabs"), kids=[...b.children], br=b.getBoundingClientRect();
              const f=kids[0].getBoundingClientRect(), l=kids[kids.length-1].getBoundingClientRect(), xa=b.querySelector(".mxa");
              const mk=document.getElementById("markR"), lg=document.getElementById("logBtn"), fd=document.getElementById("miuRailFade");
              const dt=[...b.querySelectorAll(".mtab[data-tab]")].map(x=>x.getBoundingClientRect());
              return [Math.round((dt[0].left+dt[dt.length-1].right)/2-(br.left+br.right)/2), kids[kids.length-1]===xa, xa.textContent.trim(), !!xa.querySelector(".xai"), xa.previousElementSibling.classList.contains("mplus"),
                      mk?Math.round(innerHeight-mk.getBoundingClientRect().bottom):null, +getComputedStyle(lg).zIndex > (fd?+getComputedStyle(fd).zIndex:0)]; })()""")
        check("v1.122 the tabs sit in the middle of the band; Export all is its own icon button after +",
              abs(st[0]) <= 2 and st[1] and st[2] == "" and st[3] and st[4], st)
        check("v1.122 the back-to-top mark clears the band, and the log icon sits above the page list's fade", st[5] is not None and st[5] >= 48 and st[6], st)
        fe = await (await r.frame_element()).bounding_box()
        xp = await r.evaluate('(()=>{ const q=document.querySelector("#modeTabs .mtab.on .mx").getBoundingClientRect(); return [q.x+q.width/2,q.y+q.height/2,q.width,q.height]; })()')
        await pg.mouse.move(fe["x"]+xp[0], fe["y"]+xp[1]); await pg.wait_for_timeout(300)
        xh = await r.evaluate('[getComputedStyle(document.querySelector("#modeTabs .mtab.on .mx")).backgroundColor, getComputedStyle(document.querySelector("#modeTabs .mtab.on .mx"),"::before").maskImage.indexOf("svg")>=0]')
        check("v1.122 a tab's × is a drawn, centred cross that turns red under the pointer", xh == ["rgb(229, 72, 77)", True] and xp[2] == xp[3], (xh, xp))
        await pg.mouse.move(600, 300)
        await pg.evaluate('MIU_WS.activate("t1")'); await pg.wait_for_timeout(90)
        an = [await pg.evaluate('getComputedStyle(document.querySelector(\'#wsHost iframe[data-tab="t1"]\')).animationName'),
              await m.evaluate('getComputedStyle(document.getElementById("pages")).animationName'),
              await m.evaluate('document.getElementById("modeTabs").classList.contains("sliding")')]
        check("v1.123 switching tabs: only the pages open like a folder (the interface stays still), and the band's cut-out slides to the tab",
              an == ["none", "wsFolderOpen", True], an)
        await pg.wait_for_timeout(800)
        await m.evaluate('()=>document.querySelector("#modeTabs .mxa").click()'); await pg.wait_for_timeout(1200)
        a = await pg.evaluate("MIU_WS.active()"); f = await frame_of(pg, a)
        bg0 = await f.evaluate('getComputedStyle(document.getElementById("miuXa")).backgroundColor')
        light = await f.evaluate('document.documentElement.classList.contains("light")')
        await f.evaluate('()=>applyTheme(%s)' % ('"dark"' if light else '"light"')); await pg.wait_for_timeout(700)
        bg1 = await f.evaluate('getComputedStyle(document.getElementById("miuXa")).backgroundColor')
        await f.evaluate('()=>applyTheme(%s)' % ('"light"' if light else '"dark"')); await pg.wait_for_timeout(500)
        check("v1.122 the Export all review changes with the theme and day / night", bg0 != bg1, (bg0, bg1))
        fa = await (await f.frame_element()).bounding_box()
        hd = await f.evaluate('(()=>{ const q=document.querySelector("#miuXa .xa-hd b").getBoundingClientRect(); return [q.x+q.width/2,q.y+q.height/2]; })()')
        r0 = await f.evaluate('(()=>{ const q=document.getElementById("miuXa").getBoundingClientRect(); return [Math.round(q.left),Math.round(q.top)]; })()')
        await pg.mouse.move(fa["x"]+hd[0], fa["y"]+hd[1]); await pg.mouse.down(); await pg.mouse.move(fa["x"]+hd[0]-300, fa["y"]+hd[1]-200, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(300)
        r1 = await f.evaluate('(()=>{ const q=document.getElementById("miuXa").getBoundingClientRect(); return [Math.round(q.left),Math.round(q.top), getComputedStyle(document.getElementById("miuXa")).resize]; })()')
        check("v1.122 the Export all review can be dragged by its header, and resized", abs((r0[0]-r1[0])-300) <= 3 and abs((r0[1]-r1[1])-200) <= 3 and r1[2] == "both", (r0, r1))
        a = await pg.evaluate("MIU_WS.active()"); f = await frame_of(pg, a)
        await f.evaluate('()=>document.querySelector("#miuXa .xa-pg[data-k]").click()'); await pg.wait_for_timeout(800)
        a = await pg.evaluate("MIU_WS.active()"); f = await frame_of(pg, a)
        await f.evaluate('()=>document.querySelector("#miuXa .xa-check").click()'); await pg.wait_for_timeout(800)
        a = await pg.evaluate("MIU_WS.active()"); f = await frame_of(pg, a)
        await f.evaluate('()=>document.querySelector("#miuXa .xa-x").click()'); await pg.wait_for_timeout(300)
        await pg.evaluate('MIU_WS.activate("t1")'); await pg.wait_for_timeout(900)
        await m.evaluate('()=>document.querySelector("#modeTabs .mxa").click()'); await pg.wait_for_timeout(1200)
        a = await pg.evaluate("MIU_WS.active()"); f = await frame_of(pg, a)
        kept = await f.evaluate('[...document.querySelectorAll("#miuXa .xa-pg")].map(b=>b.className.replace("xa-pg","").replace("cur","").trim())')
        await f.evaluate('()=>document.querySelector("#miuXa .xa-x").click()'); await pg.wait_for_timeout(300)
        await m.evaluate('()=>{ addText(0,.6,.6,"EDIT"); layoutAnnos(); }'); await pg.wait_for_timeout(600)
        await m.evaluate('()=>document.querySelector("#modeTabs .mxa").click()'); await pg.wait_for_timeout(1200)
        a = await pg.evaluate("MIU_WS.active()"); f = await frame_of(pg, a)
        ed = await f.evaluate('[...document.querySelectorAll("#miuXa .xa-pg")].map(b=>b.className.replace("xa-pg","").replace("cur","").trim())')
        check("v1.122 a checked page stays checked in the next review, and turns orange once it is edited", kept == ["ok"] and ed == ["edited"], (kept, ed))
        await f.evaluate('()=>document.querySelector("#miuXa .xa-x").click()')
        cr = []
        for mode in ["dark", "light"]:
            await m.evaluate('(x)=>applyTheme(x)', mode); await pg.wait_for_timeout(150)
            c1 = await m.evaluate('[document.getElementById("modeTabs").style.getPropertyValue("--band"), getComputedStyle(document.getElementById("rail")).backgroundColor.replace(/ /g,"")]')
            await pg.wait_for_timeout(350)   # the name's own colour eases in at the UI's rate
            cr.append(c1 + await m.evaluate('[getComputedStyle(document.querySelector("#modeTabs .mtab.on")).textShadow.slice(0,160), getComputedStyle(document.querySelector("#modeTabs .mtab.on")).color]'))
        check("v1.123/v1.126 the band follows a theme change at once (150 ms); the selected name wears the tabs' ink over a fade in the band's colour",
              all(c[0] == c[1] and c[2] and c[2] != "none" and c[3] != c[0].replace(",", ", ") for c in cr), cr)
        # ---- v1.124 ----
        await m.evaluate('()=>{const R=document.getElementById("rail"); R.dataset.d=R.style.display; R.style.display="none";}'); await pg.wait_for_timeout(120)
        lb = await m.evaluate('document.getElementById("logBtn").style.bottom')
        await m.evaluate('()=>{const R=document.getElementById("rail"); R.style.display=R.dataset.d||"";}'); await pg.wait_for_timeout(200)
        check("v1.124 the log stays put while the page list blinks (re-renders)", lb not in ("", None), lb)
        cen = await m.evaluate('''()=>{const b=document.getElementById("modeTabs"), d=[...b.querySelectorAll(".mtab[data-tab]")].map(x=>x.getBoundingClientRect());
            return Math.round((d[0].left+d[d.length-1].right)/2 - innerWidth/2)}''')
        check("v1.124 the document tabs are centred in the window (+ and Export all hang to the right)", abs(cen) <= 6, cen)
        check("no page errors (v1.122)", not errs, errs)
        await b.close()

        # ---- v1.124 the opening screen: the drop box clears the band and is centred ----
        b = await p.chromium.launch(); pg = await b.new_page(viewport={"width": 1918, "height": 863})
        await pg.add_init_script("window.__MIU_NOROUTE=1;window.__MIU_NOWARM=1;window.__MIU_NOSESSION=1")
        await pg.goto("file://" + PAGE); await pg.wait_for_timeout(4500)
        await pg.evaluate('MIU_WS.open("rfds")'); await pg.wait_for_timeout(4500)
        out = []
        for fr in pg.frames:
            if fr == pg.main_frame: continue
            if not await fr.evaluate("document.documentElement.classList.contains('nodoc')"): continue
            out.append(await fr.evaluate('''()=>{const d=document.getElementById("drop").getBoundingClientRect(),b=document.getElementById("modeTabs").getBoundingClientRect(),
                r=document.getElementById("rail").getBoundingClientRect(), t=document.querySelector(".toolbar").getBoundingClientRect();
                return [Math.round(r.left), Math.round(d.left-r.right), Math.round(innerWidth-d.right), Math.round(b.top-d.bottom), Math.round(t.left-r.right), Math.round(innerWidth-t.right)]}'''))
        check("v1.124/v1.125 the opening screen: one 10px indent on every side (page list, ribbon, drop box, band)",
              len(out) >= 2 and all(all(abs(v-10) <= 1 for v in o) for o in out), out)
        await b.close()

# ---- v1.124 two sites: each document is named from its own file name ----
        N1 = os.path.join(TMP, "KSL05195 - ISABELLA MO - 14563592 - AE202 Redlined Final Construction Drawings.pdf")
        N2 = os.path.join(TMP, "ABC01234 - OTHER TOWN - 99887766 - DE128 Stamped Mount Design.pdf")
        shutil.copyfile(PDF, N1); shutil.copyfile(PDF, N2)
        b, pg, errs = await fresh(p)
        m = await frame_of(pg, "t1"); await m.set_input_files("#file", N1); await pg.wait_for_timeout(2500)
        await pg.evaluate('MIU_WS.open("miu")'); await pg.wait_for_timeout(3500)
        t2 = (await pg.evaluate("MIU_WS.tabs()"))[-1]["id"]
        f2 = await frame_of(pg, t2); await f2.set_input_files("#file", N2); await pg.wait_for_timeout(3000)
        for _ in range(20):
            tb = await pg.evaluate("MIU_WS.tabs()")
            if "ABC01234" in (tb[-1]["title"] or ""): break
            await pg.wait_for_timeout(500)
        nm = [await pg.evaluate(f'MIU_WS.nameFor("{t["id"]}")') for t in tb]
        check("v1.124 with two sites open, each document's title and export name come from its own file name",
              nm[0] == "KSL05195 - ISABELLA MO - 14563592 - AE202 Redlined Final Construction Drawings"
              and (nm[1] or "").startswith("ABC01234 - OTHER TOWN - 99887766 - ") and "ABC01234" in tb[1]["title"], [nm, [t["title"] for t in tb]])
        await pg.evaluate('MIU_WS.activate("t1")'); await pg.wait_for_timeout(800)
        await pg.mouse.move(700, 400); low = []
        for dy in [800]*3 + [-120]*25:
            await pg.mouse.wheel(0, dy); await pg.wait_for_timeout(60)
            low.append(await m.evaluate('(()=>{const r=document.getElementById("logBtn").getBoundingClientRect(),b=document.getElementById("modeTabs").getBoundingClientRect();return Math.round(b.top-r.bottom)})()'))
        check("v1.125 the log stays above the band while scrolling back up (it used to slide off with the page list)", min(low) >= 8, low)
        await pg.evaluate(f'MIU_WS.activate("{t2}")'); await pg.wait_for_timeout(1200)
        ask = await f2.evaluate("!!document.getElementById('miuSiteAsk')")
        await f2.evaluate("()=>{const b=document.getElementById('miuSiteAsk'); if(b){ b.querySelector('input[data-k=loc]').value='Edited Town'; b.querySelector('.own').click(); }}")
        ed = await pg.evaluate(f'MIU_WS.nameFor("{t2}")')
        check("v1.124 a document of another site asks whether it is the same site, and its details can be corrected there",
              ask and (ed or "").startswith("ABC01234 - EDITED TOWN - 99887766 - "), [ask, ed])
        fx = await m.evaluate('''()=>[getComputedStyle(document.body).fontFamily.split(",")[0].replace(/"/g,""), document.fonts.check("12px Inter"), document.fonts.check("600 12px Poppins"), !!document.getElementById("miuHBar")]''')
        check("v1.128 the interface is set in Inter (embedded, with Poppins for headings) and the sideways slider sits above the tabs", fx == ["Inter", True, True, True], fx)
        check("no page errors (v1.124)", not errs, errs)
        await b.close()

# ---- falls back to a single Mark It Up if frames cannot be reached ----
        b, pg, errs = await fresh(p, init="if(window===window.top){Object.defineProperty(HTMLIFrameElement.prototype,'contentDocument',{get(){return null}});}")
        await pg.wait_for_timeout(5000)
        st = await pg.evaluate('[typeof loadPdf, !!document.getElementById("wsHost"), !!document.getElementById("modeBtn")]')
        check("without reachable frames it runs as one Mark It Up, switch hidden", st == ["function", False, False], st)
        await b.close()

asyncio.run(main())
print(f"\n{fails} failure(s)")
sys.exit(fails)
