const {chromium}=require("playwright");
// how many styles have no parents, from the data, so adding a root does not break the count
const ROOTCOUNT=require("../src/data.js").DATA.filter(r=>!(r[4]||"").trim()).length;
const skipWelcome=require("./_hello");
const {settle,until,shown,arm,raise,lower}=require("./_wait");
const URL="file://"+__dirname+"/../index.html";
const M={width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2};
const Dk={width:1280,height:900};
// Anything that is not true is a failure. A check that answered with its detail instead
// of false used to print with no prefix at all, so the runner counted it as no check and
// the run came back clean: a failing assertion that reported what went wrong was the one
// kind that could not fail. Caught by a deliberately broken build printing a blank line.
const say=(k,v)=>console.log((v===true?"PASS ":"FAIL ")+k+(typeof v!=="boolean"?": "+v:""));
// A line that only records what happened, with no verdict in it. Keeping these out of
// say() is what lets say() treat anything that is not true as a failure.
const note=(k,v)=>console.log("     "+k+(v===undefined?"":": "+v));
// one name for "the page is loaded, the map is drawn and nothing is moving". Every
// measurement here is taken against the map, so a loaded document is not enough.
const ready=async q=>{ await arm(q); await shown(q,"#chart .n"); await settle(q); };
// The glide drives #panel with an inline height and clears it on transitionend, so an
// inline height still on the panel means the sheet is still moving even though nothing
// is mutating. Open means the class is on, the glide has cleaned up, and the page is quiet.
const opened=async q=>{ await until(q,()=>document.body.classList.contains("open"));
  await until(q,()=>!document.getElementById("panel").style.height); await settle(q); };
// A push leaves the page it came from visible until it is hidden 240ms later, so the
// arrival is "the first page still showing is this one" rather than "this one exists".
const onPage=async(q,k)=>{ await until(q,k=>{
    const u=[...document.querySelectorAll(".ppage")].filter(x=>!x.hidden)[0];
    return !!u && u.dataset.p===k;},k); await settle(q); };
async function fresh(b,vp,hash){ const p=await b.newPage({viewport:vp}); const errs=[];
  p.on("pageerror",e=>errs.push(String(e)));
  await p.goto(URL+(hash||"")); await ready(p); p._errs=errs; return p; }

