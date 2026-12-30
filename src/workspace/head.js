/* =====================================================================================================
   v81 — THE WORKSPACE: TABS, ANY NUMBER OF EACH TOOL. Ced: "can you make it possible to add more than 2
   tabs open? currently the tool only allows two (1 miu 1 rfds). make it possible to open multiple each
   tool".

   HOW IT IS BUILT
   Each tool holds one document — that is how both apps are written (one `S`, one page column) and it is
   not something to unpick. So every TAB is its own copy of a tool, in its own frame, and this page —
   the one the browser opened — becomes the WORKSPACE that holds them. It runs this script and nothing
   else: no stylesheet, no app.
     • A Mark It Up tab is this very document again (captured by the boot loader before anything ran,
       with the workspace and the RFDS blob taken out, and `__MIU_CHILD` set so it boots as the app).
     • An RFDS tab is the RFDS build carried in pk-rfds, exactly as v78.
   Both are same-origin frames, so this script reaches into them and does everything from outside — the
   MiU|RFDS switch, the logo switch, Shift+M, the tab strip, matching the look, lining the ribbons up.
   Neither app needs to know it is in a tab, so the RFDS build still drops in unchanged (embed_rfds.py).

   If the frames cannot be reached (a host that sandboxes without same-origin) the workspace stands
   down before showing anything and the page boots as a plain, single Mark It Up — never a blank page.
   ===================================================================================================== */