(async()=>{
  const b=await chromium.launch(); skipWelcome(b);
  let p=await fresh(b,M);
  await raise(p); await opened(p);

  // ---- order on the page ----
  // Collections lead. They are the thing most people want and the only section whose
  // contents are pictures, so they are also what the minimised sheet peeks at. Then what
  // the map itself will do for you, then the reading, then what the map is, then the
  // app's own settings. About sits under Go Deeper: it is the thing you read once, so it
  // goes after the things you come back to rather than between them.
  const order=await p.$eval("#panelBody",e=>[...e.querySelectorAll(
    ".ovcard,.sect-modes,.sect-onmap,.sect-about,.sect-deeper,.sect-appset,.more > .shbtn,.ovhint")]
    .map(x=>x.className.split(" ").find(c=>/ovcard|sect-onmap|sect-modes|sect-about|sect-deeper|sect-appset|shbtn|ovhint/.test(c))));
  note("reading order", order.join(" \u2192 "));
  say("Collections first, then the map shortcuts, then the reading, then About",
    order.indexOf("sect-modes")<order.indexOf("sect-onmap")
    && order.indexOf("sect-onmap")<order.indexOf("sect-deeper")
    && order.indexOf("sect-deeper")<order.indexOf("sect-about"));
  say("  the app's own settings last, with Share under them",
    order.indexOf("sect-appset")>order.indexOf("sect-deeper")
    && order.indexOf("shbtn")===order.length-1);
  // Every section says what it is now. The panel used to leave the first list unlabelled
  // on the grounds that the title covered it, which worked while there was one list.
  const groups=await p.$$eval("#panelBody .sect .secttl",e=>e.map(x=>x.textContent));
  say("four section headings: "+groups.join(" / "),
    groups.join("/")==="Collections/Explore the Atlas/Go Deeper/About Music Atlas");
  say("  not Find: these are for when you do not know what you want", !/find/i.test(groups.join(" ")));
  say("  and Collections is called that here too, the way its own page is",
    groups[0]==="Collections");
  // Collections and Explore the Atlas carry the welcome card's own two lines, so the
  // panel draws the line between the two ways in with the words the welcome used.
  const ledes=await p.$$eval("#panelBody .sect .sectlede",e=>e.map(x=>x.textContent));
  const hp=await p.evaluate(()=>[document.getElementById("hpath-modes-d"),document.getElementById("hpath-atlas-d")].map(e=>e?e.textContent:""));
  say("  Collections and the Atlas say what the welcome says: "+ledes.slice(0,2).join(" / "),
    ledes.length===3 && ledes[0]==="Find music for the moment." && ledes[1]==="Follow the connections between musical styles."
    && (!hp[0] || (hp[0]===ledes[0] && hp[1]===ledes[1])));
  say("  and Go deeper keeps its own", ledes[2]==="Stories and context behind the music.");
  say("  and none are left loose", (await p.$$eval("#panelBody > .more > [data-page]",e=>e.length))===0);

  // ---- About, a section in the body ----
  // It was a fold directly under the title: a closed row at the top of the panel, with
  // the one paragraph explaining the whole thing behind a triangle nobody turns. It is
  // an ordinary open section now, between Explore the Atlas and Go deeper.
  const fold=await p.evaluate(()=>{ const d=document.querySelector(".sect-about");
    if(!d) return null;
    const h=d.querySelector(".secttl"), ttl=document.querySelector(".ovcard .bigttl");
    return {isFold:d.tagName==="DETAILS"||!!d.querySelector("summary"),
      label:h?h.textContent.trim():"",
      shown:d.getBoundingClientRect().height>0,
      underTitle:!!ttl && !!(ttl.compareDocumentPosition(d)&4),
      body:(d.querySelector(".lrlbl")||{}).textContent||"",
      sub:(d.querySelector(".lrsub")||{}).textContent||"",
      paras:d.querySelectorAll("p.note").length,
      rowH:Math.round((d.querySelector(".listrow")||{getBoundingClientRect:()=>({height:0})})
        .getBoundingClientRect().height),
      clipped:[...d.querySelectorAll(".lrlbl,.lrsub")].some(x=>x.scrollWidth>x.clientWidth+1),
      more:(d.querySelector("[data-page=\"about\"]")||{}).dataset||{}}; });
  say("About the map is a section, not a fold", !!fold && fold.isFold===false
    && fold.label==="About Music Atlas");
  // The job of this section is to raise two questions, not answer them: what am I looking
  // at, and where did this come from. It briefly answered them in place, carrying the
  // whole methodology paragraph as the row's own label, which came to eleven lines and
  // 248px on a phone. The page behind it is organised under exactly those two headings.
  say("  asking what this is and where it is from, in one row",
    !!fold && fold.shown && fold.paras===0
    && /what this is/i.test(fold.body) && /from/i.test(fold.body));
  say("  short enough to read at a glance ("+(fold&&fold.rowH)+"px)",
    !!fold && fold.rowH>=44 && fold.rowH<=140);
  // every other row on this panel clips a label that does not fit. This one asks two
  // questions and has 185px to ask them in at 320px, so both lines wrap instead.
  say("  with neither line cut off", !!fold && fold.clipped===false);
  say("  and the sub saying what is behind it ("+(fold&&fold.sub)+")",
    !!fold && /sources/i.test(fold.sub) && /read/i.test(fold.sub));
  say("  with the full page one tap on ("+(fold&&fold.more&&fold.more.page)+")",
    !!fold && fold.more.page==="about");
  // and it is a row, like every other way out of this panel: a card, a glyph, a chevron.
  // It was a line of text with a chevron after it, which is not a shape this panel uses
  // anywhere else.
  {    await settle(p);
    const row=await p.evaluate(()=>{
      const r=document.querySelector('.sect-about [data-page="about"]');
      if(!r) return null;
      const g=r.closest(".listgrp");
      // Most influential, which is a plain full-width row. Pete's Picks used to be the
      // comparator and is now inside the two-column grid, where the inset is tighter on
      // purpose, so it is no longer a fair example of an ordinary row.
      const plain=document.querySelector('.sect-onmap .listrow');
      const same=(a,b,k)=>getComputedStyle(a)[k]===getComputedStyle(b)[k];
      return {boxed:!!g && parseFloat(getComputedStyle(g).borderRadius)>=10
          && !/rgba\(0, 0, 0, 0\)/.test(getComputedStyle(g).backgroundColor),
        icon:!!r.querySelector(".lrico svg"), chev:!!r.querySelector(".lrcv"),
        tap:Math.round(r.getBoundingClientRect().height),
        // one is a paragraph and one is a line, so the shared shape is the card, the
        // glyph, the chevron and the inset, not the height
        likePlain:!plain || same(r,plain,"paddingLeft")};});
    say("  drawn as a row in a card, like the rest of the panel",
      !!row && row.boxed && row.icon && row.chev && row.likePlain);
    say("  clearing the tap floor ("+(row&&row.tap)+"px)", !!row && row.tap>=44); }

  // ---- the footer: the app's own two settings ----
  const foot=await p.evaluate(()=>{ const sec=document.querySelector(".sect-appset");
    if(!sec) return null;
    const sh=document.querySelector(".more > .shbtn");
    const inst=sec.querySelector("[data-page=\"install\"]");
    const blue=getComputedStyle(document.documentElement).getPropertyValue("--bluetx").trim();
    const hex=h=>{h=h.replace("#","");return [0,2,4].map(i=>parseInt(h.substr(i,2),16)).join(", ");};
    return {svc:!!sec.querySelector("select.svcsel"),
      svcLbl:(sec.querySelector(".svclbl")||{}).textContent||"",
      inst:inst?inst.textContent.replace(/\s+/g," ").trim():"",
      instTap:inst?Math.round(inst.getBoundingClientRect().height):0,
      shLbl:sh?(sh.querySelector(".shlbl")||{}).textContent:"",
      shTap:sh?Math.round(sh.getBoundingClientRect().height):0,
      shWide:(()=>{ if(!sh) return false;
        const b=document.getElementById("panelBody"), cs=getComputedStyle(b);
        const inner=b.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);
        return sh.getBoundingClientRect().width>=inner-1; })(),
      // filled in the deeper blue now, with white on it, rather than blue type on a tint
      shBlue:!!sh && getComputedStyle(sh).backgroundColor.indexOf(hex(
        getComputedStyle(document.documentElement).getPropertyValue("--bluebtn").trim()))>=0
        && /^rgb\(255, 255, 255\)/.test(getComputedStyle(sh).color),
      shOut:!!sh && !sec.contains(sh) && !!(sec.compareDocumentPosition(sh)&4),
      onlyBlue:[...document.querySelectorAll("#panelBody *")].filter(e=>{
        const c=getComputedStyle(e).color; return c.indexOf(hex(blue))>=0;})
        .filter(e=>!(sh&&sh.contains(e))).length}; });
  say("the service picker is at the foot ("+(foot&&foot.svcLbl)+")",
    !!foot && foot.svc && foot.svcLbl==="Music service");
  say("  with how to install beside it ("+(foot&&foot.inst)+")",
    !!foot && /^Install Music Atlas/.test(foot.inst) && foot.instTap>=44);
  say("  and Share full width under both ("+(foot&&foot.shLbl)+")",
    !!foot && foot.shLbl==="Share this app" && foot.shOut && foot.shWide && foot.shTap>=44);
  say("  filled in blue, and nothing else on the panel blue", !!foot && foot.shBlue && foot.onlyBlue===0);

  // ---- Roots came off the panel ----
  // The map is the browser. A third list of style names under it, competing with the map
  // directly above, was the thing the restructure was for. The page itself still exists.
  const noRoots=await p.evaluate(()=>{
    const txt=[...document.querySelectorAll("#panelBody .listgrp .lrlbl")]
      .map(x=>x.textContent);
    return {labels:txt, roots:txt.some(t=>/^Roots$/.test(t)),
      rows:[...document.querySelectorAll(".sect-onmap .listrow")].map(r=>({
        lbl:(r.querySelector(".lrlbl")||{}).textContent||"",
        sub:(r.querySelector(".lrsub")||{}).textContent||"",
        ct:(r.querySelector(".lrct")||{}).textContent||""}))}; });
  say("Roots is not a row on the panel any more", noRoots.roots===false);
  // and A Year in Music, since Nov 14: the year pages had no way in but the timeline
  say("  the rows left go to the map, and say what for: "
    + noRoots.rows.map(r=>r.lbl+" ("+r.sub+")").join(", "),
    noRoots.rows.length===5
    && noRoots.rows[0].lbl==="Most Influential" && noRoots.rows[0].sub==="Explore musical crossroads"
    && noRoots.rows[1].lbl==="A Year in Music" && noRoots.rows[1].sub==="Tap any year on the timeline, too"
    && noRoots.rows[2].lbl==="Surprise Me" && noRoots.rows[2].sub==="Jump somewhere unexpected");
  // the number on the row is the number of rows on the page it opens, not a constant
  // written beside it that goes on saying 24 after the selection changes
  // counted here the way the app counts it, rather than read back off the app, so the
  // check would still catch the row and the page drifting apart
  await p.click('.sect-onmap [data-page="top"]'); await onPage(p,"top");
  const topN=await p.$$eval('.ppage[data-p="top"] .toplist .toprow',e=>e.length);
  await p.click("#panelBack"); await settle(p);
  say("  and the count is the number of styles on the page it opens ("
    + noRoots.rows[0].ct+" said, "+topN+" there)",
    topN>0 && noRoots.rows[0].ct===String(topN));
  say("  while Surprise me carries none, being a place rather than a list",
    noRoots.rows[1].ct==="");

  // nothing on the panel says start: "Start here" was the style you are handed and the
  // roots are where the music starts, and both were called start
  const starts=await p.evaluate(()=>({
    heads:[...document.querySelectorAll("#panelBody .secttl")].map(x=>x.textContent),
    axis:[...document.querySelectorAll("#axis text")].map(x=>x.textContent).join(" ")}));
  say("nothing on the panel says start ("+starts.heads.join(" / ")+")",
    starts.heads.every(h=>!/start/i.test(h)));
  // row LABELS, which is what this is about. The About row's label is a paragraph of
  // prose now and it says "each one starts just outside its own style", which is the word
  // used as English rather than as the name of a thing to press.
  say("  nor does the big title or the rows", await p.evaluate(()=>{
    const t=[document.querySelector(".bigttl").textContent,
      ...[...document.querySelectorAll(".listgrp .lrlbl")]
        .filter(x=>!x.classList.contains("ablbl")).map(x=>x.textContent)].join(" ");
    return !/start/i.test(t); }));
  say("  and the axis still has the word for that region", /Roots/.test(starts.axis));

  // the line telling you to tap the map went: the map is the whole screen behind the
  // sheet, and a sentence pointing at it was the panel explaining itself
  say("no sentence pointing at the map", order.indexOf("ovhint")<0);

  const nFams=await p.evaluate(()=>typeof FAMS!=="undefined"?FAMS.length:-1);
  // ---- 2: the title block describes the map, so it sits on the map ----
  note("meta", await p.$eval("#maphead .mmeta",e=>e.textContent));
  say("playlist count is on the map", (await p.$eval("#maphead .mmeta",e=>e.textContent)).includes("playlists"));
  say("and not repeated in the panel", (await p.$$("#panelBody .mmeta, .ovcard .tag")).length===0);
  // the band is a quiet label now: no blurb, a smaller name, and both set below full strength
  const quiet=await p.evaluate(()=>{ const t=document.querySelector("#maphead .mh"),
    m=document.querySelector("#maphead .mmeta"), body=getComputedStyle(document.body);
    const dim=c=>{ const n=(c.match(/[\d.]+/g)||[]).map(Number);
      return n.length>3 ? n[3] : /\/\s*([\d.]+)/.test(c) ? +RegExp.$1 : 1; };
    return {size:parseFloat(getComputedStyle(t).fontSize), blurb:!!document.querySelector("#maphead .mtag"),
      ttlDim:dim(getComputedStyle(t).color), metaDim:dim(getComputedStyle(m).color),
      heading:parseFloat(body.getPropertyValue("--t-title1"))||0}; });
  say("the blurb is gone", quiet.blurb===false);
  say("  the name is "+quiet.size+"px, smaller than the old title size", quiet.size<=20);
  say("  and both lines are dimmed ("+quiet.ttlDim+", "+quiet.metaDim+")",
    quiet.ttlDim<1 && quiet.metaDim<1);
  // it sits above the first lane rather than over it
  const band=await p.evaluate(()=>{ const h=document.getElementById("maphead").getBoundingClientRect(),
    l=document.querySelector(".lane[data-fam]").getBoundingClientRect();
    return {gap:Math.round(l.top-h.bottom), h:Math.round(h.height)}; });
  say("the band is "+band.h+"px and the first lane starts "+band.gap+"px below it", band.h>40 && band.gap>=0);
  // the blurb and the counts sit beside the name, not under it, wherever there is room
  { const q=await b.newPage({viewport:{width:1440,height:900}});
    await q.goto(URL); await ready(q);
    const lay=await q.evaluate(()=>{ const t=document.querySelector("#maphead .mh").getBoundingClientRect(),
      g=document.querySelector("#maphead .mmeta").getBoundingClientRect(),
      f=document.querySelector(".lane.fill"), h=document.getElementById("maphead").getBoundingClientRect();
      const fb=f?f.getBoundingClientRect():null;
      return {beside:Math.round(g.left-t.right), sameLine:Math.abs(Math.round(g.top-t.top))<30,
        band:Math.round(h.height), fillTop:fb?Math.round(fb.top):null,
        fillH:fb?Math.round(fb.height):null, bandTop:Math.round(h.top)}; });
    say("the counts sit "+lay.beside+"px right of the name, on its line", lay.beside>0 && lay.sameLine);
    say("  which keeps the band to "+lay.band+"px", lay.band<=56);
    say("  and the lane strip is filled beside it ("+lay.fillH+"px from "+lay.fillTop+")",
      lay.fillH!==null && Math.abs(lay.fillH-lay.band)<=2 && Math.abs(lay.fillTop-lay.bandTop)<=2);
    // it belongs to the map, so panning the timeline carries it along
    const before=await q.evaluate(()=>Math.round(document.querySelector("#maphead .mh").getBoundingClientRect().left));
    await q.evaluate(()=>{ document.getElementById("scroller").scrollLeft=200; }); await settle(q);
    const after=await q.evaluate(()=>({ttl:Math.round(document.querySelector("#maphead .mh").getBoundingClientRect().left),
      strip:Math.round(document.querySelector(".lane.fill").getBoundingClientRect().left)}));
    say("  panning 200px moves the title with the map ("+before+" to "+after.ttl+")", before-after.ttl>=190);
    say("  while the lane strip stays pinned at "+after.strip, after.strip<=1);
    await q.close(); }
  // the map's top-left corner has no control over it any more (Home moved into the panel
  // header), so nothing can cover the title, tagline or counts there
  { const q=await b.newPage({viewport:{width:1440,height:900}});
    await q.goto(URL+"#delta"); await ready(q);
    say("no control floats over the map's top-left corner",
      await q.evaluate(()=>!document.getElementById("navpills") && !document.getElementById("mapHome")));
    await q.close(); }
  // the app icon left the header and moved into About, so check both ends of that:
  // a bare .appicon count would now find the one inside the collapsed details
  say("no app icon in the header", (await p.$$(".ovcard .navrow .appicon")).length===0);
  {    await settle(p);
    await p.click('.sect-about [data-page="about"]'); await onPage(p,"about");
    say("it moved onto the About page", (await p.$$('.ppage[data-p="about"] .abouthd .appicon')).length===1);
    await p.click("#panelBack"); await onPage(p,"root");
    await p.evaluate(()=>{document.getElementById("panelBody").scrollTop=0;}); await settle(p); }

  // ---- the root panel's header and its list of ways in ----
  // the header carries nothing now: the title is a large one under it, the roots moved
  // into the Browse list, and share is a button at the foot like a style panel's
  const hdr=await p.evaluate(()=>{ const card=document.querySelector(".ovcard"),
      row=card&&card.querySelector(".navrow");
    if(!row) return null;
    const t=card.querySelector(".bigttl"), sect=card.parentNode.querySelector(".secttl"),
      tb=t.getBoundingClientRect(), rb=row.getBoundingClientRect();
    return {name:t.textContent, align:getComputedStyle(t).textAlign,
      size:parseFloat(getComputedStyle(t.querySelector(".mn")||t).fontSize),
      sectSize:sect?parseFloat(getComputedStyle(sect).fontSize):0,
      flush:sect?Math.round(tb.left-sect.getBoundingClientRect().left):99,
      belowRow:Math.round(tb.top-rb.bottom), fromTop:Math.round(tb.top-card.getBoundingClientRect().top),
      inRow:!!row.querySelector(".bigttl"),
      controls:[...row.querySelectorAll("button")].filter(b=>!b.hidden).length,
      rowH:Math.round(rb.height)}; });
  say("the root is titled "+(hdr&&hdr.name), !!hdr && hdr.name==="Music Atlas");
  // it starts at the top of the card: the row above is empty on the root, and the band of
  // nothing it left over the first thing you read is what was asked to go
  say("  left-aligned at the top of the card, "+(hdr&&hdr.fromTop)+"px down",
    !!hdr && hdr.align==="left" && hdr.fromTop>=0 && hdr.fromTop<=6 && hdr.inRow===false);
  say("  flush with the section headings ("+(hdr&&hdr.flush)+"px)", !!hdr && Math.abs(hdr.flush)<=1);
  say("  and bigger than them, "+(hdr&&hdr.size)+" against "+(hdr&&hdr.sectSize),
    !!hdr && hdr.size>=28 && hdr.size>hdr.sectSize);
  say("  the row above it holds one control, the X", !!hdr && hdr.controls===1);
  // the row bleeds past the card's content edge so the stuck band has no gap down its
  // sides; the X stays at the content edge, one padding in from the row's own
  say("  and it is at the right of the content", await p.evaluate(()=>{
    const r=document.querySelector(".ovcard .navrow"), x=r.querySelector(".pmin");
    const pad=parseFloat(getComputedStyle(r).paddingRight);
    return !!x && Math.abs(r.getBoundingClientRect().right-pad-x.getBoundingClientRect().right)<=1; }));
  note("  and it says what it does", await p.$eval(".ovcard .pmin",e=>e.getAttribute("title")));
  say("  which is close, not minimise",
    await p.$eval(".ovcard .pmin",e=>e.hasAttribute("data-dismiss")&&/close/i.test(e.getAttribute("title"))));
  // it floats over the corner rather than setting the row's height: a 44px control in the
  // flow pushed the large title down by its own height
  const xo=await p.evaluate(()=>{ const card=document.querySelector(".ovcard"),
    row=card.querySelector(".navrow"), x=card.querySelector(".pmin"),
    t=card.querySelector(".bigttl");
    const cb=card.getBoundingClientRect();
    return {rowH:Math.round(row.getBoundingClientRect().height),
      pos:getComputedStyle(x).position,
      titleTop:Math.round(t.getBoundingClientRect().top-cb.top),
      // the h1 is a block and spans the card, so measure the painted text, not the box
      clearsTitle:(()=>{ const rg=document.createRange();
        rg.selectNodeContents(t.querySelector(".mn")||t);
        return Math.round(x.getBoundingClientRect().left - rg.getBoundingClientRect().right); })()}; });
  say("  floating, so the row stays "+xo.rowH+"px", xo.pos==="absolute" && xo.rowH<=24);
  // it sits lower than it did: level with the close button, the two read as a collision
  // rather than as alignment. Still bounded, so it cannot drift down the card.
  say("  and the title starts "+xo.titleTop+"px into the card", xo.titleTop<=40);
  say("  with the title clear of it by "+xo.clearsTitle+"px", xo.clearsTitle>0);

  // The rows go somewhere rather than unfolding, so they carry the chevron and not the
  // solid triangle, which is the disclosure control. Both point right, so the class says
  // nothing: the path is the only thing that tells them apart.
  const cv=await p.evaluate(()=>{
    const r=document.querySelector('.sect-onmap [data-page="top"]');
    return {points:r.querySelector(".lrcv").innerHTML,
      forward:r.querySelector(".lrcv").classList.contains("lrgov")}; });
  const CHV=/M181\.66,133\.66l-80,80a8,8,0,0,1-11\.32-11\.32L164\.69,128/;
  const TRI=/M181\.66,133\.66l-80,80A8,8,0,0,1,88,208V48/;
  say("  the chevron points the way the row goes",
    CHV.test(cv.points) && cv.forward ? true
      : TRI.test(cv.points) ? "it is the fold triangle" : "unrecognised glyph");

  // the two map shortcuts are one grouped list, the way a phone app lists collections
  const grp=await p.evaluate(()=>{ const g=document.querySelector(".sect-onmap .listgrp");
    if(!g) return null;
    const rows=[...g.querySelectorAll(".listrow")];
    const gb=g.getBoundingClientRect();
    return {labels:rows.map(r=>r.querySelector(".lrlbl").textContent),
      subs:rows.map(r=>(r.querySelector(".lrsub")||{}).textContent||""),
      chevrons:rows.map(r=>!!r.querySelector(".lrcv")),
      icons:rows.every(r=>!!r.querySelector(".lrico svg")),
      oneCard:rows.every(r=>Math.round(r.getBoundingClientRect().width)===Math.round(gb.width)),
      radius:parseFloat(getComputedStyle(g).borderRadius),
      tap:Math.min(...rows.map(r=>Math.round(r.getBoundingClientRect().height))),
      inset:getComputedStyle(g).getPropertyValue("--lrlead").trim()}; });
  // Roots came out with the restructure, and Families, Playlists and the rest before it:
  // they were reference lists, and the map is the reference. What is left is the two
  // rows that take you somewhere the map cannot take you by being looked at.
  say("one list: "+(grp&&grp.labels.join(" / ")),
    !!grp && grp.labels.join("/")==="Most Influential/A Year in Music/Surprise Me/Something New/Speaker Test");
  say("  with a second line on each ("+(grp&&grp.subs.join(", "))+")",
    !!grp && grp.subs.every(c=>c.length>0));
  say("  with an icon on each, the same as the library rows below", !!grp && grp.icons===true);
  say("  in one card of radius "+(grp&&grp.radius), !!grp && grp.oneCard && grp.radius>=10);
  say("  rows at least "+(grp&&grp.tap)+"px", !!grp && grp.tap>=44);
  // Most influential opens a list; Surprise me is a destination, so it has no chevron
  // both carry one: the old Surprise me row dropped its chevron on the grounds that it
  // opened nothing, but it does go somewhere, and a row that goes somewhere says so
  say("  both say they go somewhere", !!grp &&
    grp.chevrons[0]===true && grp.chevrons[1]===true);

  // ---- Roots is still a page, just not a row on the panel ----
  // Anyone who had the address keeps it, and the styles, the root classifications and
  // the lineage behind them are all untouched. It is reached by its hash now, which is
  // #roots-of-the-map: #roots is Roots Reggae's share link, and a style's link wins.
  { const rp=await fresh(b,M,"#roots-of-the-map");
    await raise(rp); await opened(rp);
    await onPage(rp,"roots-of-the-map");
    const r=await rp.evaluate(()=>{ const page=document.querySelector('.ppage[data-p="roots-of-the-map"]');
      if(!page || page.hidden) return null;
      const items=[...page.querySelectorAll("[data-go]")].map(x=>x.dataset.go);
      return {title:(page.querySelector(".bigttl .mn")||{}).textContent, n:items.length,
        lede:!!page.querySelector(".pglede"),
        allRoots:items.every(id=>{ const row=DATA.find(d=>d[0]===id); return !!row && !(row[4]||"").trim(); })}; });
    say("#roots-of-the-map opens a page titled "+(r&&r.title), !!r && r.title==="Roots");
    say("  listing "+(r&&r.n)+" styles, every one of them a root ("+ROOTCOUNT+" on the map)", !!r && r.allRoots && r.n===ROOTCOUNT);
    say("  with a line saying what they are", !!r && r.lede);
    await rp.close(); }
  // A style's share link is its bare id, so no page may answer to one: arriving on it
  // and going back or forward to it must both name the style.
  { const app=require("fs").readFileSync(require("path").join(__dirname,"../src/app.js"),"utf8");
    const consts={}; for(const m of app.matchAll(/\b([A-Z]+_HASH)="([^"]+)"/g)) consts[m[1]]=m[2];
    const keysIn=(start)=>{ const i=app.indexOf(start), body=app.slice(i, app.indexOf("\n};",i));
      return [...body.matchAll(/(?:^|[{,]\s*)(\[[A-Z_]+\]|[a-z][\w-]*|"[^"]+"):\s*(?:\(\)=>|"\.)/gm)]
        .map(m=>m[1].replace(/^\[|\]$/g,"").replace(/"/g,"")).map(k=>consts[k]||k); };
    const pages=new Set([...keysIn("const FOLDS={"), ...keysIn("const PAGES_DEF={")]);
    say("the page addresses were found ("+pages.size+")", pages.has("roots-of-the-map") && pages.has("about"));
    const clash=require("../src/data.js").DATA.map(d=>d[0]).filter(id=>pages.has(id));
    say("no style id is also a page's address", clash.length===0 ? true : clash.join(", "));
    const sp=await fresh(b,M,"#roots");
    await until(sp,()=>!!document.querySelector("#panelBody .pttl .ptnm"));
    const s=await sp.evaluate(()=>({name:(document.querySelector("#panelBody .pttl .ptnm")||{}).textContent||"",
      page:!!document.querySelector('.ppage:not([hidden])[data-p="roots-of-the-map"]')}));
    say("#roots, Roots Reggae's share link, opens "+(s.name||"nothing"), s.name==="Roots Reggae" && !s.page);
    await sp.close(); }

  await p.goto(URL); await ready(p);
  // the last row goes somewhere rather than opening anything
  await p.click("[data-random]");
  await until(p,()=>location.hash.length>1 && !!document.querySelector("#chart .n.cur"));
  await settle(p);
  const r1=await p.evaluate(()=>location.hash);
  say("  the last row lands on a style ("+r1+")", r1.length>1);
  await p.goto(URL); await ready(p);

  // Start here was a second random pick beside Surprise me, so it went. What it proved
  // still matters for the rows that replaced it: a named row on a minimised sheet has to
  // navigate rather than just expand the panel, which is what tap-anywhere-to-open does.
  { const mini=await fresh(b,M);
    // Opening the app lands on Explore now rather than on a peek of it, so the minimised
    // state has to be asked for before the thing it proves can be checked at all.
    say("opening the app lands on Explore",
      (await mini.$eval("body",e=>e.classList.contains("open")))===true);
    const vis=await mini.evaluate(()=>{
      const r=document.getElementById("panel").getBoundingClientRect();
      return {sheet:Math.round(r.height), map:Math.round(r.top), vh:innerHeight}; });
    say("  with the map still showing above it ("+vis.map+"px of "+vis.vh+")",
      vis.map>=vis.vh*0.2 && vis.sheet>=vis.vh*0.55);
    await lower(mini); await settle(mini);
    say("  and one pull puts it back to a peek",
      (await mini.$eval("body",e=>e.classList.contains("open")))===false);
    say("  and nothing is left of Start here",
      (await mini.$$(".sect-feat, .featpick, .shuf, [data-shuffle]")).length===0);
    await mini.close(); }

  // ---- 5: the full About, still a pushed page ----
  // The section carries the short version. The full one, with the sources, the colophon
  // and the data link, is still a pushed page rather than unrolled in place, where
  // opening it laid text out below the fold and the tap looked like it had done nothing.
  const abRow=await p.evaluate(()=>({
    inside:!!document.querySelector('.sect-about [data-page="about"]'),
    anyOpenText:!!document.querySelector(".ppage .abouthd")}));
  say("the full About is a page behind the section, not laid out on the panel",
    abRow.inside);
  say("  and its text is not in the panel until you ask", abRow.anyOpenText===false);
  const abMore=await p.evaluate(()=>{
    const r=document.querySelector('.sect-about [data-page="about"]');
    return {exists:!!r, label:r?(r.querySelector(".lrlbl")||{}).textContent:"",
      tap:r?Math.round(r.getBoundingClientRect().height):0}; });
  say("opening it offers the rest ("+abMore.label+")",
    abMore.exists && /where it/i.test(abMore.label));
  say("  tap target "+abMore.tap+"px", abMore.tap>=44);
  await p.click('.sect-about [data-page="about"]'); await onPage(p,"about");
  const ab=await p.evaluate(()=>{
    const pg=document.querySelector('.ppage[data-p="about"]'), b=document.getElementById("panelBody");
    return {up:!!pg&&!pg.hidden, title:(pg.querySelector(".bigttl .mn")||{}).textContent,
      top:Math.round(pg.getBoundingClientRect().top-b.getBoundingClientRect().top),
      scroll:b.scrollTop, stats:(pg.querySelector(".stats")||{}).textContent||""}; });
  // the page is "About this map", the same words the section that opens it uses: the old
  // title repeated the app's own tagline back at you and wrapped to two lines doing it
  say("tapping it pushes the page", ab.up && ab.title==="About Music Atlas");
  // the claims the section used to make in place are the page's job now: what the map is,
  // how styles connect, what a playlist is, and under its own heading, where it came from.
  // Not fenced to one continent either: Reggae, Dub, Ska, Jungle, Grime, Krautrock, Bossa
  // Nova, Highlife, Afrobeat, Gqom, Cumbia, Soca, Son Cubano and Italo Disco were all on
  // the map when that claim was first written, and the lines crossing water is the point.
  const abTx=await p.$eval('.ppage[data-p="about"]',e=>e.textContent);
  say("  saying what the map is, how styles connect, and what a playlist is",
    /\bstyles\b/.test(abTx) && /grew out of/.test(abTx) && /playlist/.test(abTx));
  say("  and where it comes from", /Where it comes from/i.test(abTx)
    && /compiled by hand/i.test(abTx));
  say("  without narrowing it to one continent", !/North America/i.test(abTx));
  say("  landing at the top rather than past the fold ("+ab.top+"px, scroll "+ab.scroll+")",
    ab.scroll===0 && ab.top<=80);
  note("  stats line inside", ab.stats);

  // the last block used to sit flush against the panel's bottom edge
  const tail=await p.evaluate(()=>{
    const b=document.getElementById("panelBody");
    b.scrollTop=b.scrollHeight;
    const last=b.lastElementChild.lastElementChild||b.lastElementChild;
    return Math.round(b.getBoundingClientRect().bottom-last.getBoundingClientRect().bottom);
  });
  say("air below the last block ("+tail+"px)", tail>=12);
  await p.click("#panelBack"); await onPage(p,"root");
  await p.evaluate(()=>{document.getElementById("panelBody").scrollTop=0;});
  say("back returns to Explore",
    (await p.$eval('.ppage[data-p="root"] .bigttl .mn',e=>e.textContent))==="Music Atlas");
  note("families stated once", (await p.$eval("#panelBody",e=>e.textContent)).split("families").length-1);

  // ---- 6: the heading is the way to the full set ----
  // the count that used to sit beside it went when the heading became a control: the
  // title, a count and a chevron do not fit a phone, and the page itself says how many.
  // "See all" came back in its place, because a chevron alone never said what it opened.
  say("the collections heading opens the set", await p.$eval(".sect-modes .secthead",
    e=>e.tagName==="BUTTON" && e.dataset.page==="modes" && !e.querySelector(".sectaside")));
  // The chevron sits on the end of the title, "Collections >", rather than out on the
  // far right with "See all" in front of it: one mark, where the eye already is.
  say("  with its chevron on the end of the title", await p.$eval(".sect-modes .secthead",h=>{
    const t=h.querySelector(".secttl").getBoundingClientRect();
    const cv=h.querySelector(".sectcv svg").getBoundingClientRect();
    return Math.abs((t.top+t.bottom)/2-(cv.top+cv.bottom)/2)<8 && cv.left>=t.right-1 && cv.left-t.right<14;}));
  // the line under it is part of the same control, not a dead strip between two taps
  say("  and its line is inside the same button", await p.$eval(".sect-modes .secthead",h=>{
    const l=h.querySelector(".sectlede"), r=h.getBoundingClientRect(), t=h.querySelector(".secttl").getBoundingClientRect();
    return !!l && l.textContent==="Find music for the moment." && r.height>=44
      && l.getBoundingClientRect().top-t.bottom<8;}));
  say("  and no See all anywhere on the panel",
    (await p.$$("#panelBody .seeall")).length===0 && !/see all/i.test(await p.$eval("#panelBody",e=>e.innerText)));

  // ---- how early the collections come ----
  // The panel is four sections rather than a list, a row of covers and a colophon, and
  // the point of the order is that the covers are in reach without a hunt.
  // on a page that has not had the fold opened: this one has, from the About check above
  const rp2=await fresh(b,M);
  await raise(rp2); await opened(rp2);
  const reach=await rp2.$eval("#panelBody",e=>{
    const a=e.querySelector(".ovcard").getBoundingClientRect();
    const m=e.querySelector(".sect-modes").getBoundingClientRect();
    return {top:Math.round(m.top-a.top+e.scrollTop), view:e.clientHeight,
      total:e.scrollHeight};});
  note("collections start at", reach.top+"px of "+reach.total);
  say("the collections are within a screen of the top ("+reach.top+"px, "
    + reach.view+"px of panel)", reach.top<=reach.view);
  await rp2.close();
  await p.screenshot({path:__dirname+"/screens/r-m-root.png"});
  // the lane bands are family-coloured at two opacities; the rhythm only survives while
  // every low row stays darker than every high row, whichever families sit next to each other
  const bands=await p.evaluate(()=>{
    const lum=c=>{const s=c.map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});
      return .2126*s[0]+.7152*s[1]+.0722*s[2];};
    const px=el=>{const cs=getComputedStyle(el); const m=cs.fill.match(/[\d.]+/g).map(Number);
      const a=parseFloat(cs.fillOpacity), bg=[15,15,17];
      return lum(m.slice(0,3).map((v,i)=>bg[i]+(v-bg[i])*a));};
    const r=[...document.querySelectorAll("#chart .band")];
    const hi=r.filter(x=>!x.classList.contains("b2")).map(px);
    const lo=r.filter(x=>x.classList.contains("b2")).map(px);
    return {n:r.length, hiMin:Math.min(...hi), loMax:Math.max(...lo),
      inks:[...new Set(r.map(x=>getComputedStyle(x).fill))],
      inline:r.filter(x=>/fill/.test(x.getAttribute("style")||"")).length,
      // the family colour belongs on the dot on every style. The lane column is in the
      // map's own ink: two greys alternating like the bands, and no count beside the name.
      laneFills:new Set([...document.querySelectorAll(".lane.c")].map(x=>getComputedStyle(x).backgroundColor)).size,
      laneRails:[...document.querySelectorAll(".lane.c")].filter(x=>/inset 3px/.test(getComputedStyle(x).boxShadow)||/rgb\(\d+, \d+, \d+\) 3px/.test(getComputedStyle(x).boxShadow)).length,
      counts:document.querySelectorAll(".lane .cnt").length,
      dotHues:new Set([...document.querySelectorAll("#chart .n")]
        .map(x=>getComputedStyle(x).getPropertyValue("--c").trim())).size};
  });
  say("every lane is banded ("+bands.n+")", bands.n===nFams);
  say("low rows all darker than high rows", bands.loMax < bands.hiMin);
  say("  in one neutral ink, not eighteen family ones ("+bands.inks.length+")",
    bands.inks.length===1 && bands.inline===0 ? true : bands.inks.join(", "));
  say("  the dots keep the family colour ("+bands.dotHues+")", bands.dotHues===nFams);
  say("  and the lane column is monochrome: "+bands.laneFills+" greys, no rail, no count",
    bands.laneFills<=2 && bands.laneRails===0 && bands.counts===0);
  say("no mobile errors", p._errs.filter(x=>!/Failed to load/.test(x)).length===0);

  const d=await fresh(b,Dk);
  await d.screenshot({path:__dirname+"/screens/r-d-root.png"});
  say("no desktop errors", d._errs.filter(x=>!/Failed to load/.test(x)).length===0);

  // ---- one mark, one meaning ----
  // Fill used to say "before 1950" left of the divider and "has a playlist" right of
  // it, so the same visual property meant two different things depending on where you
  // were on the x-axis. Era is already carried by position and by the italic label.
  const marks=await d.evaluate(()=>{
    const of=g=>{ if(!g) return null; const c=g.querySelector("circle"), cs=getComputedStyle(c);
      return {fill:cs.fill, stroke:cs.stroke, tri:!!g.querySelector(".ply")}; };
    const same=(a,b)=>a&&b&&a.fill===b.fill&&a.stroke===b.stroke&&a.tri===b.tri;
    return {
      rings:[...document.querySelectorAll("#chart .n circle")]
              .filter(c=>parseFloat(getComputedStyle(c).strokeWidth)>=2).length,
      playMatches: same(of(document.querySelector(".n.root.has")),
                        of(document.querySelector(".n:not(.root).has"))),
      // fill is the family colour, so the other one is from the same family where there is
      // one; when every playlist-less style left is in another family, outline and mark only
      plainMatches: (()=>{ const r=document.querySelector(".n.root:not(.has)"); if(!r) return true;
        const c=r.style.getPropertyValue("--c"), all=[...document.querySelectorAll(".n:not(.root):not(.has)")];
        const k=all.find(g=>g.style.getPropertyValue("--c")===c), a=of(r), o=of(k||all[0]);
        return k ? same(a,o) : !!o && a.stroke===o.stroke && a.tri===o.tri; })(),
      rootsItalic: getComputedStyle(document.querySelector(".n.root text:not(.halo)")).fontStyle==="italic"
    };});
  say("no hollow rings left on the map ("+marks.rings+")", marks.rings===0);
  say("a pre-1950 style with a playlist is marked like any other", marks.playMatches);
  say("and one without is marked like any other", marks.plainMatches);
  say("era is still carried by the italic label", marks.rootsItalic);

  // ---- the map fills a wide window ----
  // The year scale is a fixed number of pixels per year, so past a certain width it ran
  // out before the canvas did and left dead space to the right of the last year. Both
  // ends are checked: it must fill when there is room, and must still overflow and
  // scroll when there is not, or the fix would be shrinking the map on normal screens.
  const span=async q=>q.evaluate(()=>{
    const sc=document.getElementById("scroller"), ch=document.getElementById("chart");
    return {sc:sc.clientWidth, chart:Math.round(ch.getBoundingClientRect().width)};});
  for(const w of [2560,3440]){
    const wide=await fresh(b,{width:w,height:1000});
    const m=await span(wide);
    const gap=m.sc-m.chart;
    say("at "+w+"px the map reaches the edge (chart "+m.chart+" vs "+m.sc+")", gap<=8);
    say("  and no errors there", wide._errs.filter(x=>!/Failed to load/.test(x)).length===0);
    await wide.close();
  }
  const narrow=await fresh(b,{width:1440,height:1000});
  const nm=await span(narrow);
  say("at 1440px it still overflows and scrolls ("+nm.chart+" vs "+nm.sc+")", nm.chart>nm.sc);
  await narrow.close();

  await b.close();
})();