(function(){
"use strict";
const MODE_KEY="miu.appMode";
const ICO={
  miu:"data:image/png;base64,@@MIU_ICO@@",
  rfds:"data:image/png;base64,@@RFDS_ICO@@",
  swap:"data:image/png;base64,@@SWAP_ICO@@"
};
const PRE={miu:"ma",rfds:"rfds"}, THEME_K={miu:"ma_theme",rfds:"rfds_theme"};
const NAME={miu:"Mark It Up",rfds:"RFDS"};
const log=(...a)=>{ try{ console.info("[workspace]",...a); }catch(e){} };

/* ---- what goes into every tab --------------------------------------------------------------------- */
const CHILD_CSS=`
@@FONTS_CSS@@
/* v1.128 — Ced: "make the fonts of the UI inter and poppins". Inter for the interface, Poppins for headings
   and the ribbon's group labels; the marks on the PDF keep their own fonts. */
:root:root{--sans:"Inter","Helvetica Neue",Helvetica,Arial,sans-serif!important}
/* v1.131 — "not all fonts in ui are changed": the RFDS tool's controls did not inherit a font (buttons and labels
   fell to the browser's default) and some of its panels named Helvetica outright. Every control and label of the
   interface takes Inter; the marks on the PDF (.anno, .tspan) and the icon glyphs are left alone. */
html body :is(button,input,select,textarea,label,.btn,.chip,.cnt,.az-title,.az-tab,.az-box,.statusbar,#detectBanner,#status,#miniBar,#palMenu,.toast,#toast,.railhdr,.mb-name,#logPanel):not(.anno *):not(.anno),
html body :is(.az-box,#detectBanner,#logPanel,.statusbar,#palMenu,#helpModal,#maPanel,#stampPanel) :is(div,span,b,strong,small,p,td,th,li,label,h1,h2,h3,h4):not(.anno *):not(.tspan){font-family:"Inter","Helvetica Neue",Helvetica,Arial,sans-serif!important}
html body .grp::before,html body .tp-title,html body .railhdr,#miuXa .xa-hd b,#miuSiteAsk h4,html body h1,html body h2,html body h3,html body h4{font-family:"Poppins","Inter",sans-serif!important}
@@CSS_PART@@
/* ---- v1.114: lighter to draw, the same look. Ced: "most of the time, the tool lags. if it was because of
   the neumorphism, make it less but retain the design language". Measured idle (two documents open, nothing
   touched): 15% of the CPU and 578 style passes in 10 s. The heavy parts were a glow animation that never
   stopped, a per-frame loop (rfds-patches/layer-steps.js), a blur behind the ribbon — whose ground is 94%
   opaque, so the blur showed almost nothing — and raised shadows 8px soft on every control. The raise and
   the press stay; they are drawn closer and softer-edged for less. */
:root{--emb-d:2px!important;--emb-b:4px!important;--emb-id:1.5px!important;--emb-ib:3px!important}
.toolbar,#miniBar{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
/* ---- v1.109: a PDF dragged over a tab that holds a document — it will open in a new tab ---------- */
html.ws-dropping body::after{content:"Drop to open in a new tab";position:fixed;inset:10px;z-index:2147483000;pointer-events:none;
  display:flex;align-items:center;justify-content:center;border:2px dashed var(--accent,#3b82f6);border-radius:14px;
  background:color-mix(in srgb,var(--accent,#3b82f6) 10%,transparent);color:var(--accent,#3b82f6);font:600 15px/1.2 system-ui,sans-serif;
  animation:wsDropIn .14s ease-out}
@keyframes wsDropIn{from{opacity:0;transform:scale(.985)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){html.ws-dropping body::after{animation:none}}
/* ---- tabs: the strip sits right of the log pill, each tab wearing the pill's own look -------------- */
#modeTabs{position:fixed;z-index:62;box-sizing:border-box;pointer-events:none;display:flex;gap:8px;align-items:center;overflow-x:auto;overflow-y:hidden;
  scrollbar-width:none}
#modeTabs::-webkit-scrollbar{display:none}
#modeTabs>*{pointer-events:auto}
/* v87 — the bars that dock at the foot of the window rise clear of the tab strip instead of covering it:
   the selection bar (selbar), the page pager, toasts and the notices */
html.ws-tabs .selbar{bottom:calc(var(--ws-lift,0px) + 2px)!important}
html.ws-tabs #pagerBar{bottom:var(--ws-lift,12px)!important}
html.ws-tabs .toast{bottom:calc(var(--ws-lift,0px) + 8px)!important}
html.ws-tabs #miuNotice,html.ws-tabs #miuPrevNote,html.ws-tabs #miuEditNote{bottom:calc(var(--ws-lift,0px) + 12px)!important}
#modeTabs .mtab{display:inline-flex;align-items:center;gap:7px;cursor:pointer;white-space:nowrap;min-width:0;
  flex:0 1 auto;transition:color .15s,opacity .15s;position:relative}
#modeTabs .mtab i{flex:none;width:12px;height:12px;background:currentColor;-webkit-mask:center/contain no-repeat;mask:center/contain no-repeat}
#modeTabs .mtab[data-tool="miu"] i{-webkit-mask-image:url("${ICO.miu}");mask-image:url("${ICO.miu}")}
#modeTabs .mtab[data-tool="rfds"] i{-webkit-mask-image:url("${ICO.rfds}");mask-image:url("${ICO.rfds}")}
#modeTabs .mtab b{font:inherit;overflow:hidden;text-overflow:ellipsis;max-width:240px;min-width:0}
#modeTabs .mtab .mx{flex:none;width:16px;height:16px;margin-right:-5px;border-radius:999px;display:inline-grid;
  place-items:center;font:700 13px/1 system-ui,sans-serif;opacity:.55;text-transform:none}
#modeTabs .mtab .mx:hover{opacity:1;background:color-mix(in srgb,currentColor 16%,transparent)}
#modeTabs .mtab:not(.on){opacity:.72}
#modeTabs .mtab:not(.on):hover{opacity:1}
/* v86 — Ced: "change the tone of the colors of tabs to make miu and rfds distinguishable on files".
   Each tool has its own tone: Mark It Up's red (the Redline red, #fa3237) and the RFDS blue (the blue
   of the RFDS mark). A tab is washed with its tone over the log pill's own surface (set in stripInto,
   so it holds on every theme), its mark is drawn in it, and the tab you are in is ringed in it. */
/* v87 — Ced: "match the colors of tabs to the theme. make them different shades but still the same
   color scheme." Both tones now come from the theme's own accent: Mark It Up wears the accent itself,
   RFDS a shade of it drawn toward the theme's ink (lighter on night, deeper on day) — one family on every
   palette and in day and night, still two clearly different tabs. */
/* Ced, after: "the miu is a darker shade and rfds is lighter in tabs" — so, on every palette and in both
   modes, Mark It Up is the accent taken DOWN and RFDS the accent taken UP. */
#modeTabs .mtab[data-tool="miu"],#modeMenu button[data-tool="miu"]{--tone:color-mix(in srgb, var(--accent) 72%, #000)}
#modeTabs .mtab[data-tool="rfds"],#modeMenu button[data-tool="rfds"]{--tone:color-mix(in srgb, var(--accent) 58%, #fff)}
#modeTabs .mtab[data-tool] i{background:var(--tone)}
@keyframes wsTabIn{from{opacity:0;transform:translateY(8px) scale(.9)}to{opacity:1;transform:none}}
@keyframes wsTabOut{to{opacity:0;transform:translateY(6px) scale(.9);max-width:0;padding-left:0;padding-right:0;margin-right:-8px}}
#modeTabs .mtab.enter{animation:wsTabIn .24s cubic-bezier(.2,.9,.3,1.2) both}
#modeTabs .mtab.leave{animation:wsTabOut .17s ease-in both;pointer-events:none}
@media (prefers-reduced-motion:reduce){#modeTabs .mtab.enter,#modeTabs .mtab.leave{animation:none}}
/* v1.107 — the tab you go to lights up in step with the cross-fade */
#modeTabs .mtab{transition:background-color .22s cubic-bezier(.2,.8,.2,1),box-shadow .22s cubic-bezier(.2,.8,.2,1),color .22s,opacity .22s}
#modeTabs .mtab:not(.on){opacity:.86}
#modeTabs .mtab:not(.on):hover{opacity:1}
#modeTabs .mtab.on{outline:1.5px solid var(--tone,var(--accent));outline-offset:-1.5px;color:var(--ink)!important}
#modeMenu button[data-tool] i{background:var(--tone)}
#modeTabs .mtab.mplus{justify-content:center;flex:none}
#modeTabs .mtab.mplus b{font-size:15px;line-height:1;max-width:none}
/* ---- v1.120 — the strip is a band: opaque along the foot, the tab you are in cut out of it like a folder's tab ---- */
#modeTabs.band{gap:2px;align-items:flex-start;justify-content:flex-start;padding:0 12px;border-radius:0;overflow-y:visible;
  background-color:transparent;background-repeat:no-repeat;background-position:0 0;color:var(--band-ink,#e8e9ec);
  filter:drop-shadow(0 -1px 10px rgba(0,0,0,.32));scrollbar-width:thin;scrollbar-color:var(--accent,#3d7bfd) transparent}
/* v1.122 — the tabs sit in the middle of the band (auto margins centre them and still let a long row scroll) */
#modeTabs.band>:first-child{margin-left:auto!important}
#modeTabs.band>:last-child{margin-right:auto!important}
#modeTabs.band::-webkit-scrollbar{display:block;height:5px}
#modeTabs.band::-webkit-scrollbar-thumb{background:var(--accent,#3d7bfd);border-radius:999px}
#modeTabs.band .mtab{height:34px;padding:0 14px;border:0!important;border-radius:0 0 10px 10px;background:transparent;color:inherit;isolation:isolate;
  box-shadow:none!important;outline:none!important;opacity:.7;font:600 11px/1 "Inter",var(--sans,system-ui,sans-serif);letter-spacing:.005em;font-stretch:condensed;text-transform:uppercase;box-sizing:border-box;
  transition:opacity .18s ease,color .18s ease,background-color .18s ease}
/* v1.124 — Ced: "instead of the tab color when hovering to tabs not open, make it texts glowing" */
#modeTabs.band .mtab[data-tab]:not(.on):hover{opacity:1;background:transparent!important;color:var(--accent,#3d7bfd)!important;
  text-shadow:0 0 4px color-mix(in srgb,var(--accent,#3d7bfd) 35%,transparent),0 0 10px color-mix(in srgb,var(--accent,#3d7bfd) 18%,transparent)}
#modeTabs.band .mtab[data-tab]:not(.on):hover i,#modeTabs.band .mtab[data-tab]:not(.on):hover .mx{filter:drop-shadow(0 0 3px color-mix(in srgb,var(--accent,#3d7bfd) 45%,transparent))}
/* v1.122 — the selected tab has no fill (the band is cut away there). Its name sits on a soft shadow that
   rises from the band through the lower half only, reaching into the tab's flared corners — dark at night,
   light by day (Ced: "the fade should only be on the lower half, and make it as if it was a shadow of the tabs.
   also, make sure the fade is also switched when in light mode"). */
/* v1.123 — Ced: "the shadow should be at the back and not in front. it is making this two toned weird look" and
   "make the text of the selected tab glowing with the opposite color". Nothing is laid over the page in the
   selected tab any more; the band casts its shadow behind, into the cut-out, and the name glows. */
/* v1.124 — Ced: "the color of the text in tab should be the same color as the tab ... what i meant with opposite
   color is the glow ... still add the subtle faded color at the back" and "make sure the text in the tab is
   seen and contrasty enough". The name, mark and x take the band's colour; a glow and a soft blurred pill in
   the opposite colour sit BEHIND them, inside the tab, so the name reads over any drawing or table. */
/* v1.126 — Ced: "restore this kind of fade but make sure it is in the back, and make the text the same color as
   the texts of other tabs and the fade the same color as the tab". The name wears the other tabs' colour; a
   fade in the band's own colour rises from the tab's foot BEHIND it and dies out before every edge, so there is
   no line anywhere ("the glow in the tabs have weird ends, make them all fade out smoothly"). */
#modeTabs.band .mtab.on{opacity:1;background:transparent;color:var(--band-ink,#e8e9ec)!important;
  text-shadow:0 0 3px var(--band,#24262c),0 0 9px color-mix(in srgb,var(--band,#24262c) 70%,transparent)}
/* v1.127 — "the fade must start from the bottom and then goes none at the top ... make it subtle. it is vertical
   fade not oval" */
/* v1.128 — "make the background fade consistent on the background and not the shape of the blank space": the
   fade is painted once across the whole band (xaBandPaint), and the cut-out shows it like a window */
#modeTabs.band .mtab.on::before{content:none}
#modeTabs.band .mtab.on i,#modeTabs.band .mtab.on[data-tool] i{background:currentColor!important;
  filter:drop-shadow(0 0 3px color-mix(in srgb,var(--band,#24262c) 85%,transparent))}
#modeTabs.band .mtab.on .mx{opacity:1;color:var(--band-ink,#e8e9ec);filter:drop-shadow(0 0 3px color-mix(in srgb,var(--band,#24262c) 85%,transparent))}
/* the label clips for its ellipsis; give that clip room so a glow is never cut off square */
#modeTabs.band .mtab b{padding:9px 12px;margin:-9px -12px}
#modeTabs.band .mtab.on::after{content:none}
#modeTabs.band .mtab.on b{color:inherit}
@keyframes wsFadeIn{from{opacity:0}to{opacity:1}}
/* v1.123 — the pages of the tab you switch to open like a folder (the hinge is set at the foot of the view) */
/* v1.124 — lighter: a short rise and fade (2D only, so a long document is not re-drawn in 3D while you click) */
html.ws-folder #pages{animation:wsFolderOpen .3s cubic-bezier(.16,.84,.24,1) both}
@keyframes wsFolderOpen{0%{opacity:.25;transform:translateY(26px) scaleY(.985)}100%{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){html.ws-folder #pages{animation:none}}
#modeTabs.band .mtab i,#modeTabs.band .mtab[data-tool] i{background:color-mix(in srgb,var(--tone,currentColor) 45%,currentColor)!important;opacity:1}
#modeTabs.band .mtab[data-tool="miu"] i{width:12px;height:18px;opacity:1}
#modeTabs.band .mtab[data-tool="rfds"] i{width:14px;height:14px}
/* v1.122 — the close cross: a drawn ×, centred, red under the pointer */
#modeTabs.band .mtab .mx{position:relative;width:18px;height:18px;margin-right:-6px;border-radius:999px;display:inline-block;opacity:.6;
  transition:background-color .15s ease,opacity .15s ease}
#modeTabs.band .mtab .mx::before{content:"";position:absolute;inset:0;background:currentColor;
  -webkit-mask:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 18 18'><path d='M5.5 5.5l7 7M12.5 5.5l-7 7' stroke='black' stroke-width='1.8' stroke-linecap='round'/></svg>") center/100% 100% no-repeat;
  mask:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 18 18'><path d='M5.5 5.5l7 7M12.5 5.5l-7 7' stroke='black' stroke-width='1.8' stroke-linecap='round'/></svg>") center/100% 100% no-repeat}
#modeTabs.band .mtab .mx:hover{opacity:1;background:#e5484d!important}
#modeTabs.band .mtab .mx:hover::before{background:#fff}
html.ws-tabs body aside#rail{bottom:50px!important}
#miuRailFade{position:fixed;height:72px;pointer-events:none;z-index:57}
#modeTabs.band .mtab.mplus,#modeTabs.band .mtab.mxa{width:30px;height:30px;padding:0;margin:5px 0 0 6px;border-radius:9px;opacity:.85;justify-content:center;
  background:color-mix(in srgb,var(--band-ink,#fff) 9%,transparent);transition:opacity .15s ease,filter .15s ease,transform .15s ease}
#modeTabs.band .mtab.mplus:hover{opacity:1}
/* v1.122 — Export all: its own button after "+", the export tile's look, the stacked ticks alone */
#modeTabs.band .mtab.mxa{opacity:1;color:#fff;
  background:linear-gradient(140deg,var(--accent-alt,var(--accent,#3d7bfd)),var(--accent,#3d7bfd) 55%,var(--accent-deep,var(--accent,#3d7bfd)))!important;
  box-shadow:0 2px 8px rgba(0,0,0,.25),0 0 0 1px var(--accent,#3d7bfd) inset!important}
#modeTabs.band .mtab.mxa:hover{filter:brightness(1.08);transform:translateY(-1px)}
#modeTabs.band .mtab.mxa .xai{flex:none;width:22px;height:16px;background:#fff;
  -webkit-mask:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='-90 40 780 494'><path fill-opacity='.34' transform='translate(250 0) scale(.86)' d='M434 47 512 125 178 459 0 281 78 203 178 303Z'/><path fill-opacity='.62' transform='translate(125 24) scale(.93)' d='M434 47 512 125 178 459 0 281 78 203 178 303Z'/><path transform='translate(0 48)' d='M434 47 512 125 178 459 0 281 78 203 178 303Z'/></svg>") center/contain no-repeat;mask:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='-90 40 780 494'><path fill-opacity='.34' transform='translate(250 0) scale(.86)' d='M434 47 512 125 178 459 0 281 78 203 178 303Z'/><path fill-opacity='.62' transform='translate(125 24) scale(.93)' d='M434 47 512 125 178 459 0 281 78 203 178 303Z'/><path transform='translate(0 48)' d='M434 47 512 125 178 459 0 281 78 203 178 303Z'/></svg>") center/contain no-repeat}
#modeTabs.band .mtab.mxa b{color:#fff}
/* ---- v1.120 — the log is one icon, at the foot of the page list ---- */
html body #logBtn{width:40px!important;height:40px!important;min-width:40px;padding:0!important;font-size:0!important;gap:0!important;
  justify-content:center;border-radius:12px!important;letter-spacing:0!important}
html body #logBtn::before,html body #logBtn::after{content:"";position:absolute;left:9px;top:9px;width:22px;height:22px;pointer-events:none}
html body #logBtn::before{background:color-mix(in srgb,var(--accent,#3d7bfd) 50%,#fff);
  -webkit-mask:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path d='M7 2.8h7.6L19.2 7.4V19a2.2 2.2 0 0 1-2.2 2.2H7A2.2 2.2 0 0 1 4.8 19V5A2.2 2.2 0 0 1 7 2.8z' fill='none' stroke='black' stroke-width='2.1' stroke-linejoin='round'/></svg>") center/contain no-repeat;mask:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path d='M7 2.8h7.6L19.2 7.4V19a2.2 2.2 0 0 1-2.2 2.2H7A2.2 2.2 0 0 1 4.8 19V5A2.2 2.2 0 0 1 7 2.8z' fill='none' stroke='black' stroke-width='2.1' stroke-linejoin='round'/></svg>") center/contain no-repeat}
html body #logBtn::after{background:var(--accent,#3d7bfd);
  -webkit-mask:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.1' stroke-linecap='round' stroke-linejoin='round'><path d='M8.6 8.8h4.6M8.6 12.4h6.8'/><path d='M8.9 16.4l1.9 1.9 3.9-3.9'/></svg>") center/contain no-repeat;mask:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.1' stroke-linecap='round' stroke-linejoin='round'><path d='M8.6 8.8h4.6M8.6 12.4h6.8'/><path d='M8.9 16.4l1.9 1.9 3.9-3.9'/></svg>") center/contain no-repeat}
html body #logBtn #logCount{position:absolute;top:-6px;right:-7px;min-width:17px;height:17px;line-height:17px;padding:0 4px!important;box-sizing:border-box;
  border-radius:999px!important;border:0!important;background:var(--accent,#3d7bfd)!important;color:#fff!important;font:700 10px/17px system-ui,sans-serif!important;text-align:center}
html body.railon #logBtn,html.nodoc body #logBtn{left:20px!important;bottom:22px!important}
html.ws-tabs body.railon #logBtn,html.ws-tabs.nodoc body #logBtn{bottom:calc(var(--ws-lift,48px) + 10px)!important}
html body.railon aside#rail,html.nodoc body aside#rail{padding-bottom:62px!important;box-sizing:border-box}
html body #logBtn{z-index:59!important;transition:left .2s ease,bottom .2s ease}
/* v1.122 — everything that docks at the foot rises clear of the band (Ced: "the back to top logos are behind the ui") */
html.ws-tabs #markR{bottom:calc(var(--ws-lift,48px) + 10px)!important}
html.ws-tabs body.ribbonright .toolbar,html.ws-tabs body.ribbonright.chromehide .toolbar,html.ws-tabs body.ribbonright.chromehide.chromeshow .toolbar,
html.ws-tabs #ribGrip{bottom:var(--ws-lift,48px)!important}
html.ws-tabs #logPanel{bottom:calc(var(--ws-lift,48px) + 8px)!important}
/* v1.129/v1.130 — the pop-ups as one stack of cards (xaStackSync deals them). v1.130 — Ced: "remove the sliders on
   the pop ups ... make them seamless and make the texts smaller with less line spacing. use inter fonts and
   poppins" and "the pop ups also change looks when the animation hits". Every look is set by class (and, for the
   first frame, by the prompts' own ids), so a card looks the same arriving, sitting and leaving; nothing scrolls
   with a bar, though a long message still scrolls under the wheel or a finger. */
html.ws-tabs :is(.miu-card,#dlg.show,#miuNotice.show,#miuPrevNote.show,#miuEditNote.show,#miuSiteAsk){position:fixed!important;left:50%!important;right:auto!important;top:auto!important;bottom:calc(var(--ws-lift,48px) + 22px)!important;
  margin:0!important;width:400px!important;max-width:calc(100vw - 40px)!important;height:160px!important;min-height:0!important;max-height:none!important;
  box-sizing:border-box!important;pointer-events:auto!important;visibility:visible!important;
  transform:translateX(-50%) translateY(calc(var(--i,0) * -12px)) scale(calc(1 - var(--i,0) * .045))!important;transform-origin:50% 0!important;
  transition:transform .5s cubic-bezier(.22,1,.36,1) calc(var(--i,0) * 50ms),filter .35s ease,translate .32s cubic-bezier(.22,1,.36,1),rotate .32s cubic-bezier(.22,1,.36,1)!important;
  touch-action:pan-y;user-select:none;-webkit-font-smoothing:antialiased;scrollbar-width:none!important}
html.ws-tabs :is(.miu-card:not(.miu-ghost),#dlg.show,#miuNotice.show,#miuPrevNote.show,#miuEditNote.show,#miuSiteAsk){opacity:1!important}
html.ws-tabs .miu-card.miu-ghost{opacity:1}
html.ws-tabs .miu-card *{scrollbar-width:none!important}
html.ws-tabs .miu-card ::-webkit-scrollbar,html.ws-tabs .miu-card::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}
html.ws-tabs .miu-card.swiping{transition:none!important;cursor:grabbing}
/* v1.132 — "the swipe left and right of cards are weird, it should be anchored in the center": a card being swiped
   (and one flying off) turns about its own centre, not the top edge the stack hangs the cards from */
html.ws-tabs :is(#dlg,#miuNotice,#miuPrevNote,#miuEditNote,#miuSiteAsk,.miu-card).swiping,
html.ws-tabs :is(#dlg,#miuNotice,#miuPrevNote,#miuEditNote,#miuSiteAsk,.miu-card).miu-ghost{transform-origin:50% 50%!important}
html.ws-tabs :is(.miu-card:not(.miu-dlg),#miuNotice.show,#miuPrevNote.show,#miuEditNote.show,#miuSiteAsk),html.ws-tabs :is(.miu-card.miu-dlg,#dlg.show)>.dlg-box{background:var(--panel,#24262c)!important;color:var(--ink,#e8e9ec)!important;
  border:1px solid color-mix(in srgb,var(--ink,#888) 12%,transparent)!important;border-radius:16px!important;
  box-shadow:0 16px 40px rgba(0,0,0,.30),0 1px 3px rgba(0,0,0,.18)!important;
  padding:14px 16px 12px!important;overflow:visible!important;font:400 11.5px/1.35 "Inter",var(--sans,system-ui,sans-serif)!important;letter-spacing:0!important}
html.ws-tabs :is(.miu-card.miu-dlg,#dlg.show){display:block!important;background:none!important;backdrop-filter:none!important;padding:0!important}
html.ws-tabs :is(.miu-card.miu-dlg,#dlg.show)>.dlg-box{overflow:visible!important;position:relative!important;width:100%!important;height:100%!important;box-sizing:border-box!important;display:flex!important;flex-direction:column!important;margin:0!important}
html.ws-tabs :is(.miu-card.miu-dlg,#dlg.show) .dlg-msg{flex:1;overflow:auto;white-space:pre-wrap;opacity:.78;margin:4px 0 0!important;font:inherit!important}
html.ws-tabs :is(.miu-card.miu-dlg,#dlg.show) .dlg-btns{display:flex!important;justify-content:flex-end;gap:6px;margin-top:8px!important;padding:0!important}
html.ws-tabs :is(.miu-card:not(.miu-dlg),#miuNotice.show,#miuPrevNote.show,#miuEditNote.show,#miuSiteAsk):not(#miuSiteAsk):not(.miu-ask){display:flex!important;flex-wrap:wrap;align-content:flex-start;gap:6px 10px}
html.ws-tabs .miu-card .ds-notice-ic,html.ws-tabs :is(#miuNotice,#miuPrevNote,#miuEditNote) .ds-notice-ic{flex:0 0 20px!important;height:20px!important;border-radius:50%!important;display:grid!important;place-items:center!important;
  font:700 12px/1 "Inter",sans-serif!important;color:#fff!important;background:#c27a12!important;margin-top:1px!important}
html.ws-tabs .miu-card .ds-notice-body,html.ws-tabs :is(#miuNotice,#miuPrevNote,#miuEditNote) .ds-notice-body{flex:1 1 300px;display:flex;flex-direction:column;gap:3px;min-width:0;max-height:96px;overflow:auto}
html.ws-tabs .miu-card .ds-notice-body span,html.ws-tabs :is(#miuNotice,#miuPrevNote,#miuEditNote) .ds-notice-body span{opacity:.78;color:inherit!important;font:inherit!important}
html.ws-tabs .miu-card .ds-notice-acts,html.ws-tabs :is(#miuNotice,#miuPrevNote,#miuEditNote) .ds-notice-acts{display:flex!important;gap:6px!important;flex:1 1 100%!important;justify-content:flex-end;margin-top:auto!important;align-self:flex-end!important}
html.ws-tabs .miu-card :is(.dlg-title,.ds-notice-body b,h4),html.ws-tabs :is(#dlg,#miuNotice,#miuPrevNote,#miuEditNote,#miuSiteAsk) :is(.dlg-title,.ds-notice-body b,h4){
  font:600 13px/1.25 "Poppins","Inter",sans-serif!important;letter-spacing:0!important;text-transform:none!important;color:inherit!important;margin:0!important;padding-right:24px}
html.ws-tabs .miu-card :is(.btn,.ds-btn,button:not(.miu-card-x):not(.x)),html.ws-tabs :is(#dlg,#miuNotice,#miuPrevNote,#miuEditNote,#miuSiteAsk) :is(.btn,.ds-btn,.btns button){
  font:600 11px/1 "Inter",sans-serif!important;letter-spacing:.01em!important;text-transform:none!important;height:26px!important;min-height:26px!important;
  padding:0 11px!important;border-radius:999px!important;box-shadow:none!important}
html.ws-tabs .miu-card.miu-back{pointer-events:none!important;filter:brightness(.9)}
html.ws-tabs .miu-card.miu-back>*{opacity:0;transition:opacity .3s ease}
html.ws-tabs .miu-card:not(.miu-back)>*{opacity:1;transition:opacity .3s ease .08s}
html.ws-tabs .miu-card[style*="--i: 3"]{opacity:0!important}
html.ws-tabs .miu-card-x,html.ws-tabs :is(#miuSiteAsk,.miu-ask) .x{position:absolute!important;top:10px!important;right:10px!important;width:22px!important;height:22px!important;border-radius:999px!important;
  border:0!important;background:color-mix(in srgb,var(--ink,#888) 10%,transparent)!important;color:inherit!important;font:400 15px/22px system-ui,sans-serif!important;
  padding:0!important;cursor:pointer;opacity:.7;display:grid!important;place-items:center;transition:background-color .15s,opacity .15s,color .15s}
html.ws-tabs .miu-card-x:hover,html.ws-tabs :is(#miuSiteAsk,.miu-ask) .x:hover{opacity:1;background:#e5484d!important;color:#fff!important}
html.ws-tabs .miu-card[data-miu-more]:not([data-miu-more=""]):not(.miu-back)::before{content:attr(data-miu-more);position:absolute;top:-9px;left:50%;transform:translateX(-50%);
  padding:1px 8px;border-radius:999px;background:var(--accent,#3d7bfd);color:#fff;font:700 9.5px/15px "Inter",sans-serif;letter-spacing:.03em;box-shadow:0 2px 6px rgba(0,0,0,.22);z-index:1}
html.ws-tabs .miu-card.miu-in{animation:miuDrop .6s cubic-bezier(.22,1,.36,1) both;animation-delay:calc(var(--k,0) * 80ms)}
@keyframes miuDrop{0%{translate:0 -70px;opacity:0}100%{translate:0 0;opacity:1}}
html.ws-tabs .miu-card.miu-ghost{animation:miuLeave .34s cubic-bezier(.55,0,.75,.3) forwards!important;transition:none!important}
html.ws-tabs .miu-card.miu-ghost.fly{animation:miuFly .34s cubic-bezier(.4,0,.7,.4) forwards!important}
@keyframes miuLeave{to{translate:0 60px;opacity:0}}
@keyframes miuFly{to{translate:var(--fly,520px) 0;rotate:var(--flyr,10deg);opacity:0}}
@media (prefers-reduced-motion:reduce){html.ws-tabs .miu-card{transition:none!important}html.ws-tabs .miu-card.miu-in,html.ws-tabs .miu-card.miu-ghost{animation:none!important}}
/* v1.124 — "no need to hide the log icon when scrolling": the log stays shown whatever the page is doing */
html.ws-tabs body #logBtn{visibility:visible!important;opacity:1!important;transform:none!important;display:flex!important}
/* v1.124 — the opening screen: the drop box stops above the band, and with the page list's gutter on the left
   it keeps the same gutter on the right, so it (and its words) sit in the middle of the window */
/* v1.125 — Ced: "the ribbon should be on both ends, with the indentation similar in spacing on both sides, with
   page list considered. just make all the indents on all sides look the same". One 10px indent everywhere:
   window edge → page list, page list → ribbon and drop box, their right edge → window, drop box → band. */
html.ws-tabs.nodoc .wrap{padding-bottom:50px!important}
html.ws-tabs.nodoc body:not(.ribbonright) .wrap{padding-left:80px!important;padding-right:10px!important;max-width:none!important}
/* v1.124 — "apply the same slider as redline tools": the page's own scrollbars wear the tool panel's scrollbar —
   9px, a rounded grey thumb, clear track, no arrow buttons (no scrollbar-width on these, or Chrome ignores this) */
html::-webkit-scrollbar,body::-webkit-scrollbar,#pages::-webkit-scrollbar,.wrap::-webkit-scrollbar{width:9px;height:9px;background:var(--ws-band,var(--bg,#121316))}
/* v1.128 — "make the slider above the tabs of the documents": the page's own horizontal bar is hidden while the
   tabs are up, and a slider of the same look runs just above the band (#miuHBar) */
html.ws-tabs::-webkit-scrollbar:horizontal,html.ws-tabs body::-webkit-scrollbar:horizontal,html.ws-tabs #pages::-webkit-scrollbar:horizontal,html.ws-tabs .wrap::-webkit-scrollbar:horizontal{height:0}
#miuHBar{position:fixed;left:80px;right:10px;bottom:42px;height:7px;z-index:58;border-radius:999px;background:var(--ws-band,var(--bg,#121316));display:none;touch-action:none}
#miuHBar.on{display:block}
#miuHBar i{position:absolute;top:0;bottom:0;left:0;border-radius:999px;background:var(--fp-line,color-mix(in srgb,var(--ink,#888) 30%,transparent));cursor:grab;transition:background-color .15s}
#miuHBar i:hover,#miuHBar.drag i{background:var(--accent,#3d7bfd)}
#miuHBar.drag i{cursor:grabbing}
/* v1.127 — "make the background of the slider the same color of the ui" */
html::-webkit-scrollbar-track,body::-webkit-scrollbar-track,#pages::-webkit-scrollbar-track,.wrap::-webkit-scrollbar-track{background:var(--ws-band,var(--bg,#121316))}
html::-webkit-scrollbar-thumb,body::-webkit-scrollbar-thumb,#pages::-webkit-scrollbar-thumb,.wrap::-webkit-scrollbar-thumb{
  background:var(--fp-line,color-mix(in srgb,var(--ink,#888) 30%,transparent));border-radius:var(--r-sm,6px);border:2px solid transparent;background-clip:padding-box}
html::-webkit-scrollbar-thumb:hover,body::-webkit-scrollbar-thumb:hover,#pages::-webkit-scrollbar-thumb:hover,.wrap::-webkit-scrollbar-thumb:hover{background-color:var(--accent,#3d7bfd)}
html::-webkit-scrollbar-button,body::-webkit-scrollbar-button,#pages::-webkit-scrollbar-button,.wrap::-webkit-scrollbar-button{display:none;width:0;height:0}
html::-webkit-scrollbar-corner,body::-webkit-scrollbar-corner{background:var(--ws-band,var(--bg,#121316))}
::-webkit-scrollbar-thumb:horizontal:hover{background-color:color-mix(in srgb,var(--accent,#3d7bfd) 82%,#fff)}
#modeMenu{position:fixed;z-index:4450;display:flex;flex-direction:column;gap:2px;padding:5px;border-radius:12px;
  background:var(--panel,#18191b);color:var(--ink,#e8e9ec);border:1px solid var(--line,#35373b);
  box-shadow:0 14px 40px rgba(0,0,0,.35);font:600 12.5px/1.2 var(--sans,system-ui,sans-serif);min-width:190px}
#modeMenu button{appearance:none;border:0;background:transparent;color:inherit;font:inherit;text-align:left;
  display:flex;align-items:center;gap:10px;padding:9px 11px;border-radius:8px;cursor:pointer}
#modeMenu button:hover,#modeMenu button:focus-visible{background:var(--panel2,#232427);outline:none}
#modeMenu button i{width:14px;height:14px;background:currentColor;-webkit-mask:center/contain no-repeat;mask:center/contain no-repeat}
#modeMenu button[data-tool="miu"] i{-webkit-mask-image:url("${ICO.miu}");mask-image:url("${ICO.miu}")}
#modeMenu button[data-tool="rfds"] i{-webkit-mask-image:url("${ICO.rfds}");mask-image:url("${ICO.rfds}")}
#modeMenu small{display:block;font-weight:500;opacity:.6;margin-top:2px}
`;
const PARITY_CSS=`/* v99 — a selected RFDS mark wears Mark It Up's furniture; these keep it to the selected mark and
   draw the delete badge once (the RFDS build adds its own glyph as well as the button's text) */
.anno:not(.sel) > .mov,.anno:not(.sel) > .rot,.anno:not(.sel) > .lup,.anno:not(.sel) > .ldn,.anno:not(.sel) > .rz{display:none!important}
.anno:not(.sel) > .x{opacity:0!important;pointer-events:none!important}
/* v1.114 — every handle of a selected RFDS text can be taken. Ced: "selected items in rfds especially the
   texts, you should be able to adjust their sizes using the drag markers". An RFDS redline is one line of
   8pt text, about 11px tall, and its side handles ran the full height of the box above the corners: on a
   box that short the corners were buried under them (a corner grab took the side handle — width only).
   The corners now sit outside the box and on top; the sides are short and centred; top and bottom stand
   clear of the corners; and every handle has a wider reach than it shows. */
.anno.sel > .rz.nw,.anno.sel > .rz.ne,.anno.sel > .rz.se,.anno.sel > .rz.sw,
.miu-selhost .rz.nw,.miu-selhost .rz.ne,.miu-selhost .rz.se,.miu-selhost .rz.sw{width:11px!important;height:11px!important;z-index:10!important}
.anno.sel > .rz.nw,.miu-selhost .rz.nw{top:-10px!important;left:-10px!important;bottom:auto!important;right:auto!important}
.anno.sel > .rz.ne,.miu-selhost .rz.ne{top:-10px!important;right:-10px!important;bottom:auto!important;left:auto!important}
.anno.sel > .rz.se,.miu-selhost .rz.se{bottom:-10px!important;right:-10px!important;top:auto!important;left:auto!important}
.anno.sel > .rz.sw,.miu-selhost .rz.sw{bottom:-10px!important;left:-10px!important;top:auto!important;right:auto!important}
.anno.sel > .rz.e,.anno.sel > .rz.w,.miu-selhost .rz.e,.miu-selhost .rz.w{top:calc(50% - 6px)!important;bottom:auto!important;height:12px!important;width:8px!important;z-index:9!important}
.anno.sel > .rz.n,.miu-selhost .rz.n{top:-13px!important}
.anno.sel > .rz.s,.miu-selhost .rz.s{bottom:-13px!important}
.anno.sel > .rz::after,.miu-selhost .rz::after{content:"";position:absolute;inset:-5px}
.anno > .x::before{content:none!important}
.anno > .x{display:flex!important;align-items:center;justify-content:center;font-size:11px!important;line-height:1!important}
.annolayer,.annolayer-under{isolation:isolate}
/* v1.01 — the selected mark's handles, lifted over every redline (rfds-patches/layer-steps.js) */
.anno.miu-selmirror{position:absolute!important;z-index:100000!important;pointer-events:none!important;background:none!important;
  border:0!important;padding:0!important;margin:0!important;box-sizing:border-box!important;min-width:0!important;min-height:0!important}
.anno.miu-selmirror > *{pointer-events:auto}
.miu-selhost{position:absolute;z-index:100000;pointer-events:none;overflow:visible}
.anno.sel[data-mirrored]{box-shadow:none}
/* v95 — the layer icons, as in Mark It Up: round chevron = one step, double = all the way */
:root{--i-mb-boxlayer2:url("data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cdefs%3E%3Cmask id='m'%3E%3Crect width='24' height='24' fill='%23fff'/%3E%3Cpath d='M7.6 11.4L12 7L16.4 11.4M7.6 16.6L12 12.2L16.4 16.6' fill='none' stroke='%23000' stroke-width='2.3' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/mask%3E%3C/defs%3E%3Ccircle cx='12' cy='12' r='11.2' mask='url(%23m)'/%3E%3C/svg%3E")}
#annobar [data-lay="up"],#annobar [data-lay="down"]{--mb-i:var(--i-mb-boxlayer)}
#annobar [data-lay="front"],#annobar [data-lay="back"]{--mb-i:var(--i-mb-boxlayer2)}
#annobar [data-lay="up"]::before,#annobar [data-lay="down"]::before,#annobar [data-lay="front"]::before,#annobar [data-lay="back"]::before{width:17px;height:17px}
#annobar [data-lay="down"]::before,#annobar [data-lay="back"]::before{transform:rotate(180deg)}
body.railon #logBtn, html.nodoc #logBtn{left:84px}
body.railon #logPanel, html.nodoc #logPanel{left:84px}
/* v83 — Ced: "make the fonts on the ribbon similar as well." Mark It Up's face, everywhere in the tab: its
   --sans stack (Helvetica Neue first), and controls that inherit it as Mark It Up's do (6e — the RFDS
   build left buttons on the browser's own face). */
:root,:root.light{--sans:"Helvetica Neue",Helvetica,Arial,"Aptos Display","Aptos","Segoe UI Variable Display","Segoe UI",Roboto,sans-serif!important}
html,body{font-family:var(--sans)!important}
button,input,select,textarea,optgroup{font-family:inherit}
/* v83 — the RFDS build's own stamp popover is retired: Mark It Up's COP stamp card stands in for it */
#stampPanel{display:none!important}`;
/* Mark It Up's stamp card (#maPanel) — the RULES for it, lifted from Mark It Up's own stylesheet so the
   card in an RFDS tab is drawn by the very same CSS, filled in at start (see miuPanelCss) */
let MIU_PANEL_CSS="", MIU_ALL_CSS="";
/* v1.107 — the press feedback (src/motion.js), given to RFDS tabs too; Mark It Up carries its own copy */
const MOTION_JS=@@MOTION_JS@@;
const RFDS_STAMP_JS=@@RFDS_STAMP_JS@@;
/* the workspace page itself: only the frames (and, until the first tab is up, the boot screen) */
const SHELL_CSS=`
html,body{overflow:hidden!important}
body>*:not(#wsHost):not(#boot){display:none!important}
#wsHost{position:fixed;inset:0;z-index:1;background:inherit}
#wsHost iframe{position:absolute;inset:0;width:100%;height:100%;border:0;display:block;opacity:0;visibility:hidden;
  transition:opacity .3s cubic-bezier(.2,.8,.2,1)}
#wsHost iframe.on{opacity:1;visibility:visible}
#wsHost iframe.leaving{visibility:visible}
#wsHost iframe.instant{transition:none}
/* v1.122 — Ced: "make the animation of switching tabs like opening the folder from the bottom". The arriving
   tab swings up from its lower edge — hinged at the foot, where its tab is — while the leaving one fades. */
/* v1.123 — the interface does not move when you switch tabs: the frames swap in a blink; only the pages of the
   tab you arrive at animate (inside the tab, CHILD_CSS), and the band's cut-out slides across */
#wsHost iframe{transition:opacity .12s linear}
@media (prefers-reduced-motion:reduce){#wsHost iframe{transition:none}}
`;
