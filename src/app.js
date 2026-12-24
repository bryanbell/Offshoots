(function(){
const FAM = {}; FAMS.forEach((f,i)=>FAM[f[0]]={key:f[0],name:f[1],h:f[2],short:f[3]||f[1],i,
  c:(typeof FAMMAP!=="undefined"&&FAMMAP[f[0]])||`hsl(${f[2]} 72% 64%)`});
const nodes = DATA.map(d=>({id:d[0],name:d[1],year:d[2],fam:d[3],parents:d[4]?d[4].split(" "):[],note:d[5]||"",disp:d[6]||String(d[2]),children:[],artists:(typeof ART!=="undefined"&&ART[d[0]])||[],sources:d[7]||[],done:(typeof PLAY!=="undefined"&&!!PLAY[d[0]])}));
// ROSTER and SONGS are the bulk of the page and only search and the artist panel read
// them, so build.js ships them (with ACTIVE, ROLE, COVERART and PHOTO) as inert JSON the
// page parses on first use rather than as script it parses before the map can draw. Each
// node's roster, songs and search strings are worked out the first time something asks
// and kept; until then the tables cost nothing. (The names still resolve: build.js gives
// each one a getter on globalThis, so ROSTER[id] reads the same as it always did.)
const lazy=(n,k,make)=>Object.defineProperty(n,k,{configurable:true,enumerable:true,
  get(){ const v=make(n); Object.defineProperty(n,k,{value:v,writable:true,enumerable:true}); return v; }});
nodes.forEach(n=>{
  lazy(n,"roster",n=>(typeof ROSTER!=="undefined"&&ROSTER[n.id])||[]);
  lazy(n,"songs",n=>(typeof SONGS!=="undefined"&&SONGS[n.id])||[]);
  lazy(n,"search",n=>(n.note+" "+n.artists.join(" ")+" "+n.roster.join(" ")).toLowerCase());
  lazy(n,"songsearch",n=>n.songs.join(" | ").toLowerCase());
});
// Apple Music artist links: start as a search URL, upgrade to the artist page once the iTunes Search API resolves an ID (cached).
let AMID={}; try{ AMID=JSON.parse(localStorage.getItem("amid")||"{}") }catch(e){}
// On Apple devices use the music:// scheme so the Music app opens directly (no browser tab / in-app browser pane).
const APPLE=/Mac|iPhone|iPad|iPod/.test(navigator.platform||"")||/Mac|iPhone|iPad/.test(navigator.userAgent||"");
const amScheme = "https://"; // music:// is swallowed by in-app web views; https universal links hand off to the Music app
const amHref = name=> AMID[name] ? `${amScheme}music.apple.com/us/artist/${AMID[name]}` : `${amScheme}music.apple.com/us/search?term=${encodeURIComponent(name)}`;
function wikiTitle(n,u){ const m=u.match(/\/wiki\/([^?#]+)$/); if(m && !/^Special:/.test(m[1])){ try{ return decodeURIComponent(m[1]).replace(/_/g," ") }catch(e){} } return n.name; }
// Wikipedia: the article recorded as a source when there is one, otherwise a "go to article" search on the style name
function wikiTxt(n){ return wiki(n).replace("class=\"wk\"","class=\"wk txt\"").replace(/<svg[\s\S]*?<\/svg>/,"").replace(/<\/?span>/g,""); }
function wikiUrl(n){
  return (n.sources||[]).find(s=>/wikipedia\.org\/wiki\//.test(s))
    || "https://en.wikipedia.org/wiki/Special:Search?go=Go&search="+encodeURIComponent(n.name.split("/")[0].replace(/\([^)]*\)/g,"").trim());
}
function wiki(n){
  const u=wikiUrl(n);
  return `<a class="wk" href="${esc(u)}" target="_blank" rel="noopener" title="Read about ${esc(n.name)} on Wikipedia"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 3.2A6.3 6.3 0 0 1 8 4.4a6.3 6.3 0 0 1 5.5-1.2v8.6A6.3 6.3 0 0 0 8 13a6.3 6.3 0 0 0-5.5-1.2z"/><path d="M8 4.4V13"/></svg><span>Learn more on Wikipedia</span></a>`;
}
// Emily's own Apple Music class playlists, keyed by style id (paths are relative to music.apple.com)
// cover art, if assets/style-cover-art/<id>.jpg is sitting next to the page; missing files remove themselves
// every image lives under assets/, one folder per kind (see README)
const ART_DIR="assets/style-cover-art/", STYLE_DIR="assets/style-previews/", XPLAY_DIR="assets/crossplay-cover-art/", ART_EXT=".jpg";
// On the live site the playlist covers go through Netlify's image CDN, which resizes
// the 640px, ~95 KB JPEG to the width a panel actually shows and hands back WebP or
// AVIF to a browser that takes it: a quarter of the bytes for the same picture. Anywhere
// else (a file:// test, a mailed copy, another host) the file is used as it is. A cover
// the CDN cannot produce falls back to the file too: see the error handler on panelBody.
const CDN = /(^|\.)(musicatlas\.us|netlify\.app)$/.test(location.hostname);
const COVER_W = 480;   // 200px panel cover at 2x and a 112px row cover at 3x both fit
const artURL = (path,w) => CDN ? `/.netlify/images?url=/${path}&w=${w||COVER_W}&q=75` : path;
// two letters for a style with no art file, so the row keeps its shape
function initials(name){
  const w=String(name||"").split(/[^A-Za-z0-9]+/).filter(Boolean);
  if(!w.length) return "?";
  return (w.length>1 ? w[0][0]+w[1][0] : w[0].slice(0,2)).toUpperCase();
}
// bare:true asks for the version of the artwork with no lettering on it, for the places
// where the row already prints the name an inch away. Falls back to the titled art, and
// that falls back to the family-colour tile, so a style with neither still has a square.
// small:true is for the 34px circles (search results, the Connections rows). Those ask
// the CDN for 96px rather than 480, decode in step with the paint and load at once. As
// async-decoded 480px images, Safari drew every circle in the results blank for a frame
// each time a hover repainted the list, which read as the whole list blinking.
const SMALL_W = 96;
const cover = (id,n,bare,small) => {
  const f = (typeof COVER!=="undefined" && COVER[id]) || id;   // COVER maps a style to its file name; otherwise the id is the file name
  const s = bare && typeof STYLEART!=="undefined" && STYLEART[id];
  const node = n || byId[id];
  const c = node ? FAM[node.fam].c : "";
  const ini = initials(node?node.name:id);
  const raw = s ? `${STYLE_DIR}${encodeURIComponent(s)}${ART_EXT}`
                : `${ART_DIR}${encodeURIComponent(f)}${ART_EXT}`;
  const src = artURL(raw, small?SMALL_W:0);
  const how = small ? `loading="eager" decoding="sync"` : `loading="lazy" decoding="async"`;
  return `<img class="pcov" src="${src}" alt="" ${how}${CDN?` data-raw="${raw}"`:""} data-c="${esc(c)}" data-ini="${esc(ini)}">`;
};
// cover plus a playlist title say what the section is; a heading on top of that is noise
function playLabel(n){
  const t=(typeof PTITLE!=="undefined"&&PTITLE[n.id])||"";
  const c=(typeof COVER!=="undefined"&&COVER[n.id])||"";
  if(t&&c) return "";
  return t ? "Start by listening to" : "Start with this playlist";
}
// The collection rows' Listen pill is two glyphs, no word: headphones for the act and an
// up-right arrow for leaving the app. The word stays as its accessible name and title.
const HEADPH="<svg class=\"hp\" viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M201.89,54.66A103.43,103.43,0,0,0,128.79,24H128A104,104,0,0,0,24,128v56a24,24,0,0,0,24,24H64a24,24,0,0,0,24-24V144a24,24,0,0,0-24-24H40.36A88.12,88.12,0,0,1,190.54,65.93,87.39,87.39,0,0,1,215.65,120H192a24,24,0,0,0-24,24v40a24,24,0,0,0,24,24h16a24,24,0,0,0,24-24V128A103.41,103.41,0,0,0,201.89,54.66ZM64,136a8,8,0,0,1,8,8v40a8,8,0,0,1-8,8H48a8,8,0,0,1-8-8V136Zm152,48a8,8,0,0,1-8,8H192a8,8,0,0,1-8-8V144a8,8,0,0,1,8-8h24Z\"/></svg>";
const UPRIGHT="<svg class=\"ur\" viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M200,64V168a8,8,0,0,1-16,0V83.31L69.66,197.66a8,8,0,0,1-11.32-11.32L172.69,72H88a8,8,0,0,1,0-16H192A8,8,0,0,1,200,64Z\"/></svg>";
const OPENGO="<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M224,104a8,8,0,0,1-16,0V59.32l-66.33,66.34a8,8,0,0,1-11.32-11.32L196.68,48H152a8,8,0,0,1,0-16h64a8,8,0,0,1,8,8Zm-40,24a8,8,0,0,0-8,8v72H48V80h72a8,8,0,0,0,0-16H48A16,16,0,0,0,32,80V208a16,16,0,0,0,16,16H176a16,16,0,0,0,16-16V136A8,8,0,0,0,184,128Z\"/></svg>";
// one row: art left, labels middle, play button right. paintPlay() repoints it at the
// selected service, or marks it unavailable while keeping the row in place.
function plist(n){
  const ap=(typeof PLAY!=="undefined"&&PLAY[n.id])||"";
  const sp=(typeof SPLAY!=="undefined"&&SPLAY[n.id])||"";
  const qb=qbOf(n.id), yt=ytOf(n.id);
  if(!ap && !sp && !qb && !yt) return "";
  const t=(typeof PTITLE!=="undefined"&&PTITLE[n.id])||n.name;
  return `<a class="plrow pl" target="_blank" rel="noopener"`
    + ` data-ap="${ap?esc("https://music.apple.com"+ap):""}" data-spid="${esc(sp)}" data-qb="${esc(qb)}" data-yt="${esc(yt)}" data-style="${esc(n.name)}">`
    + cover(n.id,n)
    // the arrow used to be a disc at the right-hand end, taking width the long playlist
    // titles needed. It sits at the end of the service line instead, where it still says
    // the row leaves the page.
    + `<span class="pltx"><b class="plttl">${esc(t)}</b>`
    + `<span class="plline"><span class="plsvc"></span><span class="plgo">${OPENGO}</span></span></span></a>`;
}
// ---------- playlists that span styles ----------
// Same row as a style's own playlist, so the two read as one list, with a line saying
// where else it goes: a run that crosses the map is worth following precisely because it
// does not belong to the style you found it on, and the row has to say so or it reads as
// a second, oddly-named playlist for this style.
const xplayFor = id => (typeof XPLAY!=="undefined" ? XPLAY : [])
  .filter(x=>x.styles && x.styles.indexOf(id)>=0);
function xrow(x,id){
  // every other style it draws from, named, longest list trimmed to keep the row a row
  const others=x.styles.filter(s=>s!==id && byId[s]).map(s=>byId[s].name);
  // one line, so two names and a count: three names ran past the end on a phone and the
  // ellipsis ate the count, which is the part that says how far the run reaches
  const span = others.length
    ? (others.length>2 ? others.slice(0,2).join(", ")+" and "+(others.length-2)+" more"
                       : others.join(" and "))
    : "";
  const ini=initials(x.title);
  // art only when there is a file to ask for. The <img> fallback exists for a file that
  // goes missing, and it shows a torn icon and spends two requests getting there; a
  // playlist with no art yet should just open on the tile.
  const art = x.art
    ? `<img class="pcov" src="${XPLAY_DIR}${encodeURIComponent(x.id)}${ART_EXT}" alt=""`
      + ` loading="lazy" decoding="async" data-c="${esc(x.c||"")}" data-ini="${esc(ini)}">`
    : `<span class="pcov pcovph" aria-hidden="true"${x.c?` style="--c:${esc(x.c)}"`:""}>`
      + `<b>${esc(ini)}</b></span>`;
  return `<a class="plrow pl xplay" target="_blank" rel="noopener"`
    + ` data-ap="${x.ap?esc("https://music.apple.com"+x.ap):""}" data-spid="${esc(x.sp||"")}" data-qb="${esc(qbPlay(x.qb||""))}" data-yt="${esc(ytPlay(x.yt||""))}"`
    + ` data-style="${esc(x.title)}">`
    + art
    + `<span class="pltx"><b class="plttl">${esc(x.title)}</b>`
    + (x.note?`<span class="plnote">${esc(x.note)}</span>`:"")
    + (span?`<span class="plspan">Also on ${esc(span)}</span>`:"")
    + `<span class="plline"><span class="plsvc"></span><span class="plgo">${OPENGO}</span></span></span></a>`;
}
function paintPlay(){
  document.querySelectorAll("#panelBody a.plrow, #panelBody a.plbtn, #panelBody a.xopen, #panelBody a.trkbtn, #panelBody a.pklis").forEach(a=>{
    const ap=a.dataset.ap||"", sp=a.dataset.spid||"", qb=a.dataset.qb||"", yt=a.dataset.yt||"", nm=a.dataset.style||"";
    const lbl=a.querySelector(".plsvc"); if(!lbl) return;
    const track=a.classList.contains("trkbtn");
    const url = SVC==="spotify" ? (sp?(track?sp:"https://open.spotify.com/playlist/"+sp):"")
      : SVC==="qobuz" ? qb
      : SVC==="youtube" ? yt
      : SVC==="apple" ? ap : "";
    if(url){
      a.classList.remove("off"); a.removeAttribute("aria-disabled");
      // rebuilt rather than toggled, so anything else the row is has to be carried over:
      // a cross-style row lost its own class here and went back to looking like the
      // style's own playlist
      const base=a.classList.contains("trkbtn")?"trkbtn"
        : a.classList.contains("plbtn")?"plbtn"
        : a.classList.contains("xopen")?"xopen"
        : a.classList.contains("pklis")?"pklis"
        : "plrow"+(a.classList.contains("xplay")?" xplay":"");
      // "pl" is Apple's, which the Mac link handler rewrites to music:; a Qobuz playlist
      // gets its own class so it opens on the web, the way Qobuz artist links already do
      // YouTube Music likewise: no app scheme to hand it to, so it gets its own class too
      a.className=base+" "+(SVC==="spotify"?"sp":SVC==="qobuz"?"qb":SVC==="youtube"?"yt":"pl");
      a.href=url; if(SVC==="spotify") a.dataset.sp=sp; else delete a.dataset.sp;
      a.hidden=false;
      // the button says where it is going; a row says what it is; a short one says only
      // the act and leaves the destination to its title and accessible name
      const short="short" in a.dataset;
      lbl.textContent=short ? (a.dataset.lbl||"Listen") : (a.dataset.lbl||"Playlist on")+" "+svcName();
      a.title=track ? "Open "+nm+" in "+svcName()
        : "Open the "+nm+" playlist in "+svcName();
      if(short) a.setAttribute("aria-label",a.title);
    } else {
      // the row stays so the section keeps its shape; it just can't be played here yet
      const base2=a.classList.contains("trkbtn")?"trkbtn"
        : a.classList.contains("plbtn")?"plbtn"
        : a.classList.contains("xopen")?"xopen"
        : a.classList.contains("pklis")?"pklis"
        : "plrow"+(a.classList.contains("xplay")?" xplay":"");
      a.className=base2+" off";
      // a pill with nowhere to go comes off the row rather than saying so forty times
      // down a list; the row itself still opens the style, where the full line is said
      if(base2==="pklis") a.hidden=true;
      a.removeAttribute("href"); delete a.dataset.sp;
      a.setAttribute("aria-disabled","true");
      lbl.textContent="Not on "+svcName()+" yet";
      a.title=track ? nm+" is not on "+svcName()+" yet"
        : "No "+svcName()+" playlist for "+nm+" yet";
    }
  });
}
const SPK=`<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6.2H2.2v3.6H4L7.2 12V4z"/><path d="M9.8 6a2.6 2.6 0 0 1 0 4"/><path d="M11.8 4.2a5 5 0 0 1 0 7.6"/></svg>`;
const BRAND={apple:"#fa233b",spotify:"#1db954",qobuz:"#0070ef",youtube:"#ff0033"};
let SVC="apple"; try{ SVC=localStorage.getItem("svc")||"apple" }catch(e){}
const spHref = name=>`https://open.spotify.com/search/${encodeURIComponent(name)}`;
const qbHref = name=>`https://www.qobuz.com/us-en/search?q=${encodeURIComponent(name)}`;
// Qobuz playlists, when there are any: QPLAY in data.js holds a playlist id or a full URL
// per style, the way SPLAY holds Spotify's. Empty today, so every Qobuz playlist button
// says "Not on Qobuz yet" and the picker says so up front; filling the table is the whole
// job, nothing here needs changing when it is.
const qbPlay = v=> !v ? "" : /^https?:\/\//.test(v) ? v : "https://open.qobuz.com/playlist/"+v;
const qbOf = id=> qbPlay((typeof QPLAY!=="undefined"&&QPLAY[id])||"");
const QOBUZ_PLAYLISTS = typeof QPLAY!=="undefined" && Object.keys(QPLAY).length>0;
// YouTube Music, the same way: YPLAY holds a playlist id (the list= value, PL… or OLAK5uy_…)
// or a full https URL per style. Empty until the playlists exist; the picker says so.
const ytHref = name=>`https://music.youtube.com/search?q=${encodeURIComponent(name)}`;
const ytPlay = v=> !v ? "" : /^https?:\/\//.test(v) ? v : "https://music.youtube.com/playlist?list="+encodeURIComponent(v);
const ytOf = id=> ytPlay((typeof YPLAY!=="undefined"&&YPLAY[id])||"");
const YT_PLAYLISTS = typeof YPLAY!=="undefined" && Object.keys(YPLAY).length>0;
const svcHref = name=> SVC==="spotify" ? spHref(name) : SVC==="qobuz" ? qbHref(name) : SVC==="youtube" ? ytHref(name) : amHref(name);
const svcName = ()=> SVC==="spotify" ? "Spotify" : SVC==="qobuz" ? "Qobuz" : SVC==="youtube" ? "YouTube Music" : "Apple Music";
// Phosphor, MIT, like every other icon here. One symbol per kind of act, so a row of artists reads at a glance:
// who sings, who plays, who is a whole band, who makes it in a room on their own.
const ROLEICON={"band":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M244.8,150.4a8,8,0,0,1-11.2-1.6A51.6,51.6,0,0,0,192,128a8,8,0,0,1-7.37-4.89,8,8,0,0,1,0-6.22A8,8,0,0,1,192,112a24,24,0,1,0-23.24-30,8,8,0,1,1-15.5-4A40,40,0,1,1,219,117.51a67.94,67.94,0,0,1,27.43,21.68A8,8,0,0,1,244.8,150.4ZM190.92,212a8,8,0,1,1-13.84,8,57,57,0,0,0-98.16,0,8,8,0,1,1-13.84-8,72.06,72.06,0,0,1,33.74-29.92,48,48,0,1,1,58.36,0A72.06,72.06,0,0,1,190.92,212ZM128,176a32,32,0,1,0-32-32A32,32,0,0,0,128,176ZM72,120a8,8,0,0,0-8-8A24,24,0,1,1,87.24,82a8,8,0,1,0,15.5-4A40,40,0,1,0,37,117.51,67.94,67.94,0,0,0,9.6,139.19a8,8,0,1,0,12.8,9.61A51.6,51.6,0,0,1,64,128,8,8,0,0,0,72,120Z\"/></svg>","voice":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M168,16A72.07,72.07,0,0,0,96,88a73.29,73.29,0,0,0,.63,9.42L27.12,192.22A15.93,15.93,0,0,0,28.71,213L43,227.29a15.93,15.93,0,0,0,20.78,1.59l94.81-69.53A73.29,73.29,0,0,0,168,160a72,72,0,1,0,0-144Zm56,72a55.72,55.72,0,0,1-11.16,33.52L134.49,43.16A56,56,0,0,1,224,88ZM54.32,216,40,201.68,102.14,117A72.37,72.37,0,0,0,139,153.86ZM112,88a55.67,55.67,0,0,1,11.16-33.51l78.34,78.34A56,56,0,0,1,112,88Zm-2.35,58.34a8,8,0,0,1,0,11.31l-8,8a8,8,0,1,1-11.31-11.31l8-8A8,8,0,0,1,109.67,146.33Z\"/></svg>","mc":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M128,176a48.05,48.05,0,0,0,48-48V64a48,48,0,0,0-96,0v64A48.05,48.05,0,0,0,128,176ZM96,64a32,32,0,0,1,64,0v64a32,32,0,0,1-64,0Zm40,143.6V240a8,8,0,0,1-16,0V207.6A80.11,80.11,0,0,1,48,128a8,8,0,0,1,16,0,64,64,0,0,0,128,0,8,8,0,0,1,16,0A80.11,80.11,0,0,1,136,207.6Z\"/></svg>","guitar":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M249.66,46.34l-40-40a8,8,0,0,0-11.31,11.32L200.69,20,140.52,80.16C117.73,68.3,92.21,69.29,76.75,84.74a42.27,42.27,0,0,0-9.39,14.37A8.24,8.24,0,0,1,59.81,104c-14.59.49-27.26,5.72-36.65,15.11C11.08,131.22,6,148.6,8.74,168.07,11.4,186.7,21.07,205.15,36,220s33.34,24.56,52,27.22A71.13,71.13,0,0,0,98.1,248c15.32,0,28.83-5.23,38.76-15.16,9.39-9.39,14.62-22.06,15.11-36.65a8.24,8.24,0,0,1,4.92-7.55,42.12,42.12,0,0,0,14.37-9.39c15.45-15.46,16.44-41,4.58-63.77L236,55.31l2.34,2.34a8,8,0,1,0,11.32-11.31ZM160,167.93a26.12,26.12,0,0,1-8.95,5.83,24.24,24.24,0,0,0-15,21.89c-.36,10.46-4,19.41-10.43,25.88-8.44,8.43-21,11.95-35.36,9.89C75,229.25,59.73,221.19,47.27,208.73S26.75,181,24.58,165.81c-2-14.37,1.46-26.92,9.89-35.36C40.94,124,49.89,120.37,60.35,120h0a24.22,24.22,0,0,0,21.89-15,26.12,26.12,0,0,1,5.83-9c5.49-5.49,13-8.13,21.38-8.13a49.38,49.38,0,0,1,19.13,4.19L108.5,112.19a32,32,0,1,0,35.31,35.31l20.08-20.08C170.41,142.71,169.47,158.41,160,167.93Zm-10.4-61.48a72.9,72.9,0,0,1,5.93,6.75l-15.42,15.42a32.22,32.22,0,0,0-12.68-12.68l15.42-15.43A73,73,0,0,1,149.55,106.45ZM112,128a16,16,0,0,1,16,16h0a16,16,0,1,1-16-16Zm48.85-32.85a86.94,86.94,0,0,0-6.68-6L176,67.31,188.69,80l-21.83,21.82A86.94,86.94,0,0,0,160.86,95.14ZM200,68.68,187.32,56,212,31.31,224.69,44ZM93.66,194.33a8,8,0,0,1-11.31,11.32l-32-32a8,8,0,0,1,11.32-11.31Z\"/></svg>","keys":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M208,32H48A16,16,0,0,0,32,48V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32ZM80,48h24v88H80Zm32,104a8,8,0,0,0,8-8V48h16v96a8,8,0,0,0,8,8h8v56H104V152Zm40-16V48h24v88ZM48,48H64v96a8,8,0,0,0,8,8H88v56H48ZM208,208H168V152h16a8,8,0,0,0,8-8V48h16V208Z\"/></svg>","player":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M212.92,17.69a8,8,0,0,0-6.86-1.45l-128,32A8,8,0,0,0,72,56V166.08A36,36,0,1,0,88,196V110.25l112-28v51.83A36,36,0,1,0,216,164V24A8,8,0,0,0,212.92,17.69ZM52,216a20,20,0,1,1,20-20A20,20,0,0,1,52,216ZM88,93.75V62.25l112-28v31.5ZM180,184a20,20,0,1,1,20-20A20,20,0,0,1,180,184Z\"/></svg>","dj":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm0,192a88,88,0,1,1,88-88A88.1,88.1,0,0,1,128,216Zm0-144a56.06,56.06,0,0,0-56,56,8,8,0,0,1-16,0,72.08,72.08,0,0,1,72-72,8,8,0,0,1,0,16Zm72,56a72.08,72.08,0,0,1-72,72,8,8,0,0,1,0-16,56.06,56.06,0,0,0,56-56,8,8,0,0,1,16,0Zm-40,0a32,32,0,1,0-32,32A32,32,0,0,0,160,128Zm-48,0a16,16,0,1,1,16,16A16,16,0,0,1,112,128Z\"/></svg>","studio":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M136,120v96a8,8,0,0,1-16,0V120a8,8,0,0,1,16,0Zm64,72a8,8,0,0,0-8,8v16a8,8,0,0,0,16,0V200A8,8,0,0,0,200,192Zm24-32H208V40a8,8,0,0,0-16,0V160H176a8,8,0,0,0,0,16h48a8,8,0,0,0,0-16ZM56,160a8,8,0,0,0-8,8v48a8,8,0,0,0,16,0V168A8,8,0,0,0,56,160Zm24-32H64V40a8,8,0,0,0-16,0v88H32a8,8,0,0,0,0,16H80a8,8,0,0,0,0-16Zm72-48H136V40a8,8,0,0,0-16,0V80H104a8,8,0,0,0,0,16h48a8,8,0,0,0,0-16Z\"/></svg>","none":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M210.3,56.34l-80-24A8,8,0,0,0,120,40V148.26A48,48,0,1,0,136,184V98.75l69.7,20.91A8,8,0,0,0,216,112V64A8,8,0,0,0,210.3,56.34ZM88,216a32,32,0,1,1,32-32A32,32,0,0,1,88,216ZM200,101.25l-64-19.2V50.75L200,70Z\"/></svg>"};
const PHOTO_DIR="assets/artists/", COVER_DIR="assets/album-covers/", FB_DIR="assets/artists/fallbacks/",
      MOOD_DIR="assets/collections/";
// Every collection has a picture of its own, named for the mode it belongs to. The glyph
// stays underneath, so one that fails to load uncovers the symbol it replaced instead of
// a torn icon, the way the portraits and the sleeves already behave.
// The comment above said this and the code did not do it: a glyph behind a broken <img>
// is a glyph behind the browser's torn-page icon, which is what a collection with no
// painting yet actually looked like. Taking the image out of the DOM on error is what
// uncovers the symbol.
// ?v= is a hash of the file the build saw (MOODV), so a repainted cover is a new address
const moodSrc = key => MOOD_DIR+encodeURIComponent(key)+".jpg"
  + (typeof MOODV!=="undefined" && MOODV[key] ? "?v="+MOODV[key] : "");
const moodArt = key => `<img src="${moodSrc(key)}"`
  + ` alt="" loading="lazy" decoding="async" onerror="this.remove()">`;
// ---------- a stand-in where there is no portrait and no record ----------
// 3,353 of the 4,850 acts the map names have neither a photo nor a sleeve, and the role
// glyph has been carrying all of them: eight symbols across three and a half thousand
// names, so a panel could show four circles wearing the same microphone. These are 144
// anonymous silhouettes, cream on transparent, drawn for exactly this.
//
// What picks one is the role table the app already keeps, not the artist's name or the
// style's genre. Where the table says nothing, the pool is the plain portraits: an
// unknown act is not a band until something says it is. A band's lineup is unknown here,
// so every band gets a four-person shape, which is an illustration of a group and not a
// headcount. None of these is a likeness and none of them claims to be.
const FBSEQ=(p,n)=>Array.from({length:n},(_,i)=>p+"-"+String(i+1).padStart(2,"0")+".png");
const FBPOOL={
  portrait:FBSEQ("solo",24), singer:FBSEQ("singer",24), keyboard:FBSEQ("keyboard",8),
  dj:FBSEQ("dj",8), quartet:FBSEQ("group-04",12),
  // the table says "guitar" and not which kind, so both pools are one pool
  guitar:FBSEQ("acoustic",12).concat(FBSEQ("electric",16))
};
// band is a group whose size nobody here knows; player and studio are people whose
// instrument nobody here knows; the rest map to what the table actually states
const FBROLE={band:"quartet", voice:"singer", mc:"singer", guitar:"guitar",
  keys:"keyboard", dj:"dj", player:"portrait", studio:"portrait", none:"portrait"};
// FNV-1a over the artist's name, which is this app's key for an artist everywhere else.
// Same name, same silhouette, in the circle row and in the list and across reloads.
function fbHash(s){ let h=2166136261;
  for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); }
  return h>>>0; }
// An override for any one artist, by name. Appending to a pool above would re-deal every
// assignment inside it, so anything that has to stay put is pinned here instead.
const FBFIX={};
function fbFile(name,role){
  if(FBFIX[name]) return FBFIX[name];
  const pool=FBPOOL[FBROLE[role]||"portrait"]||FBPOOL.portrait;
  return pool[fbHash(name)%pool.length];
}
const artRole = n => (typeof ROLE!=="undefined" && ROLE[n]) || "none";
// A portrait where there is one, the role glyph where there is not.
//
// 520 of the 2,218 key artists have a photo and the rest never will: a lot of them are
// too new or too underground for Wikimedia, and some are credits naming two acts. So the
// glyph is not a placeholder waiting to be replaced, it is the other half of the design,
// and a row has to read as deliberate whichever it draws.
//
// The image is lazy and decodes off the main thread, because a style panel can open
// fifteen of these at once. On a miss the <img> is left to its own error handling, the
// same way the playlist covers are: a broken portrait falls back to the glyph beneath it
// rather than a torn icon.
const photoOf = name => (typeof PHOTO!=="undefined" && PHOTO[name]) || "";
const coverOf = name => (typeof COVERART!=="undefined" && COVERART[name]) || "";
function artFace(name, cls){
  const f=photoOf(name), r=artRole(name);
  const fb=`<b class="facefb">${ROLEICON[r]||ROLEICON.none}</b>`;
  if(f) return `<i class="${cls} hasimg"><img src="${PHOTO_DIR}${encodeURIComponent(f)}.jpg"`
    + ` alt="" loading="lazy" decoding="async">${fb}</i>`;
  // no portrait: a record of theirs, drawn square so it does not pass for a face
  const c=coverOf(name);
  if(c) return `<i class="${cls} hasimg hascov"><img src="${COVER_DIR}${encodeURIComponent(c)}.jpg"`
    + ` alt="" loading="lazy" decoding="async">${fb}</i>`;
  // neither: a silhouette, cream on the family's own deep ground, which is the same
  // relationship the cover art has. It is drawn as an image rather than masked into the
  // panel's colour: a CSS mask from a file:// URL is refused by the browser while the
  // same file loads perfectly as an image, and this map is meant to work from a folder
  // on a disk as much as from a server. A broken one uncovers the glyph beneath it, the
  // same as a portrait, and there is nothing after it to fail in turn.
  // and no glyph under this one. The silhouette is cut out of its square, so a symbol
  // behind it shows through the gaps between a figure's arm and its body, and the row
  // ends up wearing both. A fallback that fails to load leaves the family's own ground,
  // which is quiet; it is the one image here that ships inside the app rather than being
  // fetched from anywhere, so it failing means the whole folder is missing.
  const g=fbFile(name,r);
  if(g) return `<i class="${cls} hasimg hasfb"><img src="${FB_DIR}${g}"`
    + ` alt="" loading="lazy" decoding="async"></i>`;
  return `<i class="${cls}">${ROLEICON[r]||ROLEICON.none}</i>`;
}
// a circle each, the way the ways in work on the overview: the symbol says what the act
// is and the colour goes with it, so eight kinds are eight colours down the row
const amCirc = name=>{
  const r=artRole(name);
  return `<a class="acirc r-${r}" href="${svcHref(name)}" data-name="${esc(name)}"`
    + ` target="_blank" rel="noopener" title="Open ${esc(name)} in ${svcName()}"`
    + ` aria-label="${esc(name)}, open in ${svcName()}">`
    + artFace(name,"aco")
    + `<span class="aclbl">${esc(name)}</span></a>`;
};
const am = name=>`<a class="am" href="${svcHref(name)}" data-name="${esc(name)}" target="_blank" rel="noopener" title="Open ${esc(name)} in ${svcName()}" aria-label="${esc(name)}, open in ${svcName()}"><span>${esc(name)}</span><i class="amgo" aria-hidden="true">${OPENGO}</i></a>`;
function setSvc(s){
  SVC=s; try{ localStorage.setItem("svc",s) }catch(e){}
  // every link that names an artist, not only the chip-shaped ones: the circles in the
  // row and the rows on the Key artists page carry data-name too, and a.am missed both,
  // so switching service left them pointing at the service you had just left
  document.querySelectorAll("a[data-name]").forEach(x=>{
    x.href=svcHref(x.dataset.name);
    x.title="Open "+x.dataset.name+" in "+svcName();
    if(x.hasAttribute("aria-label")) x.setAttribute("aria-label",x.dataset.name+", open in "+svcName());
  });
  document.querySelectorAll("[data-svc]").forEach(bt=>bt.setAttribute("aria-pressed",String(bt.dataset.svc===s)));
  document.querySelectorAll(".svc").forEach(el=>el.style.setProperty("--brand", BRAND[s]||"#0071e3"));
  paintPlay();
  if(s==="apple") amUpgrade();
  document.querySelectorAll(".svc .svctx").forEach(x=>{ x.textContent=svcName(); });
  // the label says which one is on, so it goes stale unless it is rewritten with the rest
  document.querySelectorAll("select.svcsel").forEach(x=>x.setAttribute("aria-label",
    SVCTIP+" Currently "+svcName()+"."));
}
// ---------- lazy Apple Music artist lookups ----------
// A queue, so a long list does not open 130 connections at once and earn a 403.
const amQ=[]; let amInFlight=0; const AMMAX=4;
function amPump(){
  while(amInFlight<AMMAX && amQ.length){
    const job=amQ.shift(); amInFlight++;
    job().catch(()=>{}).then(()=>{ amInFlight--; setTimeout(amPump,120); });
  }
}
function amPaint(a){
  const id=AMID[a.dataset.name];
  if(id && SVC==="apple") a.href=`${amScheme}music.apple.com/us/artist/${id}`;
}
const amSeen=new WeakSet();
const amObs = typeof IntersectionObserver==="function" ? new IntersectionObserver(es=>{
  for(const e of es){ if(!e.isIntersecting) continue; const a=e.target; amObs.unobserve(a); amQueue(a); }
},{rootMargin:"200px"}) : null;
function amQueue(a){
  const nm=a.dataset.name; if(!nm) return;
  if(AMID[nm]!==undefined){ amPaint(a); return; }
  amQ.push(()=>amResolve(nm).then(()=>amPaint(a))); amPump();
}
function amWatch(a){
  if(SVC!=="apple" || !a.dataset.name) return;
  if(AMID[a.dataset.name]!==undefined){ amPaint(a); return; }   // cached, nothing to wait for
  if(!amObs){ amQueue(a); return; }
  if(amSeen.has(a)) return;
  amSeen.add(a); amObs.observe(a);
}
const amPending=new Map();
function amResolve(name){
  if(AMID[name]!==undefined) return Promise.resolve(AMID[name]);
  if(amPending.has(name)) return amPending.get(name);
  const p=fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(name)}&entity=musicArtist&limit=5&country=US`).then(r=>r.json()).then(j=>{
    const rs=j.results||[]; const lc=name.toLowerCase();
    const hit=rs.find(r=>(r.artistName||"").toLowerCase()===lc)||rs.find(r=>(r.artistName||"").toLowerCase().replace(/^the /,"")===lc.replace(/^the /,""))||rs[0];
    AMID[name]=hit?hit.artistId:0; try{ localStorage.setItem("amid",JSON.stringify(AMID)) }catch(e){}
    return AMID[name];
  }).catch(()=>null).finally(()=>amPending.delete(name));
  amPending.set(name,p); return p;
}
// Both services open their web player when given an https link in a browser. Try the app's URL scheme first and
// fall back to the web link when nothing picks it up (e.g. inside the Claude desktop app's web view).
const MACOS=/Mac/.test(navigator.platform||"")&&!/iPhone|iPad|iPod/.test(navigator.userAgent||"")&&navigator.maxTouchPoints<2;
const APPLEOS=/Mac|iPhone|iPad|iPod/.test(navigator.platform||"")||/Mac|iPhone|iPad/.test(navigator.userAgent||"");
function deepFor(a){
  if(SVC==="qobuz"||SVC==="youtube") return a.href; // no documented URL scheme for either; stay on the web
  if(SVC==="spotify") return "spotify:search:"+encodeURIComponent(a.dataset.name||"");
  return a.href.replace(/^https:/,"music:");
}
function openArtist(name){
  const url=svcHref(name);
  const deep = SVC==="spotify" ? "spotify:search:"+encodeURIComponent(name) : url.replace(/^https:/,"music:");
  if(SVC==="qobuz" || SVC==="youtube" || !(MACOS||COARSE) || (SVC==="apple" && !APPLEOS)){ window.open(url,"_blank","noopener"); return; }
  let taken=false; const mark=()=>{taken=true};
  window.addEventListener("blur",mark); document.addEventListener("visibilitychange",mark);
  const f=document.createElement("iframe"); f.style.display="none"; f.src=deep; document.body.appendChild(f);
  setTimeout(()=>{ window.removeEventListener("blur",mark); document.removeEventListener("visibilitychange",mark); f.remove(); if(!taken) window.open(url,"_blank","noopener"); },1200);
}
const COARSE=matchMedia("(hover:none) and (pointer:coarse)").matches;
if(MACOS) document.addEventListener("click",e=>{
  const a=e.target.closest("a.am, a.pl, a.sp"); if(!a||e.metaKey||e.ctrlKey||e.shiftKey) return;
  const isPl=a.classList.contains("pl"), isSp=a.classList.contains("sp");
  if(!isPl && !isSp && (SVC==="qobuz"||SVC==="youtube")) return; // no app scheme for either, let the link open normally
  if(!isPl && !isSp && SVC==="apple" && !APPLEOS) return;   // only Apple platforms have the Music app
  e.preventDefault();
  const url=a.href, deep=isPl ? a.href.replace(/^https:/,"music:") : isSp ? "spotify:playlist:"+a.dataset.sp : deepFor(a);
  let taken=false; const mark=()=>{taken=true};
  window.addEventListener("blur",mark); document.addEventListener("visibilitychange",mark);
  const f=document.createElement("iframe"); f.style.display="none"; f.src=deep; document.body.appendChild(f);
  setTimeout(()=>{ window.removeEventListener("blur",mark); document.removeEventListener("visibilitychange",mark); f.remove(); if(!taken) window.open(url,"_blank","noopener"); },1200);
});
function amUpgrade(){
  if(SVC!=="apple") return;
  // Every artist link, not just the inline ones: the circles are a.acirc and the rows a.amrow.
  // Watched rather than resolved on the spot — a Key artists page carries 130 of them and Apple
  // rate-limits, so each one waits until it is actually on screen.
  document.querySelectorAll("a[data-name]").forEach(a=>amWatch(a));
}
const byId = Object.fromEntries(nodes.map(n=>[n.id,n]));
nodes.forEach(n=>n.parents.forEach(p=>byId[p].children.push(n.id)));
const nEdges = nodes.reduce((a,n)=>a+n.parents.length,0);
const TOUCH = matchMedia("(hover:none) and (pointer:coarse)").matches;
const esc = s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const $ = id=>document.getElementById(id);
const statsEl=document.createElement("span"); statsEl.id="stats"; statsEl.hidden=true; document.body.appendChild(statsEl);
$("stats").textContent = `${nodes.length} styles · ${nodes.filter(n=>n.year<1950).length} of them pre-1950 roots · ${nEdges} lineage links · ${FAMS.length} families`;

// Two rows: what the axis measures over the roots, then the years. People did not read
// left to right as time until it said so.
const AXH=42, END=2026;
const BAR=()=>$("spacer").offsetHeight;
let Z=1; const BASE=.576, ZMIN=.7, ZMAX=3.3; let LOD=false; // Z is shown as %, 100% = BASE scale
// What 100% means differs by screen. On a phone the map opened too close: the view people
// settled on was 80%, so that is now where a phone starts, and it reads 100% there.
// ZS turns the zoom shown into the zoom the map is drawn at; everything that sizes the
// map works from ZE, the control and the readout from Z.
let NARROWZ = innerWidth<700; const ZS=()=>NARROWZ?0.8:1; const ZE=()=>Z*ZS();
// On a desktop the timeline ran narrower per year than on a phone, so a lane filled
// its width early and stacked its styles into tall columns of rows. DESKX spreads the
// years on wider screens only; type and row height are untouched.
const DESKX=1.5;
let NARROW, OVERLAY, LABELW, ROOTW, PX, RH, FS, R, PAD, X0, FSMIN, FSMAX, TK;
function dims(){
  NARROW = NARROWZ = innerWidth<700; OVERLAY = innerWidth<900; const z=ZE();
  LABELW = NARROW?36:40; ROOTW = NARROW?280:340; PX = NARROW?38:34;
  RH = NARROW?25:21; FS = NARROW?13:12; R = NARROW?5:4.5; PAD = NARROW?7:9; X0 = LABELW+18;
  const k=z*BASE; RH*=k; FS*=k; R*=k; PAD*=k; X0=LABELW+18*k;
  // Labels scale with the zoom, with a floor under them. Pinning them to a fixed size
  // kept every label legible but made zooming feel broken: the dots and the spacing grew
  // and the names stayed put, so the map looked like it was sliding under the type rather
  // than being magnified. The floor is what the pinning was really for — 11px is the
  // smallest size Apple sets text at, and an unfloored scale put 139 of the 460 labels
  // under 9px at the far end. So: FS moves with Z, and stops at the floor rather than
  // going under it. Past that point density is the LOD's job, which drops leaf labels on
  // zoom out the way Maps does.
  FSMIN = NARROW?11:11.5; FSMAX = NARROW?14:14.5;
  TK = z;
  // The year scale was a fixed number of pixels per year, so on a wide window it ran
  // out before the canvas did and left dead space to the right of the last year.
  // Work out what 100% has to mean for this viewport so the span reaches the edge.
  // Width only: type and row height keep their own scale, so a wide screen spreads the
  // timeline rather than magnifying it.
  const room = scroller.clientWidth - (LABELW+18*BASE) - 40;
  const span = (ROOTW + (END-1950)*PX) * BASE * (NARROW?1:DESKX); // the axis at 100%, before filling
  // never below 1: on an ordinary screen the scale is untouched and the map scrolls,
  // and zooming out still shrinks, because the factor is fixed at 100% rather than
  // recomputed against the current zoom
  const FILL = room>0 ? Math.max(1, room/span) : 1;
  // Zooming out shrank the year scale as hard as everything else, so the thing you zoom
  // out to do — take in the whole atlas — was the thing it was worst at: names landed on
  // top of each other long before the rows ran out of room, and the LOD had to drop them.
  // The horizontal scale is damped instead, so every step out leaves the years wider apart
  // than a straight scale would and the labels keep their lane. Zooming in is untouched:
  // past 100% the two scales are the same again, which is what makes a zoom feel like a
  // magnifier rather than a stretch. The damping is on Z and not on k: k is Z*BASE and
  // BASE is .576, so a test on k would have damped 100% as well and widened the map
  // everybody sees by default.  At the 70% floor the years sit 22% further apart than a
  // straight scale puts them, which is most of a decade of extra room on a 1400px window.
  const KX = (z<1 ? Math.pow(z,0.45) : z) * BASE * (NARROW?1:DESKX);
  PX*=KX*FILL; ROOTW*=KX*FILL;
}
const xOf = y=> y<1950 ? X0+(Math.max(y,1895)-1895)/55*ROOTW : X0+ROOTW+(y-1950)*PX;
const mctx = document.createElement("canvas").getContext("2d");
const scroller=$("scroller");

let W=0,H=0,lanes=[];
const CMAX = Math.max(...nodes.map(n=>n.children.length));
// How much came out of a style is the one thing size says on this map, and a smooth
// square-root ramp said it too quietly: a leaf was 11.5px and the biggest trunk 14.5px,
// a quarter larger after twenty-five descendants. Five discrete tiers instead, because
// the eye groups steps and reads a continuous ramp as noise. Weight climbs with them.
const TIERS=[[12,4],[6,3],[3,2],[1,1],[0,0]];
const TIERFS=[[11.5,400],[12.5,400],[14,500],[16.5,600],[19,700]];
const TIERFS_N=[[11,400],[12,400],[13.5,500],[15.5,600],[18,700]];
nodes.forEach(n=>{ const c=n.children.length;
  n.tier = TIERS.find(t=>c>=t[0])[1];
  n.sc = 1.15+0.95*Math.sqrt(c/CMAX);
  n.fw = TIERFS[n.tier][1];
  n.bold = n.fw>=600; });
function layout(avail){
  lanes=[]; W=xOf(END)+40; nodes.forEach(n=>n.row=null);
  FAMS.forEach(([k])=>{
    const list = nodes.filter(n=>n.fam===k).sort((a,b)=>a.year-b.year||a.name.localeCompare(b.name));
    const ends=[], rowH=[];
    list.forEach(n=>{
      // the tier picks the size, the zoom moves it, and the floor catches it; the dot
      // follows the tier so a big label never wears a small mark
      n.fs = Math.max(FSMIN, (NARROW?TIERFS_N:TIERFS)[n.tier][0]*TK);
      n.r = R*(0.88+0.17*n.tier);
      mctx.font = `${n.fw} ${n.fs}px 'IBM Plex Sans', system-ui, sans-serif`;
      n.x = xOf(n.year);
      n.lod = LOD && n.children.length===0;           // leaf drawn as a dot only at overview zoom
      n.w = n.lod ? 0 : mctx.measureText(n.name).width;
      const need = n.lod ? n.x-n.r-2 : n.x-n.r-3;
      const free = r => r>=0 && r<ends.length && ends[r] <= need;
      // prefer the row of a same-family parent (latest first), then a same-family child-of-parent sibling row, then first free
      let r = -1;
      const pr = n.parents.map(p=>byId[p]).filter(p=>p.fam===k && p.row!=null).sort((a,b)=>b.year-a.year);
      // a style never sits above a parent in its own family, so lineage reads downward
      const minRow = pr.length ? Math.max(...pr.map(p=>p.row)) : 0;
      for(const p of pr){ if(free(p.row)){ r=p.row; break; } }
      if(r<0) r = ends.findIndex((e,i)=> i>=minRow && e <= need);
      // for the influential styles, keeping lineage downward is worth a new row; elsewhere take any free row
      const strict = pr.length && (n.bold || pr.some(p=>p.bold));
      if(r<0 && !strict) r = ends.findIndex(e=> e <= need);
      if(r<0){r=ends.length;ends.push(0);rowH.push(RH)}
      ends[r] = n.lod ? n.x+n.r+4 : n.x+n.r+6+n.w+12; n.row=r;
      rowH[r] = Math.max(rowH[r], n.lod ? RH*.8 : n.fs*1.5);
      W = Math.max(W, n.x+n.r+6+n.w+24);
    });
    while(rowH.length<2) rowH.push(RH);
    const off=[]; let acc=0; rowH.forEach((h,i)=>{off[i]=acc;acc+=h;});
    const need = (54 + 7.4*FAM[k].short.length) - PAD*2;   // room for the vertical pill label
    if(acc<need){ rowH[rowH.length-1]+=need-acc; acc=need; }
    lanes.push({k,list,rowH,off,inner:acc,count:list.length});
  });
  // stretch lanes so the chart fills the visible height
  const base = lanes.reduce((a,l)=>a+l.inner+PAD*2,0);
  const extra = avail>base ? (avail-base)/lanes.length : 0;
  let y=HEADH;                      // the title row sits in the chart, above the first lane
  lanes.forEach(l=>{
    l.h = l.inner+PAD*2+extra; l.y0=y;
    const top = y+PAD+extra/2;
    l.list.forEach(n=>{ n.rh=l.rowH[n.row]; n.y = top+l.off[n.row]+n.rh/2; });
    y+=l.h;
  });
  H=y;
}

// ---------- the year, on the axis ----------
// A pill on the axis at a style's year, with a guide line down to it: position on the
// map is time, and this is the one thing on screen that says so for the style you are on.
function axisPill(gid,x,txt,cls){
  const g=document.getElementById(gid); if(!g) return;
  if(x==null){ g.innerHTML=""; hideUnder(); return; }
  const w=Math.round(txt.length*7.3+14), y=AXH-11;
  g.innerHTML=`<rect class="${cls}" x="${x-w/2}" y="${y-13}" width="${w}" height="18" rx="9"/>`
    + `<text class="${cls}t" x="${x}" y="${y}" text-anchor="middle">${esc(txt)}</text>`;
  hideUnder();
}
// a year label a pill sits on is hidden rather than left half showing beside it
function hideUnder(){
  const ax=document.getElementById("axis"); if(!ax) return;
  const pills=[...ax.querySelectorAll("#axsel rect,#axhov rect")].map(r=>{
    const x=+r.getAttribute("x"), w=+r.getAttribute("width"); return [x-4,x+w+4]; });
  ax.querySelectorAll("text.yl").forEach(t=>{ const x=+t.getAttribute("x"), hw=t.textContent.length*3.8;
    t.classList.toggle("under", pills.some(([a,b])=>x+hw>a && x-hw<b)); });
}
const yrText = n => n.year<1950 ? n.disp : String(n.year);
function paintYear(){
  requestAnimationFrame(miniTime);   // the dot moves with the selection
  const n=state.sel && byId[state.sel], ln=document.getElementById("yrguide");
  if(!n){ axisPill("axsel",null); if(ln) ln.setAttribute("visibility","hidden"); return; }
  axisPill("axsel",n.x,yrText(n),"axsel");
  if(ln){ ln.setAttribute("x1",n.x); ln.setAttribute("x2",n.x); ln.setAttribute("y2",n.y);
    ln.removeAttribute("visibility"); }
}
// the inverse of xOf: which year a point on the map sits at
const yearAt = x => x<X0 ? null : x<X0+ROOTW ? 1895+(x-X0)/ROOTW*55 : 1950+(x-X0-ROOTW)/PX;
function draw(){
  // Read the toolbar height before writing anything. It was read after the 461-node SVG
  // had been replaced, which forced a full synchronous layout of the fresh map just to
  // learn a number that had not changed since the last frame: about a third of boot.
  const bar=BAR();
  // The axis says what it is: a caption over the roots ("Year each style emerged →"),
  // then the years in full, decades labelled and every five years ticked. Before 1950
  // the scale is compressed, so the roots say so, their decade ticks crowd together, and
  // a break mark sits on the divider. ('55-style shorthand was misread; years are whole.)
  const AY=AXH-11, TB=AXH;   // the label row's baseline, and the axis's bottom edge
  let ax=`<svg width="${W}" height="${AXH}">`
    // and that a year is something to tap: it opens what was popular then
    + `<text class="axcap" x="${X0}" y="13">Year each style emerged →<tspan class="axhint">${NARROW?" · tap one":"  · tap a year to see what was popular"}</tspan></text>`
    + `<text class="rt" x="${X0}" y="${AY}">${NARROW?"Roots (compressed)":"Roots, before 1950 (compressed)"}</text>`
    + `<text x="${xOf(END)}" y="${AY}" text-anchor="middle" class="now yl">${END}</text>`;
  for(let yr=1950; yr<=2020; yr+=10) ax += `<text class="yl" x="${xOf(yr)}" y="${AY}" text-anchor="middle">${yr}</text>`;
  for(let yr=1900; yr<END; yr+=yr<1950?10:5){ const x=xOf(yr);
    ax += `<line class="axtick${yr%10?"":" ten"}" x1="${x}" x2="${x}" y1="${TB-(yr%10?4:7)}" y2="${TB}"/>`; }
  { const x=xOf(1950);
    ax += `<path class="axbreak" d="M${x-7},${TB-1} L${x-3},${TB-10} M${x-2},${TB-1} L${x+2},${TB-10}"/>`; }
  // the selected style's year, and on desktop the year under the pointer, painted here
  ax += `<g id="axhov"></g><g id="axsel"></g>`;
  document.documentElement.style.setProperty("--stripw",(LABELW-8)+"px");
  requestAnimationFrame(miniTime);   // a redraw (zoom, resize) rescales the strip
  $("axis").innerHTML = ax+`</svg><div id="corner" style="width:${LABELW-8}px;transform:translateX(${scroller.scrollLeft}px)"></div>`;
  let s="";
  // The lanes alternate in one neutral ink, not in eighteen family colours.
  //
  // The family wash was an answer to a real problem: the neutral it replaced was five
  // levels of luminance off the map and invisible, so the lanes did not read as lanes.
  // But colouring them by family paints a fifth of the screen in a hue that means
  // something, and what it means is already said twice over by the rail on the left and
  // by the dot on every style. Eighteen washes competing with those is the map telling
  // you the same thing three times in three strengths, which is what made it hard to
  // find anything in. So: neutral again, but at a strength that can actually be seen,
  // which is what the first neutral got wrong.
  //
  // One ink at two opacities, so the alternation cannot invert. test/root.test.js holds
  // that every low row stays darker than every high one.
  lanes.forEach((l,i)=>{
    s+=`<rect class="band${i%2?"":" b2"}" x="0" y="${l.y0}" width="${W}" height="${l.h}"/>`;
    if(i) s+=`<line class="lanedge" x1="0" x2="${W}" y1="${l.y0}" y2="${l.y0}"/>`;
  });
  s+=`<line class="nowline" x1="${xOf(END)}" x2="${xOf(END)}" y1="0" y2="${H}"/>`;
  for(let yr=1950; yr<=2025; yr+=5){ const x=xOf(yr); s+=`<line class="${yr%10?'g5':'g10'}${yr===1950?' rootdiv':''}" x1="${x}" x2="${x}" y1="0" y2="${H}"/>`; }
  // a guide from the axis down to the selected style, and one that follows the pointer
  s+=`<line id="yrhov" class="yrhov" x1="0" x2="0" y1="0" y2="${H}" visibility="hidden"/>`
    + `<line id="yrguide" class="yrguide" x1="0" x2="0" y1="0" y2="0" visibility="hidden"/>`;
  s+=`<g id="edges">`;
  nodes.forEach(c=>c.parents.forEach(pid=>{
    const p=byId[pid], x1=p.x, y1=p.y, x2=c.x, y2=c.y, dx=Math.max(28,(x2-x1)*.5);
    s+=`<path class="e" data-p="${p.id}" data-c="${c.id}" style="--c:${FAM[p.fam].c}" d="M${x1},${y1} C${x1+dx},${y1} ${x2-dx},${y2} ${x2},${y2}"/>`;
  }));
  s+=`</g><g id="nodes">`;
  nodes.forEach(n=>{
    // named with aria-label, not an SVG <title>: a <title> is also the browser's tooltip,
    // which macOS drew over the search field the moment search opened under the pointer
    s+=`<g class="n${n.year<1950?' root':''}${n.lod?' leaf':''}${n.done?' has':''}" data-id="${n.id}" style="--c:${FAM[n.fam].c}" transform="translate(${n.x},${n.y})" role="button" aria-label="${esc(n.name)} (${esc(n.disp)})"><rect class="hit" x="${-n.r-4}" y="${-n.rh/2}" width="${n.w+n.r*2+14}" height="${n.rh}"/><circle r="${(n.done?n.r*1.95:n.r).toFixed(2)}"/>${n.done
      ? `<path class="ply" d="M${(-n.r*.85).toFixed(2)} ${(-n.r*1.1).toFixed(2)}L${(n.r*1.15).toFixed(2)} 0L${(-n.r*.85).toFixed(2)} ${(n.r*1.1).toFixed(2)}Z"/>`:""}<text class="halo" aria-hidden="true" x="${n.r+5}" y="${n.fs*.36}" style="font-size:${n.fs.toFixed(1)}px;font-weight:${n.fw}">${esc(n.name)}</text><text x="${n.r+5}" y="${n.fs*.36}" style="font-size:${n.fs.toFixed(1)}px;font-weight:${n.fw}">${esc(n.name)}</text></g>`;
  });
  s+=`</g>`;
  const svg=$("chart"); svg.setAttribute("width",W); svg.setAttribute("height",H); svg.setAttribute("viewBox",`0 0 ${W} ${H}`); svg.style.setProperty("--fs",FS+"px"); svg.innerHTML=s;
  $("inner").style.width=W+"px";
  const L=$("lanes"); L.style.top=(bar+AXH)+"px"; L.style.setProperty("--lz",1);
  paintYear();
  if(typeof syncYear==="function") syncYear(true);   // a redraw drops the lit year's classes
  L.innerHTML = `<div class="lane fill" style="top:0;height:${HEADH}px;left:0;width:${LABELW-8}px"></div>` + lanes.map((l,i)=>`<div class="lane c${i%2?"":" b2"}" data-fam="${l.k}" style="--c:${FAM[l.k].c};top:${l.y0}px;height:${l.h}px;left:0;width:${LABELW-8}px" title="${esc(FAM[l.k].name)} · ${l.count} styles"><span class="vt">${esc(FAM[l.k].short)}</span></div>`).join("");
  L.style.transform=`translateX(${scroller.scrollLeft}px)`;
}

// ---- mini timeline: where the screen sits in the whole span ----
function miniTime(){
  const box=$("minitime"), svg=$("mtsvg"); if(!box||!svg||!W) return;
  // on a phone it is folded into the year bar: a thin line along its bottom edge, the
  // window and the dot only, since the bar above already prints the years
  const thin=NARROW;
  const w=svg.getBoundingClientRect().width||300, h=thin?8:30, ty=thin?4:9;
  const f=x=>Math.max(0,Math.min(w, x/W*w));
  let g=`<line class="mttrack" x1="0" x2="${w}" y1="${ty}" y2="${ty}"/>`;
  for(let yr=1900; yr<=2020; yr+=10){ const x=f(xOf(yr)); g+=`<line class="mttick" x1="${x}" x2="${x}" y1="${ty-(yr%50?2:4)}" y2="${ty+(yr%50?2:4)}"/>`; }
  if(thin) g=`<line class="mttrack" x1="0" x2="${w}" y1="${ty}" y2="${ty}"/>`;   // no ticks at this size
  if(!thin){
    // the roots before 1950 are squeezed on the map, so they are one word here, not crowded years
    g+=`<text class="mtlbl" x="0" y="${h-1}">Roots</text>`;
    for(const yr of [1975,2000]) g+=`<text class="mtlbl" x="${f(xOf(yr))}" y="${h-1}" text-anchor="middle">${yr}</text>`;
    g+=`<text class="mtlbl" x="${f(xOf(1950))}" y="${h-1}" text-anchor="start">1950</text>`;
    g+=`<text class="mtlbl mtnow" x="${w}" y="${h-1}" text-anchor="end">${END}</text>`;
  }
  const a=f(scroller.scrollLeft), b=f(scroller.scrollLeft+scroller.clientWidth);
  const wh=thin?6:12;
  g+=`<rect class="mtwin" x="${a}" y="${ty-wh/2}" width="${Math.max(6,b-a)}" height="${wh}" rx="${thin?3:4}"/>`;
  const n=state.sel&&byId[state.sel]; if(n) g+=`<circle class="mtsel" cx="${f(n.x)}" cy="${ty}" r="${thin?3:4}"/>`;
  svg.setAttribute("viewBox",`0 0 ${w} ${h}`); svg.innerHTML=g;
}
{ const box=$("minitime");
  if(box){
    // press or drag anywhere on it to bring that part of the map to the middle of the screen
    let drag=false;
    const go=e=>{ const r=$("mtsvg").getBoundingClientRect(); const fr=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));
      scroller.scrollLeft=fr*W-scroller.clientWidth/2; };
    box.addEventListener("pointerdown",e=>{ drag=true; box.setPointerCapture(e.pointerId); go(e); e.preventDefault(); });
    box.addEventListener("pointermove",e=>{ if(drag) go(e); });
    box.addEventListener("pointerup",()=>{ drag=false; });
    scroller.addEventListener("scroll",()=>requestAnimationFrame(miniTime),{passive:true});
    addEventListener("resize",()=>requestAnimationFrame(miniTime));
  }
}
scroller.addEventListener("scroll",()=>{ const t=`translateX(${scroller.scrollLeft}px)`; $("lanes").style.transform=t;
  const c=$("corner"); if(c) c.style.transform=t; },{passive:true});

// size the tree to the rest of the viewport
function fit(){}

// ---------- the map's title row ----------
// The title, the line about what the map is for and the two counts used to be the first
// card in the panel. They describe the map, not the panel, so they sit on the map, in a
// band above the first lane that layout() leaves empty for them.
let HEADH = 0;
function mapHeadHTML(){
  // a label on the map rather than a masthead: no blurb, nothing to click, and set quietly
  // enough that it does not compete with the style names a few pixels below it.
  return '<h1 class="mh">Music Atlas</h1>'
    + '<p class="mmeta">'+nodes.length+' styles · '+playable().length+' playlists</p>';
}
function measureHead(){
  const h=$("maphead"); if(!h){ HEADH=0; return; }
  if(!h.firstChild) h.innerHTML=mapHeadHTML();
  h.style.top=(BAR()+AXH)+"px";
  h.style.width=Math.max(300,scroller.clientWidth)+"px";   // measured against the window, not the chart
  HEADH=Math.ceil(h.getBoundingClientRect().height);
}

// ---------- lineage ----------
function walk(id,key){ const m=new Map(), q=[[id,0]]; while(q.length){ const [c,d]=q.shift(); for(const x of byId[c][key]){ if(!m.has(x)){ m.set(x,d+1); q.push([x,d+1]); } } } return m; }
let state={sel:null,mode:"both"};
let PHEAD="";
// what kind of thing it is, as a shape: the word is there too, but the icon is what
// carries down a scrolled list
// What you will be doing with it, drawn as a shape. This is the medium, not the kind:
// an oral history can be a tape you play or a transcript you read, and a microphone on
// both promised audio that most of them do not have.
const MEDICON={"read":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40Zm0,160H40V56H216V200ZM184,96a8,8,0,0,1-8,8H80a8,8,0,0,1,0-16h96A8,8,0,0,1,184,96Zm0,32a8,8,0,0,1-8,8H80a8,8,0,0,1,0-16h96A8,8,0,0,1,184,128Zm0,32a8,8,0,0,1-8,8H80a8,8,0,0,1,0-16h96A8,8,0,0,1,184,160Z\"/></svg>","book":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M208,24H72A32,32,0,0,0,40,56V224a8,8,0,0,0,8,8H192a8,8,0,0,0,0-16H56a16,16,0,0,1,16-16H208a8,8,0,0,0,8-8V32A8,8,0,0,0,208,24Zm-8,160H72a31.82,31.82,0,0,0-16,4.29V56A16,16,0,0,1,72,40H200Z\"/></svg>","listen":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M155.51,24.81a8,8,0,0,0-8.42.88L77.25,80H32A16,16,0,0,0,16,96v64a16,16,0,0,0,16,16H77.25l69.84,54.31A8,8,0,0,0,160,224V32A8,8,0,0,0,155.51,24.81ZM32,96H72v64H32ZM144,207.64,88,164.09V91.91l56-43.55Zm54-106.08a40,40,0,0,1,0,52.88,8,8,0,0,1-12-10.58,24,24,0,0,0,0-31.72,8,8,0,0,1,12-10.58ZM248,128a79.9,79.9,0,0,1-20.37,53.34,8,8,0,0,1-11.92-10.67,64,64,0,0,0,0-85.33,8,8,0,1,1,11.92-10.67A79.83,79.83,0,0,1,248,128Z\"/></svg>","look":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40Zm0,16V158.75l-26.07-26.06a16,16,0,0,0-22.63,0l-20,20-44-44a16,16,0,0,0-22.62,0L40,149.37V56ZM40,172l52-52,80,80H40Zm176,28H194.63l-36-36,20-20L216,181.38V200ZM144,100a12,12,0,1,1,12,12A12,12,0,0,1,144,100Z\"/></svg>","watch":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M216,104H102.09L210,75.51a8,8,0,0,0,5.68-9.84l-8.16-30a15.93,15.93,0,0,0-19.42-11.13L35.81,64.74a15.75,15.75,0,0,0-9.7,7.4,15.51,15.51,0,0,0-1.55,12L32,111.56c0,.14,0,.29,0,.44v88a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V112A8,8,0,0,0,216,104ZM192.16,40l6,22.07-22.62,6L147.42,51.83Zm-66.69,17.6,28.12,16.24-36.94,9.75L88.53,67.37Zm-79.4,44.62-6-22.08,26.5-7L94.69,89.4ZM208,200H48V120H208v80Z\"/></svg>","site":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M128,24h0A104,104,0,1,0,232,128,104.12,104.12,0,0,0,128,24Zm88,104a87.61,87.61,0,0,1-3.33,24H174.16a157.44,157.44,0,0,0,0-48h38.51A87.61,87.61,0,0,1,216,128ZM102,168H154a115.11,115.11,0,0,1-26,45A115.27,115.27,0,0,1,102,168Zm-3.9-16a140.84,140.84,0,0,1,0-48h59.88a140.84,140.84,0,0,1,0,48ZM40,128a87.61,87.61,0,0,1,3.33-24H81.84a157.44,157.44,0,0,0,0,48H43.33A87.61,87.61,0,0,1,40,128ZM154,88H102a115.11,115.11,0,0,1,26-45A115.27,115.27,0,0,1,154,88Zm52.33,0H170.71a135.28,135.28,0,0,0-22.3-45.6A88.29,88.29,0,0,1,206.37,88ZM107.59,42.4A135.28,135.28,0,0,0,85.29,88H49.63A88.29,88.29,0,0,1,107.59,42.4ZM49.63,168H85.29a135.28,135.28,0,0,0,22.3,45.6A88.29,88.29,0,0,1,49.63,168Zm98.78,45.6a135.28,135.28,0,0,0,22.3-45.6h35.66A88.29,88.29,0,0,1,148.41,213.6Z\"/></svg>"};





// Laid out like a news list rather than a stack of cards: what it is and who ran it on
// top, the headline next, and the reason to read it underneath. One block, hairlines
// between, so the eye runs down the titles instead of stopping at every box.
//
// A mark per row, so the eye has something to land on. Real favicons would be better
// and are not available: nothing in this session can reach those hosts, and hotlinking
// them would break the installed copy offline and tell every publisher who is reading.
// So the mark is drawn from the data: the source's own initials, in the medium's colour.
const RD_SKIP=/^(the|of|and|a|an|for|on|in|at|de|la)$/i;
const rdCap = t => t.charAt(0).toUpperCase() + t.slice(1);
const rdMono = p => {
  const t = p.replace(/^the\s+/i,"").trim();
  if(/^[A-Z0-9][A-Z0-9&.']{1,3}$/.test(t)) return t;            // NPR, PBS, KQED, SPIN
  const w = t.split(/[\s/.-]+/).filter(x=>x && !RD_SKIP.test(x));
  if(w.length>=2) return w.slice(0,3).map(x=>x[0]).join("").toUpperCase();
  return (w[0]||t).slice(0,2).replace(/^./,c=>c.toUpperCase());
};
// one source, as a row. Lifted out of Go Deeper so the guest-picks page can draw the very
// same row rather than a second rendering of the same facts that drifts from this one.
function readRow(r){
  const kind = esc(r[4]);
  // the icon carries the medium; the word is added only where it is a promise the kind
  // does not already make, so no row ever reads "Audio Listen"
  const SAY={listen:"Listen",watch:"Watch"};
  const say = SAY[r[7]] && !/^(audio|documentary)$/.test(r[4]) ? SAY[r[7]] : "";
  // a 33 1/3 is one short book about one record, which makes it the narrowest door into
  // a style there is, so it gets the series badge and a record instead of a shelf
  const ser = r[4]==="33 1/3";
  // every one of these carried the same sentence, which told you nothing a glance at
  // the badge did not. The artist is the fact a title alone withholds (Psychocandy is
  // not much use without The Jesus and Mary Chain), so it takes the kicker, the badge
  // is left to the tile that already draws it, and the note goes.
  // a series row spends its kicker on the record, which the title alone withholds, and
  // drops the year: the badge and the author are enough to know what you are opening,
  // and three facts ran the line onto a second one.
  const who = typeof pickerOf==="function" ? pickerOf(r[0]) : "";
  const p = who && pickers()[who];
  const kicker = (ser
      ? (r[8] ? `<i class="rdk rdby">${esc(r[8])}</i> \u00b7 ${esc(r[2])}`
              : `${esc(r[2])}` + (r[3] ? ` \u00b7 ${r[3]}` : ""))
      : `<i class="rdk">${esc(rdCap(r[4]))}</i>`
        + (say ? ` <i class="rdv">${say}</i>` : "")
        // a year only when there is one: plenty of what is worth reading or watching
        // carries no date, and a dangling separator is worse than a missing fact
        + ` \u00b7 ${esc(r[2])}` + (r[3] ? ` \u00b7 ${r[3]}` : ""))
    + (r[5] ? ` <i class="rdw">${esc(rdCap(r[5]))}</i>` : "");
  return `<a class="rd rd-${ser?"series":esc(r[7])}${p?" rdpick":""}" href="${esc(r[0])}" target="_blank" rel="noopener noreferrer" title="${kind}, ${esc(r[7])}">`
    + `<i class="rdi">${ser ? `<b class="rdser">33\u2153</b>`
        : r[7]==="book" ? MEDICON.book
        : (m=>`<b class="rdmo${m.length>3?" wide":""}">${esc(m)}</b>`)(rdMono(r[2]))}</i>`
    + `<span class="rdx"><span class="rdm">${kicker}</span>`
    + `<span class="rdt">${esc(r[1])}</span>`
    + (r[6] ? `<span class="rdn">${esc(r[6])}</span>` : "")
    // whose pick it is, said on the row itself. A guest section nobody has visited is a
    // section nobody knows about; the credit is what sends them there.
    + (p ? `<span class="rdpb">${pickerAvatar(p,"")}`
         + `<span>${esc(p.name)}\u2019s pick</span></span>` : "")
    + `</span></a>`;
}

function sect(key,label,html,aside,page,lede,seeall,fold){
  // a heading that opens a fuller version of what is under it becomes the control that
  // opens it, chevron and all, rather than sitting beside a separate row that does
  const inner = `<h3 class="secttl">${esc(label)}</h3>${aside||""}`
    // the chevron on the end of the title says the heading opens something; "See all"
    // out on the far right said it a second time, in a column of its own
    + (page?`<span class="sectcv">${GOCHEV}</span>`:"");
  // A heading that opens a page and has a line under it takes the line inside: title,
  // chevron and line are one control, so the line is not a dead strip between the
  // heading you can tap and the row you can tap.
  const golede = !!(page && lede && !fold);
  const head = label
    ? (page ? `<button type="button" class="secthead sectgo${golede?" golede":""}" data-page="${esc(page)}"
         aria-label="${esc(label)}, see all${golede?". "+esc(lede):""}">`
         + (golede ? `<span class="sectrow">${inner}</span><span class="sectlede">${esc(lede)}</span>` : inner)
         + `</button>`
             : `<div class="secthead">${inner}</div>`)
    : "";
  // One line under the heading saying what the section is for. It reads as part of the
  // heading rather than as content, so the heading tightens up to meet it.
  const sub = lede && !golede ? `<p class="sectlede">${esc(lede)}</p>` : "";
  // A section that folds. The heading becomes the control, as it does when a heading
  // opens a page, except that what it opens is itself. "shut" or "open" says where it
  // starts; everything else about it is a section like any other.
  if(fold) return `<details class="sect sect-${key} sectfold${lede?" haslede":""}"`
    + `${fold==="open"?" open":""}><summary class="secthead sectsum">`
    + `<h3 class="secttl">${esc(label)}</h3>${aside||""}`
    + `<span class="sectcv">${FOLDTRI}</span></summary>`
    + sub + `<div class="secbody">${html}</div></details>`;
  return `<div class="sect sect-${key}${label?"":" nohead"}${lede?" haslede":""}">`
    + head + sub + `<div class="secbody">${html}</div></div>`;
}
// Generations of lineage drawn on the map from the selected style: two forward, one back.
// Forward is the question the map answers (what came out of this); back is context, and
// a second generation of it is six or eight lines fanning up the page at half strength,
// which is what made a selection read as a haze rather than a shape. The panel still
// lists the whole ancestry.
const HOPS=2, HOPS_BACK=1;
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

// center a node in the part of the map that is actually visible:
// the lane strip is pinned at the left, the toolbar and axis sit over the top
// How much of the map the floating sheet covers. Zero on desktop, where the panel is a
// docked column beside the map rather than over it.
function sheetCover(){
  if(!OVERLAY) return 0;
  const el=$("panel");
  if(!el || document.body.classList.contains("sheetgone")) return 0;
  const r=el.getBoundingClientRect(), s=scroller.getBoundingClientRect();
  return Math.max(0, Math.round(s.bottom - r.top));
}
function centerOn(n,smooth,onlyIfNeeded){
  const padL = LABELW, padT = BAR()+AXH;
  const availW = Math.max(40, scroller.clientWidth - padL);
  // centre in the band still showing, not in the scroller, or the style lands behind the sheet
  const availH = Math.max(40, scroller.clientHeight - padT - sheetCover());
  if(onlyIfNeeded){
    // a tap on the map shouldn't slide the map out from under the next tap:
    // leave it alone while the style sits in the middle of what's visible
    const vx = n.x - scroller.scrollLeft - padL, vy = n.y - scroller.scrollTop;
    const mx = availW*.22, my = availH*.22;
    if(vx>mx && vx<availW-mx && vy>my && vy<availH-my) return;
  }
  scroller.scrollTo({
    left: Math.max(0, n.x - padL - availW/2),
    top:  Math.max(0, n.y - availH/2),
    behavior:(smooth&&!reduce)?"smooth":"auto"
  });
}

// repaint:false keeps the panel's DOM as it is and only redraws the map highlighting.
// resizing and zooming use it, so the cover <img> isn't torn down and reloaded (which flickers).
// A view is where the user was: a style, or the overview with whatever listening mode
// they had open. Four taps into a lineage it is easy to lose the way out, so every real
// change of view drops a crumb and the floating button walks back down the trail.
const TRAIL=[], TRAILMAX=30;
// ---------- Surprise Me, again ----------
// A style reached by Surprise Me remembers the pool it was drawn from (a collection, the
// What's Current part of one, or every style), so the style can offer Again: another draw
// from the same pool, without going back for it. Draws do not repeat until the pool runs
// out. Again replaces the style rather than stacking up, so Back still leads to where the
// first draw was made. Going anywhere else by any other way ends it.
let SURPRISE=null;
function surpriseFrom(pool,pick){
  SURPRISE={pool:pool.slice(), at:pick, seen:new Set([pick])};
}
function surpriseNext(){
  if(!SURPRISE) return null;
  let left=SURPRISE.pool.filter(id=>byId[id] && !SURPRISE.seen.has(id) && id!==state.sel);
  if(!left.length){ SURPRISE.seen=new Set([state.sel]); left=SURPRISE.pool.filter(id=>byId[id] && id!==state.sel); }
  const pick=left[Math.floor(Math.random()*left.length)];
  if(pick){ SURPRISE.seen.add(pick); SURPRISE.at=pick; }
  return pick||null;
}
const surpriseHere=()=>!!SURPRISE && SURPRISE.at===state.sel && SURPRISE.pool.length>1;
// Choosing a style on purpose ends the run, even when it is the one already drawn: picked
// from a list or tapped on the map, it was not a surprise. select() only notices a change
// of style, and picking the drawn one again is not one.
document.addEventListener("click",e=>{
  if(SURPRISE && e.target.closest && e.target.closest("[data-go], #chart .n")) SURPRISE=null;
},true);
// The crumb carries where you were reading, not only what you were reading. Back used to
// rebuild Explore and drop you at the top of it, so a style opened from halfway down a
// list cost you your place in that list on the way out. pushTrail() runs before the view
// changes, so the panel is still showing the outgoing page when this measures it.
function hereNow(){
  const b=$("panelBody");
  // Not simply where the body is scrolled to. If a page is pushed, the body is showing
  // that page and sits near its top, while the place the user will come back to is the
  // root underneath it. PSTACK's first entry recorded exactly that offset on the way in,
  // which is why Explore scrolled halfway down, then Ways in, then a style, then back
  // used to land at the top of a list the user had already walked.
  const root = PSTACK.length ? (PSTACK[0].scroll||0) : (b?b.scrollTop:0);
  // Which page was open, not only what was selected. Opening a style calls resetPages(),
  // so by the time back runs the stack is gone; without this the crumb could only ever
  // point at the root, and leaving a mood to look at one of its styles cost you the mood.
  const top = PSTACK.length ? PSTACK[PSTACK.length-1] : null;
  // The whole stack, not only its top. Keeping the top alone meant Collections, then
  // Focus, then a style, then back, rebuilt Focus by itself: its back pill said Music
  // Atlas and the Collections list underneath was gone, so choosing another collection
  // took a trip to the root and "See all" again. Each entry keeps the offset of the page
  // beneath it, which is what popPage() restores on the way down.
  // And which folds were open on a style. Following a style's connections means opening
  // Explore the Connections and tapping a name in it; back rebuilt that style with the
  // fold shut, so the offset it restored pointed into a shorter page and the list you
  // were walking through was gone. Kept by position: the same style rebuilds the same
  // folds in the same order.
  const folds = !top && state.sel ? [...document.querySelectorAll("#panelBody details")].map(d=>d.open) : null;
  return {sel:state.sel||null, mode:(typeof MODE!=="undefined"&&MODE)||null, scroll:root,
    page: top ? top.key : null, pageScroll: top && b ? b.scrollTop : 0,
    stack: PSTACK.map(x=>({key:x.key, scroll:x.scroll||0})), folds}; }
function pushTrail(){
  const v=hereNow(), last=TRAIL[TRAIL.length-1];
  if(last && last.sel===v.sel && last.mode===v.mode) return;   // nothing actually changed
  histPush();
  TRAIL.push(v); if(TRAIL.length>TRAILMAX) TRAIL.shift();
  syncBack();
}
let GOINGBACK=false;
// ---------- the browser's own back ----------
// Every step the back pill can undo is also an entry in the browser's history, so the
// system back (Android's button, the iPhone swipe, a desktop browser's arrow) walks the
// same trail as the pill instead of leaving the site from three styles deep. Selecting
// used to replace the address rather than push it, on the view that styles should not
// fill the back button; with a pill that already walks them, the two disagreeing was the
// worse surprise. One entry per user action (a select and a page change in the same
// tick are one step), and none until the visitor has touched something, so arriving on
// a link and the delayed opens at boot add nothing.
let HISTOK=false, HISTTICK=false, HISTMUTE=false;
// Entries are numbered, so a history event can tell back from forward: the browser fires
// the same event for both, and treating Forward as another Back walked the wrong way.
let HIDX=(history.state&&history.state.i)||0;
// The entry the app loads on gets a number too, so an entry with no state can only be one
// the app did not write: a typed address, or a link to a #hash. That is a step forward.
try{ if(!history.state) history.replaceState({ma:1,i:0},"",location.href); }catch(e){}
["pointerdown","keydown"].forEach(t=>addEventListener(t,()=>{ HISTOK=true; },{capture:true,once:true}));
function histPush(){
  if(!HISTOK || GOINGBACK || HISTMUTE || HISTTICK) return;
  HISTTICK=true; setTimeout(()=>{ HISTTICK=false; },0);
  try{ history.pushState({ma:1,i:++HIDX},"",location.href); }catch(e){}
}
function stepBack(){ if(!popPage()) goBack(); }
// The pill goes through the browser when the entry is one of ours, so the two stay in
// step; otherwise (history the app did not write) it steps in-app.
function backPressed(){
  // only while one of the app's entries is behind this one: the step boot records on a
  // shared link (back to the map) has no entry, and history.back() there left the site
  if(history.state && history.state.ma && history.state.i>0){ try{ history.back(); return; }catch(e){} }
  stepBack();
}
// Show what the address names, the way arriving on it would. As a step forward it records
// a crumb like any other move (so back undoes it) without writing another entry; as a
// fallback for a back with nothing left in the trail (after a reload, or past the trail's
// thirty steps) it records nothing.
function showAddress(asStep,hash){
  const h=decodeURIComponent(((hash===undefined?location.hash:hash)||"").slice(1));
  const run=()=>{
    const a=addressOf(h);
    if(a==="style") select(h,{scroll:true,smooth:!reduce});
    else if(a==="page") pushPage(h);
    else { while(PSTACK.length && popPage()); if(state.sel) clearSel(); }
  };
  if(asStep){ HISTMUTE=true; try{ run(); } finally { HISTMUTE=false; } }
  else { GOINGBACK=true; try{ run(); } finally { GOINGBACK=false; } }
  syncBack();
}
addEventListener("popstate",e=>{
  if(!e.state || !e.state.ma){
    HIDX++; try{ history.replaceState({ma:1,i:HIDX},"",location.href); }catch(x){}
    showAddress(true); return;
  }
  const i=e.state.i||0;
  if(i>HIDX){ HIDX=i; showAddress(true); return; }
  // back, possibly several entries at once from a long-press on the browser's arrow
  const want=location.hash||"";
  let n=Math.max(1,HIDX-i); HIDX=i;
  while(n-- > 0){
    if(PSTACK.length || TRAIL.length) stepBack();
    else break;
  }
  // The address is what the browser went back to, and the trail can disagree with it:
  // after a reload the trail holds only the one step boot records (back to the map), so
  // stepping it from Minimalism landed on the map while the address said Ambient. When
  // they differ, the address wins.
  const showing = PSTACK.length ? PSTACK[PSTACK.length-1].key : (state.sel||"");
  const named = decodeURIComponent(want.slice(1));
  if(showing!==named){ showAddress(false,want); setHash(named); }
});
function goBack(){
  closeNav();
  const v=TRAIL.pop(); if(!v) return;
  GOINGBACK=true;
  try{
    if(typeof MODE!=="undefined") MODE=v.mode;
    if(v.sel && byId[v.sel]) select(v.sel,{scroll:true,smooth:!reduce});
    else clearSel();
  } finally { GOINGBACK=false; }
  // after the rebuild, not before: both branches replace the panel's contents, and a
  // scrollTop set on the old DOM is thrown away with it. The height has to exist before
  // the browser will accept the offset, so clamp rather than trust it.
  //
  // Explore is the exception, and always opens at the top. Coming back to a style you
  // were reading, mid-page is where you were and landing there is the point. Coming back
  // to Explore you are arriving at the front of the app, and a front page that starts
  // halfway down looks broken rather than considerate: the heading is gone, the list
  // begins mid-sentence, and there is nothing above to explain it.
  //
  // A page you had open is reopened before any of that, because it is the thing you were
  // actually looking at and the root underneath it is not where you were.
  let onPage=false;
  if(v.page){
    GOINGBACK=true;
    try{
      const st = v.stack && v.stack.length ? v.stack : [{key:v.page, scroll:v.scroll||0}];
      onPage = st.every(e=>pushPage(e.key));
      // pushPage() noted the offset of whatever was showing as it went, which during a
      // replay is the top of each freshly built page; put back the ones you actually left
      if(onPage) st.forEach((e,i)=>{ if(PSTACK[i] && PSTACK[i].key===e.key) PSTACK[i].scroll=e.scroll; });
    } finally { GOINGBACK=false; }
    syncBack();
  }
  if(!onPage && v.folds){
    const ds=[...document.querySelectorAll("#panelBody details")];
    if(ds.length===v.folds.length) ds.forEach((d,i)=>{ if(v.folds[i]) d.open=true; });
  }
  const b=$("panelBody");
  const keep = onPage ? (v.pageScroll||0)
    : v.sel && byId[v.sel] ? (v.scroll||0) : 0;
  if(b){
    let applied=-1;
    const put=()=>{ applied = keep?Math.min(keep,Math.max(0,b.scrollHeight-b.clientHeight)):0;
      b.scrollTop=applied; b.dispatchEvent(new Event("scroll")); };
    put(); requestAnimationFrame(put);
  }
  syncBack();
}
function backLabel(){
  const v=TRAIL[TRAIL.length-1]; if(!v) return "";
  // a page is what you were looking at, so it is what the button should promise
  if(v.page){
    const t=pageTitleOf(v.page);
    if(t) return "Back to "+t;
  }
  if(!v.sel) return "Back to the map";
  const n=byId[v.sel];
  return n ? "Back to "+n.name : "Back";
}
// the title without building the page: modePage() and mediaPage() render their whole body
function pageTitleOf(key){
  if(key.indexOf("mode:")===0){
    // the collection's name, which is what its page is titled and what the circle you
    // pressed said. This returned the descriptor, so leaving a style put "Going the
    // distance at a pace you can hold." in a back pill built for two or three words.
    const m=typeof MODES!=="undefined" && MODES.find(x=>x[0]===key.slice(5));
    return m ? m[1] : "";
  }
  if(key.indexOf("crate:")===0) return "A Shared Crate";
  if(isYearKey(key)) return key.slice(5);
  const d=PAGES_DEF[key];
  if(!d) return "";
  try{ const p=d(); return p ? p.title : ""; }catch(e){ return ""; }
}
// back presses needed to reach the overview. The map may not be in the trail at all,
// which happens on a shared link, and that is exactly when the shortcut earns its place.
function goHome(){
  peekEnd();
  TRAIL.length=0;                    // home is a reset, not another step: back goes with it
  if(typeof MODE!=="undefined") MODE=null;
  if(state.sel){ GOINGBACK=true; try{ clearSel(); } finally { GOINGBACK=false; } }
  // a page pushed over the root (Collections, About...) with nothing selected: rebuild the
  // root rather than popping page by page
  else if(PSTACK.length){ setHash(""); emptyPanel(); }
  syncBack();
  // and the panel comes up with it. Clearing the selection already rebuilt the panel as
  // Explore; leaving it minimised meant the button looked like it had only emptied the
  // map, with the thing it had just built hidden behind a handle. On a wide screen the
  // panel is always open and this does nothing. A sheet put away with its close button
  // is dismissed, not just lowered: setOpen alone left it off screen behind the pill.
  document.body.classList.remove("sheetgone");
  setOpen(true);
}
function syncBack(){
  // the root pill stays over the map whenever you are not looking at the unselected
  // root, so there is always one tap back to the whole picture
  // a disabled pill sitting over the lane strip is a control that does nothing taking up
  // the one corner the map has: it goes when there is nowhere to go back to
  // It shows wherever the root panel is not in front of you: a style, a page pushed over
  // the root, or the root itself with the sheet put away. It only hides when the root is
  // what you are looking at. A desktop sidebar is never put away.
  // Home shows only when the root is not in front of you and Back would not take you
  // straight to it: Back from a page pushed over the bare root, or from a style whose
  // crumb is the root, is already the way home.
  const hm=$("panelHome");
  // On a Surprise Me draw the bar is Back, bare, and Again beside it: the map button goes
  // to make the room, and the crumb's name with it (the place back leads is where you just
  // were, and the pill is needed for Again)
  const sp=surpriseHere() && !PSTACK.length;
  const ag=$("panelAgain"); if(ag) ag.hidden=!sp;
  const nr=ag&&ag.closest(".navrow"); if(nr) nr.classList.toggle("surprised",sp);
  if(hm){
    const rootUp = !state.sel && !PSTACK.length;
    const v=TRAIL[TRAIL.length-1];
    const backIsHome = PSTACK.length ? (PSTACK.length===1 && !state.sel)
      : !!v && !v.page && !(v.sel&&byId[v.sel]);
    hm.hidden = rootUp || backIsHome || sp;
    const nl=hm.closest(".navrow"); if(nl) nl.classList.toggle("hashome",!hm.hidden);
  }
  // back itself lives in the panel now, where it is not sitting beside a From button
  const b=$("panelBack"); if(!b) return;
  // a pushed page owns the back button while it is up: it is the nearer thing to leave
  if(PSTACK.length){
    const under = PSTACK.length>1 ? PSTACK[PSTACK.length-2].title : (state.sel ? byId[state.sel].name : "Music Atlas");
    b.hidden=false; b.setAttribute("aria-label","Back to "+under); b.setAttribute("title","Back to "+under);
    const t0=b.querySelector(".bklbl"); if(t0) t0.textContent=under;
    b.classList.remove("tomap"); b.classList.add("topage");
    return;
  }
  const l=backLabel();
  b.hidden=!l; if(!l) return;
  b.setAttribute("aria-label",l); b.setAttribute("title",l);
  b.classList.remove("topage");
  const v=TRAIL[TRAIL.length-1];
  // a page in the crumb is a named place, so the button names it rather than going bare:
  // leaving a mood for one of its styles, back belongs to the mood, not to the map
  const pt=v&&v.page ? pageTitleOf(v.page) : "";
  const toMap=!pt && !(v&&v.sel&&byId[v.sel]);
  const t=b.querySelector(".bklbl");
  if(t) t.textContent = pt || (toMap ? "" : byId[v.sel].name);
  b.classList.toggle("tomap",toMap);
}
function select(id,{scroll=true,smooth=true,keepPlace=false,repaint=true,again=false}={}){
  if(!byId[id]) return;
  const switched = state.sel!==id;
  // Again swaps one draw for the next without a step of its own
  if(switched && !GOINGBACK){ if(!again) pushTrail(); bumpStyle(id); }
  if(switched && SURPRISE && SURPRISE.at!==id) SURPRISE=null;
  if(switched) markSeen(id);
  state.sel=id; paintYear(); closeNav(); if(typeof stepClose==="function"&&STEP) stepClose();
  // only a real change of style brings a dismissed sheet back; re-selects from
  // resize, zoom and setOpen must leave it where the user put it
  if(switched) restoreSheet();
  syncPull();
  const n=byId[id];
  const anc=walk(id,"parents"), desc=walk(id,"children");
  // two generations forward, one back (HOPS, HOPS_BACK); the panel lists the full ancestry
  const near=(m,h)=>new Map([...m].filter(([,d])=>d<=h));
  const ancV=near(anc,HOPS_BACK), descV=near(desc,HOPS);
  const showA = state.mode!=="desc", showD = state.mode!=="anc";
  const on=new Set([id]); if(showA) ancV.forEach((_,k)=>on.add(k)); if(showD) descV.forEach((_,k)=>on.add(k));
  const svg=$("chart"); svg.classList.add("sel");
  const depth=k=>Math.min(showA&&ancV.has(k)?ancV.get(k):99, showD&&descV.has(k)?descV.get(k):99);
  svg.querySelectorAll(".n").forEach(g=>{ const k=g.dataset.id, dp=k===id?0:depth(k); g.classList.toggle("on",on.has(k)); g.classList.toggle("cur",k===id); g.classList.toggle("d2",dp===2); g.classList.toggle("d3",dp>=3&&dp<99); });
  svg.querySelectorAll(".e").forEach(e=>{
    const p=e.dataset.p, c=e.dataset.c;
    // A line lights only if it is a step along the lineage: the child exactly one
    // generation past the parent, counted from the selected style. Both ends being lit
    // used to be enough, which on a hub like R&B also lit every cross-link between its
    // grandchildren (Soul to Funk, Funk to every sibling it feeds) and fanned the map.
    const dA=k=>k===id?0:ancV.get(k), dD=k=>k===id?0:descV.get(k);
    const a = showA && ancV.has(p) && (c===id||ancV.has(c)) && dA(p)===dA(c)+1;
    const d = showD && descV.has(c) && (p===id||descV.has(p)) && dD(c)===dD(p)+1;
    e.classList.toggle("on",a||d);
    e.classList.toggle("dir",(a&&c===id)||(d&&p===id));
    const ed = a ? ancV.get(p) : d ? descV.get(c) : 0;
    e.classList.toggle("d2",ed===2); e.classList.toggle("d3",ed>=3);
  });
  const cur=svg.querySelector(`.n[data-id="${id}"]`); if(cur) cur.parentNode.appendChild(cur);
  const fams=new Set([...on].map(k=>byId[k].fam));
  // [data-fam], so the filler above the first family is never dimmed along with them
  $("lanes").querySelectorAll(".lane[data-fam]").forEach(l=>l.classList.toggle("dim",!fams.has(l.dataset.fam)));
  const whoList = noteWho(n);
  // back on the left, the two lineage menus paired on the right. Back used to float over
  // the map beside the root pill, where it sat next to a From button that also pointed
  // left and meant something else entirely.
  PHEAD = `<div class="pcard"><div class="navrow"><div class="navleft">${HOMEBTN}`
    + `<button id="panelBack" class="navback" type="button" hidden aria-label="Back" title="Back">`
    + `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 10H4.6"/><path d="M9.4 4.6L4 10l5.4 5.4"/></svg>`
    + `<span class="bklbl"></span>`
    + `<svg class="bkmap" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.8 5.6 7.4 3.6v10.8l-4.6 2z"/><path d="M7.4 3.6 12.6 5.6v10.8L7.4 14.4z"/><path d="M12.6 5.6 17.2 3.6v10.8l-4.6 2z"/></svg></button>`
    + `<button id="panelAgain" class="navagain" type="button" hidden aria-label="Surprise me again" title="Surprise me again">`
    + ROWICON.random.replace("<svg ",'<svg class="agico" ') + `<span>Again</span></button></div>`
    + `<div class="navttl navgap ovttl"><span class="mn"></span></div>`
    + CLOSEBTN
    + `</div>`;                       // .pcard stays open: .more goes inside it, so the
                                      // sticky header has the whole card to stick within
  setExpandLabel("", `${n.parents.length} from · ${n.children.length} led to`, `${n.parents.length} from · ${n.children.length} led to`);
  if(repaint){
    panel(n,anc,desc); amUpgrade();
    setPbar(n.name, n.year<1950?n.disp:"c. "+n.year);
  }
  sizeCard();
  setTint(n.fam);
  setHash(id); syncShare(); syncBack();
  if(scroll) centerOn(n,smooth,keepPlace);
}

// ---------- panel open / close ----------
let OPEN=false;
function ICONSRC(){const l=document.querySelector('link[rel="apple-touch-icon"]')||document.querySelector('link[rel="icon"]');return l?l.href:"";}
function setExpandLabel(name,tail,shortTail){ const b=$("expand"); b.dataset.name=name; b.dataset.tail=tail||""; b.dataset.stail=shortTail===undefined?(tail||""):shortTail; b.title=(name+(tail?" · "+tail:"")); if(!OPEN) paintExpand(); }
function paintExpand(){ const b=$("expand"), l=b.querySelector(".lbl"); if(!l) return;
  if(OPEN){ l.innerHTML="Close"; return; }
  const n0=b.dataset.name||"", nm=n0?`<b>${esc(n0)}</b>`:"", sep=n0?" · ":"", t=b.dataset.tail, s=b.dataset.stail;
  l.innerHTML = `<span class="long">${nm}${t?`<span class="ct">${sep}${esc(t)}</span>`:""}</span>`
              + `<span class="short">${nm}${s?`<span class="ct">${sep}${esc(s)}</span>`:""}</span>`; }
// The sheet's two states are height:auto and height:70vh, and no browser interpolates
// to or from auto, so the CSS transition never ran and the change read as a jump. Measure
// both ends in pixels, animate between them, then hand the height back to the stylesheet
// so later content changes still size it.
let GLIDING=false;
function glideSheet(from){
  const el=$("panel"); if(!el) return;
  el.style.transition="none";
  el.style.maxHeight=""; el.style.height="";   // let the stylesheet state its target
  const to=el.offsetHeight;
  if(Math.abs(to-from)<2){ el.style.transition=""; GLIDING=false; syncSheetH(); return; }
  GLIDING=true;
  // the minimised state caps the sheet at 46vh, which would clamp the open height away
  // before the first frame and leave nothing to animate. The cap is off for the duration.
  el.style.maxHeight="none";
  el.style.height=from+"px";
  el.getBoundingClientRect();               // flush, so the next value is a change to animate
  el.style.transition="";
  requestAnimationFrame(()=>{
    el.style.height=to+"px";
    const done=e=>{ if(e.target!==el||e.propertyName!=="height") return;
      el.removeEventListener("transitionend",done); GLIDING=false; el.style.height=""; el.style.maxHeight=""; syncSheetH(); };
    el.addEventListener("transitionend",done);
    setTimeout(()=>{ el.removeEventListener("transitionend",done); if(GLIDING){ GLIDING=false; el.style.height=""; el.style.maxHeight=""; syncSheetH(); } },600);
  });
}
function setOpen(v){
  const glide = OVERLAY && !reduce;
  const from = glide ? Math.round($("panel").getBoundingClientRect().height) : 0;
  // The peek height can only be read while the sheet is in it, and the two moments that
  // used to catch it, load and 300ms, both arrive with the sheet already up now that the
  // app opens on Explore. So MINH stayed 0 and sheetMin() fell back to its 170 guess,
  // which moves the halfway point a drag has to cross from 489px to 380px: pushing the
  // sheet down stopped working until you had dragged it most of the way to the floor.
  // Here is the one moment it is still there to measure, on the way past.
  if(v && !OPEN && OVERLAY){
    const h = Math.round($("panel").getBoundingClientRect().height);
    if(h) MINH = h;
  }
  setOpenNow(v);
  if(glide) glideSheet(from);
}
// The band behind the Dynamic Island / status bar sits outside the page in the home-screen
// app, so iOS paints it from theme-color (or the page's own background). While the sheet is
// up on a phone, the map behind it is dimmed by #treeView::after (--fg at 10%); the band
// stayed light above the dimmed map. It now takes the same dimmed map colour while the dim
// shows, worked out from the live tokens so it follows light and dark, and goes back after.
const THEMEMETAS=[...document.querySelectorAll('meta[name="theme-color"]')].map(m=>[m,m.content]);
let tintProbe=null;
function syncStatusTint(){
  let on=false; try{ on = OPEN && innerWidth<900; }catch(e){}
  const root=document.documentElement;
  if(!on){ THEMEMETAS.forEach(([m,c])=>m.content=c); root.style.removeProperty("background-color"); return; }
  if(!tintProbe){ tintProbe=document.createElement("i"); tintProbe.style.cssText="position:absolute;width:0;height:0;visibility:hidden;"
      + "background:color-mix(in srgb,var(--fg) 10%,var(--mapbg))"; document.body.appendChild(tintProbe); }
  // color-mix() comes back as color(srgb r g b) or rgb(); theme-color wants a plain hex
  const n=(getComputedStyle(tintProbe).backgroundColor.match(/[\d.]+/g)||[]).map(Number);
  const unit=/color\(/.test(getComputedStyle(tintProbe).backgroundColor);
  const c="#"+n.slice(0,3).map(v=>Math.round(unit?v*255:v).toString(16).padStart(2,"0")).join("");
  THEMEMETAS.forEach(([m])=>m.content=c); root.style.backgroundColor=c;
}
addEventListener("resize",()=>syncStatusTint());
try{ matchMedia("(prefers-color-scheme: dark)").addEventListener("change",()=>syncStatusTint()); }catch(e){}
function setOpenNow(v){ closeNav(); if(v) syncSheetH(); OPEN=v; syncBack(); syncStatusTint(); setTimeout(sizeCard,0); setTimeout(syncMapPad,0); setTimeout(syncMapPad,380); if(OVERLAY && state.sel) setTimeout(()=>{ if(state.sel) select(state.sel,{scroll:true,smooth:!reduce,repaint:false}) },260); $("panel").classList.toggle("open",v); document.body.classList.toggle("open",v); $("expand").setAttribute("aria-expanded",v); $("expand").setAttribute("aria-label",v?"Hide details":"Show details"); $("pclose").setAttribute("aria-label",v?"Collapse details":"Expand details"); { const g=$("grab"); if(g){ g.setAttribute("aria-expanded",String(v)); g.setAttribute("aria-label",v?"Collapse details":"Expand details"); } } paintExpand(); if(v) $("panel").scrollTop=0; }
function openPanel(){ setOpen(true); }
function closePanel(){ setOpen(false); }
function syncPeek(){}
$("expand").onclick=()=>setOpen(!OPEN);
// on phones the sheet reacts to scrolling: swipe up to open it, pull down past the top to put it away
(function(){
  const el=$("panel"), body=$("panelBody"); if(!el||!body) return;
  let y0=0, x0=0;
  const atTop=()=> body.scrollTop<=0;
  el.addEventListener("touchstart",e=>{ y0=e.touches[0].clientY; x0=e.touches[0].clientX; },{passive:true});
  el.addEventListener("touchmove",e=>{
    if(!OVERLAY || DRAGGING || e.target.closest("#grab")) return;
    const t=e.touches[0], dy=t.clientY-y0;            // positive = finger moving down
    if(!OPEN){ if(dy<-20){ setOpen(true); y0=t.clientY; } return; }
    // a sideways swipe over a row of chips is not a pull
    if(Math.abs(t.clientX-x0) > Math.abs(dy)) return;
    // while there is still content above, the pull scrolls instead: keep the reference under
    // the finger so the distance is measured from the moment the top is actually reached,
    // and one continuous pull from halfway down the sheet still closes it
    if(!atTop()){ y0=t.clientY; return; }
    if(dy>44){ setOpen(false); y0=t.clientY; }
  },{passive:true});
  // trackpads and mice get the same behaviour in a narrow window
  let acc=0, t=0;
  el.addEventListener("wheel",e=>{
    if(!OVERLAY || DRAGGING) return;
    const now=Date.now(); if(now-t>400) acc=0; t=now; acc+=e.deltaY;
    if(!OPEN && acc>24){ setOpen(true); acc=0; }
    else if(OPEN && atTop() && acc<-80){ setOpen(false); acc=0; }
  },{passive:true});
})();
// once the panel scrolls, swap the search field for an icon and keep the style's name in view
let PBAR={t:"",s:""};
function setPbar(t,s){ PBAR={t:t||"",s:s||""}; const a1=$("pbarTitle"), a2=$("pbarSub"); if(a1) a1.textContent=PBAR.t; if(a2) a2.textContent=PBAR.s; }
(function(){
  const body=$("panelBody"), bar=$("pbar"), btn=$("mapSearch"); if(!body||!bar) return;
  // the big title scrolling under the bar is what brings the compact one in, the way a
  // phone app hands a screen's name to its header. Measured rather than guessed at a
  // pixel count, since the title is one line on some pages and three on others.
  // Read the whole frame before writing any of it. This used to set a class on <body> and
  // then immediately ask two elements where they were, which is a write followed by a read
  // and forces the layout it just invalidated — on every scroll event, against a document
  // that holds a 461-node map. The frame where the handover lands cost 56ms, which is the
  // hitch near the top: the one place where the class actually changes.
  let pending=0, lastTop=-1;
  const measure=()=>{
    const pages=[...body.querySelectorAll(".ppage")].filter(x=>!x.hidden);
    const big=(pages[0]||body).querySelector(".bigttl, .pttl");
    const nav=body.querySelector(".pcard .navrow");
    const cls=$("panel").classList;
    return {big, nav, top:body.scrollTop,
      // Hand over as the big title starts going under the bar, not after it has gone.
      // Keyed on its bottom, there was a 30px band of scroll where the title was behind
      // the bar and the compact one had not come in yet: a blank white header with nothing
      // but a close button. Keyed on its top, the compact one arrives as the big one
      // starts to disappear. The 6px is hysteresis, so a title resting exactly on the
      // line cannot flicker.
      // The root's title rests inside the bar's height, so at rest it is not under the bar
      // whatever the geometry says: nothing is painted there until you scroll.
      // and never before the bar itself is drawn (past 2px): Safari settles a pixel or two
      // short of the top after its bounce, which lit the compact title over a bare header,
      // beside the root's big one
      ttl: big&&nav ? (()=>{ if(body.scrollTop<=2) return false;
        const t=big.getBoundingClientRect().top,
          b=nav.getBoundingClientRect().bottom;
        return cls.contains("barttl") ? t < b+6 : t <= b; })() : cls.contains("barttl")};
  };
  const apply=m=>{
    const cls=$("panel").classList;
    // Only touch a class that is actually changing. Setting one that is already there is
    // cheap, but it is not free, and neither is the style recalc it can schedule.
    const scrolled=m.top>2;
    if(cls.contains("pscrolled")!==scrolled) cls.toggle("pscrolled",scrolled);
    if(cls.contains("barttl")!==m.ttl) cls.toggle("barttl",m.ttl);
    const slot=m.nav&&m.nav.querySelector(".navttl.ovttl .mn");
    if(slot&&m.big){ const t=(m.big.querySelector(".mn, .ptnm")||m.big).textContent.trim();
      if(slot.textContent!==t) slot.textContent=t; }
    if(slot&&m.ttl) fitBarTitle(m.nav,slot.parentElement);
  };
  // The compact title is centred on the bar, between the buttons either side. When the
  // back button carries a long label the two sides are uneven, and a name centred on the
  // bar ran under the wider one. Centred on the bar while it fits there; once it does not,
  // centred in the space the buttons actually leave.
  const fitBarTitle=(nav,ttl)=>{
    const mn=ttl.querySelector(".mn"); if(!mn) return;
    const row=nav.getBoundingClientRect(), gap=8;
    const left=[...nav.querySelectorAll(".navleft > :not([hidden]), :scope > #panelBack:not([hidden])")]
      .reduce((x,e)=>{ const r=e.getBoundingClientRect(); return r.width ? Math.max(x,r.right-row.left) : x; },0);
    const close=nav.querySelector(":scope > .pmin");
    const cr=close&&close.getBoundingClientRect();
    const right=cr&&cr.width ? row.right-cr.left : 0;
    const L=Math.ceil(left+gap), R=Math.ceil(right+gap), S=Math.max(L,R);
    const fits=mn.scrollWidth <= row.width-2*S;
    const pl=(fits?S:L)+"px", pr=(fits?S:R)+"px";
    if(ttl.style.paddingLeft!==pl) ttl.style.paddingLeft=pl;
    if(ttl.style.paddingRight!==pr) ttl.style.paddingRight=pr;
  };
  const sync=()=>{ apply(measure()); };
  // One pass per frame. A scroll fires faster than the screen repaints, and every extra
  // pass was another forced layout for a state that had not changed yet.
  const onScroll=()=>{
    if(pending) return;
    pending=requestAnimationFrame(()=>{ pending=0;
      const t=body.scrollTop;
      if(t===lastTop) return;
      lastTop=t; sync();
    });
  };
  body.addEventListener("scroll",onScroll,{passive:true});
  addEventListener("resize",sync);
  if(btn){
    btn.addEventListener("click",openSearch);
    // iOS needs focus inside the gesture, but only treat it as a tap: a touch that
    // moves (the start of a scroll) must not open search
    let tp=null;
    btn.addEventListener("touchstart",e=>{ const t=e.touches[0]; tp=t?{x:t.clientX,y:t.clientY}:null; },{passive:true});
    btn.addEventListener("touchmove",e=>{ const t=e.touches[0]; if(tp&&t&&(Math.abs(t.clientX-tp.x)>8||Math.abs(t.clientY-tp.y)>8)) tp=null; },{passive:true});
    btn.addEventListener("touchcancel",()=>{ tp=null; },{passive:true});
    btn.addEventListener("touchend",e=>{ if(!tp) return; tp=null; e.preventDefault(); openSearch(); },{passive:false});
  }
  setTimeout(sync,200);
})();
// the sheet's grab handle: tap toggles, a vertical drag resizes and snaps to the nearer state
let MINH=0, DRAGGING=false;
const dismissable = ()=> OVERLAY && !OPEN;
// closing remembers whether the sheet was open or peeking, so reopening gives back the
// state it was put away in rather than always the smallest one
let WASOPEN=false;
function dismissSheet(){ WASOPEN=OPEN; syncPull(); document.body.classList.add("sheetgone"); setOpen(false); }
function restoreSheet(){ document.body.classList.remove("sheetgone"); if(WASOPEN) setOpen(true); }
function syncPull(){ const el=$("sheetpull"); if(!el) return; const l=el.querySelector(".plbl"); if(!l) return;
  const n=state.sel&&byId[state.sel];
  l.textContent = n ? n.name : "Music Atlas";
  el.setAttribute("aria-label", n ? "Show details for "+n.name : "Show Music Atlas details");
  el.setAttribute("title", l.textContent);
  // wear the family ground the panel is painted with; its inline vars survive display:none
  const pan=$("panel");
  const tint=pan?pan.style.getPropertyValue("--tint").trim():"";
  const ink=pan?pan.style.getPropertyValue("--ink").trim():"";
  if(tint&&ink){ el.style.setProperty("--pullbg",tint); el.style.setProperty("--pullfg",ink); }
  else { el.style.removeProperty("--pullbg"); el.style.removeProperty("--pullfg"); } }
function sheetMin(){ return MINH || 170; }
// the ceiling has to be the height the open state actually uses, or dragging up from an
// open sheet pulls it down to the ceiling instead
function sheetMax(){ return sheetOpenH(); }
// The open sheet was 70vh. In a phone browser vh is the largest viewport the page could
// have, not what is on screen, so in Safari the sheet came up over nearly the whole map.
// Size it from what is really visible instead: the part of the sheet's container that is
// inside the visual viewport. The map keeps a fifth of that and the sheet takes the rest,
// in the browser and the installed app alike (70vh had left the app's map a third).
let KBDFIELD=false;
function sheetOpenH(){
  const el=$("panel"), box=el&&el.offsetParent; if(!box) return Math.round(innerHeight*0.7);
  const r=box.getBoundingClientRect(), vv=window.visualViewport;
  const vTop=vv?vv.offsetTop:0, vBot=vv?vv.offsetTop+vv.height:innerHeight;
  const top=Math.max(r.top,vTop), bot=Math.min(r.bottom,vBot);
  // typing into the collection filter takes the sheet to the top of its box. Not measured
  // against the visible area: iOS pans that when the keyboard comes up, and the sheet
  // followed the pan instead of rising. The keyboard has the bottom half; the matches
  // need the space between it and the field.
  if(KBDFIELD) return Math.max(0, r.height-8);
  const sheetTop=top+0.2*Math.max(0,bot-top);
  // unrounded: a rounded value next to the one already applied is a new height the sheet
  // animates to, a stray transition sitting on the panel that the glide test catches
  return Math.max(0, r.bottom-sheetTop);
}
// written only when it changes and never mid-glide: a fresh inline value while the sheet is
// animating re-targets the transition, and the glide test caught it as a snap
function syncSheetH(){ const el=$("panel"); if(!el || GLIDING || DRAGGING) return;
  const v=sheetOpenH().toFixed(2)+"px"; if(el.style.getPropertyValue("--sheeth")!==v) el.style.setProperty("--sheeth",v); }
addEventListener("resize",syncSheetH); addEventListener("load",syncSheetH); setTimeout(syncSheetH,0);
if(window.visualViewport) visualViewport.addEventListener("resize",syncSheetH);
(function(){
  const g=$("grab"), el=$("panel"); if(!el) return;
  let y0=0, h0=0, t0=0, active=false, tapToggles=false;
  const measureMin=()=>{ if(!OPEN && OVERLAY) MINH=el.offsetHeight; };
  addEventListener("load",measureMin); setTimeout(measureMin,300);

  // one gesture, two places to start it: the handle, and the card's header, which is the
  // part of an open sheet a thumb lands on. A drag from the header must not also fire the
  // share button underneath it, so the click after a real drag is swallowed.
  function begin(e,toggles){
    if(!OVERLAY || active) return;
    active=true; DRAGGING=false; tapToggles=toggles;
    y0=e.clientY; h0=el.offsetHeight; t0=Date.now();
    addEventListener("pointermove",move,{passive:false});
    addEventListener("pointerup",end); addEventListener("pointercancel",end);
  }
  function move(e){
    if(!active) return;
    const dy=y0-e.clientY;
    if(!DRAGGING && Math.abs(dy)<4) return;
    if(!DRAGGING){ DRAGGING=true; document.body.classList.add("dragging"); }
    if(e.cancelable) e.preventDefault();
    const floor = dismissable() ? 0 : sheetMin();
    el.style.height=Math.max(floor, Math.min(sheetMax(), h0+dy))+"px";
    syncMapPad();
  }
  function end(e){
    if(!active) return; active=false;
    removeEventListener("pointermove",move); removeEventListener("pointerup",end); removeEventListener("pointercancel",end);
    const dt=Date.now()-t0, dy=y0-e.clientY;
    const hNow=el.offsetHeight;
    document.body.classList.remove("dragging");
    if(!DRAGGING){                                   // a tap, not a drag
      el.style.height="";
      if(tapToggles) setOpen(!OPEN);                 // the header lets its own click through
      DRAGGING=false; return;
    }
    DRAGGING=false;
    swallowClick();
    const flick = dt<260 && Math.abs(dy)>24;                   // quick flick wins over position
    // the inline height stays on until setOpen has read it, so the snap continues
    // from where the finger let go instead of starting over from the CSS value
    if(dismissable() && (flick ? dy<0 : hNow < sheetMin()*0.62)){ el.style.height=""; dismissSheet(); return; }
    const open = flick ? dy>0 : hNow > (sheetMin()+sheetMax())/2;
    setOpen(open);
  }
  function swallowClick(){
    const eat=ev=>{ ev.preventDefault(); ev.stopPropagation(); };
    addEventListener("click",eat,true);
    setTimeout(()=>removeEventListener("click",eat,true),0);
  }
  if(g){
    g.addEventListener("pointerdown",e=>{ begin(e,true); });
    g.addEventListener("keydown",e=>{ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); setOpen(!OPEN); } });
  }
  // delegated, because the card is rebuilt on every selection
  el.addEventListener("pointerdown",e=>{
    if(!OPEN || e.target.closest("#grab")) return;
    // the overview used to be the only card with a .phead, so this gesture lived there
    // alone. Both cards carry the same .navrow now, so it works on either. The root's row
    // holds no controls any more and is 13px tall, so its large title is part of the grip.
    if(!e.target.closest(".pcard .navrow") && !e.target.closest(".ovcard .bigttl")) return;
    begin(e,false);
  });
})();
document.addEventListener("keydown",e=>{ if(e.key==="Escape"){ if(!$("wikiwrap").hidden){ closeWiki(); return; } if(popPage()) return; if(OPEN) closePanel(); else if(state.sel&&document.activeElement!==$("q")) clearSel(); } });

const chip = (id,extra)=>{ const n=byId[id]; const yr=n.year<1950?n.disp:n.year;
  const tip=esc(n.name+" · "+yr+(extra?" · "+extra:"")+(n.done?" · playlist":""));
  return `<button class="chip c" style="--c:${FAM[n.fam].c}" data-go="${n.id}" title="${tip}" aria-label="${tip}"><i class="nm">${esc(n.name)}</i><span title="Styles it led to">${n.children.length}</span></button>`; };
// a small mark on the year line: enough to read as tappable without pulling the
// style name off centre, which the grid works hard to keep it on
const SHAREGLYPH="<svg class=\"shg\" viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M216,112v96a16,16,0,0,1-16,16H56a16,16,0,0,1-16-16V112A16,16,0,0,1,56,96H80a8,8,0,0,1,0,16H56v96H200V112H176a8,8,0,0,1,0-16h24A16,16,0,0,1,216,112ZM93.66,69.66,120,43.31V136a8,8,0,0,0,16,0V43.31l26.34,26.35a8,8,0,0,0,11.32-11.32l-40-40a8,8,0,0,0-11.32,0l-40,40A8,8,0,0,0,93.66,69.66Z\"/></svg>";
const CHEV={from:"<svg class=\"cv\" viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M165.66,202.34a8,8,0,0,1-11.32,11.32l-80-80a8,8,0,0,1,0-11.32l80-80a8,8,0,0,1,11.32,11.32L91.31,128Z\"/></svg>",led:"<svg class=\"cv\" viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M181.66,133.66l-80,80a8,8,0,0,1-11.32-11.32L164.69,128,90.34,53.66a8,8,0,0,1,11.32-11.32l80,80A8,8,0,0,1,181.66,133.66Z\"/></svg>"};
function navBtn(kind,ids){
  const label = kind==="from" ? "From" : kind==="roots" ? "Roots" : "Led to";
  const n=ids.length;
  const title = kind==="roots" ? `Roots: ${n} styles with nothing before them here`
    : n ? `${label}: ${n} ${n===1?"style":"styles"}` : (kind==="from"?"A root style: nothing before it here":"Nothing grew out of this one here");
  const items = ids.map(id=>{ const x=byId[id];
    return `<button type="button" role="menuitem" data-go="${x.id}"><i class="dot" style="background:${FAM[x.fam].c}"></i><span class="nm">${esc(x.name)}</span><small>${x.year<1950?esc(x.disp):x.year}</small></button>`;
  }).join("");
  return `<div class="navwrap nav-${kind}">`
    + `<button type="button" class="navbtn" data-menu="${kind}" aria-haspopup="menu" aria-expanded="false"`
    + ` title="${esc(title)}" aria-label="${esc(title)}"${n?"":" disabled"}>`
    + (kind==="from"?CHEV.from:"")
    + `<em class="ct">${n}</em>`
    + (kind==="led"||kind==="roots"?CHEV.led:"")
    + `</button>`
    + (n?`<div class="navmenu" role="menu" hidden><div class="navhd">${label}</div>${items}</div>`:"")
    + `</div>`;
}
const chips = ids=> ids.length ? `<div class="chips">${ids.map(id=>chip(id)).join("")}</div>` : `<p class="empty">None in the atlas yet.</p>`;
const byYear = (a,b)=>byId[a].year-byId[b].year||byId[a].name.localeCompare(byId[b].name);

function noteHtml(n){
  const names=[...new Set([...(n.noteNames||[]),...n.artists])].filter(x=>x.length>2).sort((a,b)=>b.length-a.length);
  if(!names.length) return esc(n.note);
  const re=new RegExp("(?<!\\w)("+names.map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("|")+")(?!\\w)","g");
  return n.note.split(re).map((s,i)=>i%2?am(s):esc(s)).join("");
}
// playlist and key artists are two subdivisions of one Listen section, with the
// service switch in its header governing both
const SVCCHEV="<svg class=\"svcchev\" viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M213.66,101.66l-80,80a8,8,0,0,1-11.32,0l-80-80A8,8,0,0,1,53.66,90.34L128,164.69l74.34-74.35a8,8,0,0,1,11.32,11.32Z\"/></svg>";
// Both the tooltip and the label say the choice sticks. A setting that looks like a
// filter is one people re-set on every panel, and this one is neither per style nor per
// visit: it is the whole app's, kept on this device until it is changed again.
const SVCTIP="Where playlists and artists open. Kept on this device until you change it.";
function svcPicker(kind){ return `<span class="svc${kind==="inline"?" svcinline":""}"`
  + ` title="${esc(SVCTIP)}">`
  + `<span class="svctx">${esc(svcName())}</span>${SVCCHEV}`
  + `<select class="svcsel" aria-label="Where playlists and artists open. `
  + `Kept on this device until you change it. Currently ${esc(svcName())}.">`
  + `<option value="apple"${SVC==="apple"?" selected":""}>Apple Music</option>`
  + `<option value="spotify"${SVC==="spotify"?" selected":""}>Spotify</option>`
  // Qobuz has artist links but no playlists anywhere on the map yet, so its option says
  // so before you choose it rather than after every playlist button goes grey
  + `<option value="qobuz"${SVC==="qobuz"?" selected":""}>Qobuz${QOBUZ_PLAYLISTS?"":" (no playlists yet)"}</option>`
  + `<option value="youtube"${SVC==="youtube"?" selected":""}>YouTube Music${YT_PLAYLISTS?"":" (no playlists yet)"}</option>`
  + `</select></span>`; }
// one control at the top right of every panel: it puts the card away and leaves the map
// whole. The pull tab at the bottom of the screen brings it back.
// Home, in the panel header to the left of Back: one tap to the Music Atlas panel. It only
// shows when Back would not get you there in one press (two or more steps in, or a link
// that opened straight onto a style with nothing behind it); when Back already leads
// home, a second button to the same place is noise. It used to float over the map's
// corner, where it was a control for the panel parked on top of the picture.
const HOMEBTN=`<button id="panelHome" class="navhome" type="button" hidden aria-label="Back to Music Atlas" title="Back to Music Atlas"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.8 5.6 7.4 3.6v10.8l-4.6 2z"/><path d="M7.4 3.6 12.6 5.6v10.8L7.4 14.4z"/><path d="M12.6 5.6 17.2 3.6v10.8l-4.6 2z"/></svg></button>`;
const CLOSEBTN=`<button type="button" class="pmin" data-dismiss aria-label="Close this panel" title="Close this panel"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5.5 5.5l9 9"/><path d="M14.5 5.5l-9 9"/></svg></button>`;

// From and Led to were a segmented pill in the header, which gave the two directions of
// the whole map less room than the playlist row. They are the same grouped list the
// panel uses for its other collections, in the body, under the thing you can listen to.
function lineageRow(kind,ids){
  const n=ids.length, label = kind==="from" ? "Came from" : "Led to";
  const title = n ? `${label}: ${n} ${n===1?"style":"styles"}`
    : (kind==="from" ? "A root style: nothing before it here" : "Nothing grew out of this one here");
  const items=ids.map(id=>{ const x=byId[id];
    return `<button type="button" role="menuitem" data-go="${x.id}"><i class="dot" style="background:${FAM[x.fam].c}"></i><span class="nm">${esc(x.name)}</span><small>${x.year<1950?esc(x.disp):x.year}</small></button>`; }).join("");
  return `<div class="navwrap nav-${kind}">`
    + `<button type="button" class="listrow" data-menu="${kind}" aria-haspopup="menu" aria-expanded="false"`
    + ` title="${esc(title)}" aria-label="${esc(title)}"${n?"":" disabled"}>`
    + `<i class="lrico mi">${LINICON[kind]||""}</i>`
    + `<span class="lrlbl">${label}</span><em class="lrct">${n}</em>${n?LRCHEV:""}</button>`
    + (n?`<div class="navmenu" role="menu" hidden>${items}</div>`:"")
    + `</div>`;
}
const LINICON={"from":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M197.66,69.66,83.31,184H168a8,8,0,0,1,0,16H64a8,8,0,0,1-8-8V88a8,8,0,0,1,16,0v84.69L186.34,58.34a8,8,0,0,1,11.32,11.32Z\"/></svg>","led":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M200,64V168a8,8,0,0,1-16,0V83.31L69.66,197.66a8,8,0,0,1-11.32-11.32L172.69,72H88a8,8,0,0,1,0-16H192A8,8,0,0,1,200,64Z\"/></svg>"};
function lineageSect(n){
  // one row, two halves: the directions are a pair and read as one control that way
  return sect("lineage","",`<div class="listgrp two">`
    + lineageRow("from",[...n.parents].sort(byYear))
    + lineageRow("led",[...n.children].sort(byYear))
    + `</div>`);
}
// The name is the lineage control. From and Led to were a segmented pill, then a pair of
// rows in the card; both spent a line of the panel on something the title can carry,
// since what a style came from and led to is what its name means here. One tap opens
// both lists at once, parents on the left and children on the right, which is also how
// they sit on the map.
function lineageCol(kind,ids){
  const label = kind==="from" ? "Came from" : "Led to";
  const items = ids.length
    ? ids.map(id=>{ const x=byId[id];
        return `<button type="button" role="menuitem" data-go="${x.id}"><i class="dot" style="background:${FAM[x.fam].c}"></i><span class="nm">${esc(x.name)}</span><small>${x.year<1950?esc(x.disp):x.year}</small></button>`; }).join("")
    : `<p class="lnone">${kind==="from"?"Nothing before it here":"Nothing out of it here"}</p>`;
  return `<div class="lcol lcol-${kind}"><div class="navhd">${label} <em>${ids.length}</em></div>${items}</div>`;
}
function lineageTitle(n){
  const from=[...n.parents].sort(byYear), led=[...n.children].sort(byYear);
  const t=`${from.length} came from \u00b7 ${led.length} led to`;
  return `<div class="navwrap nav-lineage">`
    + `<button type="button" class="navttl" data-menu="lineage" aria-haspopup="menu" aria-expanded="false" title="${esc(t)}" aria-label="${esc(n.name)}. ${esc(t)}">`
    + `<span class="mn">${esc(n.name)}</span>`
    + `<span class="my"><span class="yr">${n.year<1950?esc(n.disp):"c. "+n.year}</span>${LRCHEV}</span>`
    + `</button>`
    + `<div class="navmenu lineagemenu" role="menu" hidden><div class="twocol">`
    + lineageCol("from",from) + lineageCol("led",led)
    + `</div></div></div>`;
}
// every artist the map knows for a style: the three or four named on the panel, then the
// roster behind them, which 135 styles carry and nothing has ever shown until now
// the years an artist was making music: first release to last, or an open end for anyone
// still going. ACTIVE is partial by design, so a row with no entry simply shows no span
// rather than a guess, and fills in as the table does.
function activeYears(name){
  const a=(typeof ACTIVE!=="undefined" && ACTIVE[name]) || null;
  if(!a || !a[0]) return "";
  if(!a[1]) return a[0]+"\u2013";
  if(a[1]===a[0]) return String(a[0]);
  // the two-digit tail only reads right inside one century: 1959\u201321 is a wrong number
  const short = Math.floor(a[0]/100)===Math.floor(a[1]/100);
  return a[0]+"\u2013"+(short?String(a[1]).slice(-2):a[1]);
}
// An act spelled two ways is two rows on this page. The roster is lifted from playlist
// credits and the key artists are written by hand, so they disagree constantly: "The
// Kingston Trio" against "Kingston Trio", "Peter, Paul & Mary" against "Peter, Paul and
// Mary". Matching on the exact string let both through and the page listed the same
// group twice, a few rows apart. So sameness ignores a leading "The", the ampersand and
// all punctuation, and the spelling that survives is the one already on the panel.
const sameAct = s => String(s).toLowerCase()
  .replace(/[\u2018\u2019\u02bc]/g,"'")
  .replace(/\s*&\s*/g," and ")
  .replace(/^the\s+/,"")
  .replace(/[^a-z0-9]+/g," ")
  .trim();
function artistAll(n){
  const key=n.whoList||[];
  const seen=new Set(key.map(sameAct));
  const more=[];
  for(const x of (n.roster||[])){
    const k=sameAct(x); if(!k || seen.has(k)) continue;
    seen.add(k); more.push(x);
  }
  return key.concat(more);
}
function listenSect(n,who,artistsHtml){
  const pb=plist(n);
  const xs=xplayFor(n.id).map(x=>xrow(x,n.id)).join("");
  if(!pb && !xs && !who.length) return "";
  // the chips used to wrap across three ragged lines, which gave the longest name the
  // widest row and left a hole beside the shortest. One line that scrolls, with the rest
  // behind the heading, the same way the ways in work on the overview.
  // every style with artists opens a page, whether or not there is a roster behind the
  // chips: the row scrolls, so the page is also the only place the whole set sits still
  const all=artistAll(n);
  const whoHead = `<button type="button" class="subh subgo${(pb||xs)?" gap":""}" data-page="artists"`
      + ` aria-label="Key artists, see all ${all.length}">Key artists`
      + `<span class="subct">${all.length}</span><span class="sectcv">${GOCHEV}</span></button>`;
  const body = (pb||"") + xs + (who.length?whoHead+artistsHtml:"");
  const head = `<div class="secthead"><h3 class="secttl">Listen on ${svcPicker("inline")}</h3></div>`;
  return `<div class="sect sect-listen">${head}<div class="secbody">${body}</div></div>`;
}
// the share control at the foot of a style panel: in the flow under the text, not pinned
// over it, so it scrolls away with everything else rather than sitting on the content
function shareBtn(n){
  return `<button type="button" class="shbtn wide" data-share aria-label="Share ${esc(n.name)}" title="Share ${esc(n.name)}">`
    + SHAREGLYPH + `<svg class="tick" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 10.5l3.6 3.6L15.5 6.6"/></svg><span class="shlbl">Share this style</span></button>`;
}
// ---------- the style panel ----------
// The panel used to open on "Listen on <service>" with the description below the fold and
// the lineage hidden inside the title. It opens on the style now: name, date, and the
// description one tap away, then one unmistakable way into the music, then who made it,
// then the playlists that cross out of it, then where it sits on the map.

// The name carries the date beside it rather than under it, so the two read as one line
// and the About fold sits directly beneath where a subtitle would have been.
function styleHead(n){
  return `<div class="sthead"><div class="sttop">`
    + `<h1 class="pttl"><span class="ptnm">${esc(n.name)}</span>`
    + `<span class="ptyr">${n.year<1950?esc(n.disp):"c. "+n.year}</span></h1>`
    + saveBtn(n) + `</div>`
    + introLine(n) + `</div>`;
}
// What the style is, under its name, ending on where to read more, and nothing else
// between the name and the playlist: on a phone the playlist button is the thing most
// people came for, and every line above it pushes it toward the bottom of a half-open
// sheet. The collection's line ("In Focus: written to be as ignorable…") went because it
// said again what the back pill and the row just tapped said. About this style went too:
// on 407 styles it held "Grew out of…, led to N styles", which Explore the Connections
// lists by name, and on the rest a second sentence (now shown here) or a data note. What
// it was really for was the Wikipedia link, which ends this line instead.
//
// Only the written DESC is shown. A style without one gets the link alone: its data note
// and lineage sentence describe where it came from, not what it sounds like.
function introLine(n){
  const t=(typeof DESC!=="undefined"&&DESC[n.id])||"";
  const wk=`<a class="stwk" href="${esc(wikiUrl(n))}" target="_blank" rel="noopener"`
    + ` aria-label="Read about ${esc(n.name)} on Wikipedia">Wikipedia<i aria-hidden="true">${OPENGO}</i></a>`;
  return t ? `<p class="stintro">${esc(t)} ${wk}</p>` : `<p class="stintro stbare">${wk}</p>`;
}
// One button, saying where it goes, instead of a service name in a heading and another in
// a row. The selector sits under it, because you choose a service once and open playlists
// many times.
function startSect(n){
  const ap=(typeof PLAY!=="undefined"&&PLAY[n.id])||"";
  const sp=(typeof SPLAY!=="undefined"&&SPLAY[n.id])||"";
  const qb=qbOf(n.id), yt=ytOf(n.id);
  if(!ap && !sp && !qb && !yt) return "";
  // "Listen", the word the collection rows' pill uses for the same act: one verb for
  // opening a playlist wherever it is (it read "Open playlist in" here, "Open in" on the
  // cross-style playlists and "Listen" on the rows)
  const open=`<a class="plbtn pl" target="_blank" rel="noopener" data-lbl="Listen in"`
    + ` data-ap="${ap?esc("https://music.apple.com"+ap):""}" data-spid="${esc(sp)}" data-qb="${esc(qb)}" data-yt="${esc(yt)}"`
    + ` data-style="${esc(n.name)}">`
    + `<i class="plbgo" aria-hidden="true">${OPENGO}</i><span class="plsvc"></span></a>`;
  // The cover and the playlist's name, then the button that says where it opens. A
  // "Start listening" overline and "Meet the style through its defining songs." sat
  // around the name: the same two lines on all 461 styles, saying what the button below
  // them says, and on a phone they were the tallest thing between the name and the
  // button.
  //
  // Beside the cover, what is on it: how many songs and the first few artists, from the
  // playlist's own track list (SONGS) and artist list (ROSTER). Real, specific to each
  // playlist, and the room next to a 128px cover was otherwise empty.
  const songs=(typeof SONGS!=="undefined"&&SONGS[n.id])||[];
  // a collaboration is listed as its own entry ("Cluster & Brian Eno"); counted as people,
  // so the line does not read "Cluster, Cluster & Brian Eno"
  const roster=[...new Set(((typeof ROSTER!=="undefined"&&ROSTER[n.id])||[])
    .flatMap(a=>a.split(/\s+&\s+/)).map(a=>a.trim()).filter(Boolean))];
  const show=roster.slice(0,3), more=roster.length-show.length;
  const who = show.length ? esc(show.join(", "))+(more>0?` and ${more} more`:"") : "";
  return sect("listen","",
    `<div class="startrow">${cover(n.id,n)}`
    + `<span class="starttx"><b class="startttl">The essential ${esc(n.name)} playlist</b>`
    + (songs.length?`<span class="startn">${songs.length} songs</span>`:"")
    + (who?`<span class="startwho">${who}</span>`:"")
    + `</span></div>`
    + open
    // the same name the picker has at the foot of the root panel
    + `<div class="svcline"><span class="svclbl">Music service</span>${svcPicker("inline")}</div>`);
}
// Key artists, with the style in the heading so the row says whose list this is when you
// have scrolled past the name.
function artistsSect(n,who,artistsHtml){
  if(!who.length) return "";
  const all=artistAll(n);
  return sect("artists","Key "+n.name+" Artists", artistsHtml,
    `<span class="sectaside">${all.length}</span>`, "artists");
}
// ---------- Across styles ----------
// A crossing is a listening path, not a second playlist for this style, so it says what
// it is and then names the other panels it sits on. Those names are the point: they are
// where the path goes next.
function acrossSect(n){
  const xs=xplayFor(n.id);
  if(!xs.length) return "";
  const rows=xs.map(x=>xcard(x,n.id)).join("");
  return sect("across","Across Styles",
    `<p class="note secintro">Playlists that connect ${esc(n.name)} with other sounds.</p>${rows}`);
}
// One crossing as a card: art, title with Listen beside it, its note, and the styles it
// sits on. On a style's panel that is every style but this one ("Also on"); on a
// collection's page it is all of them ("On").
function xcard(x,here){
  const others=x.styles.filter(s=>s!==here && byId[s]);
  // one line of small inline links rather than a tap-high button each: nine styles
  // stacked four rows deep made every crossing as tall as a screen
  // and four of them before "+5 more", which opens the rest in place
  const SEP=`<span class="xsep" aria-hidden="true"> \u00b7 </span>`, SHOW=4;
  const go=s=>`<button type="button" class="xgo" data-go="${esc(s)}">${esc(byId[s].name)}</button>`;
  const cut=others.length>SHOW+1 ? SHOW : others.length;
  const links=others.slice(0,cut).map(go).join(SEP)
    + (cut<others.length
      ? `<span class="xrest" hidden>${SEP}${others.slice(cut).map(go).join(SEP)}</span>`
        + ` <button type="button" class="xmore" data-xmore aria-label="Show ${others.length-cut} more styles">+${others.length-cut} more</button>`
      : "");
  const ini=initials(x.title);
  const art = x.art
    ? `<img class="xcov" src="${XPLAY_DIR}${encodeURIComponent(x.id)}${ART_EXT}" alt=""`
      + ` loading="lazy" decoding="async" data-c="${esc(x.c||"")}" data-ini="${esc(ini)}">`
    : `<span class="xcov pcovph" aria-hidden="true"${x.c?` style="--c:${esc(x.c)}"`:""}>`
      + `<b>${esc(ini)}</b></span>`;
  // Listen is the round button the collections use, beside the title, so the row is
  // the playlist and the button plays it, instead of a link of its own under everything
  return `<div class="xrow">${art}<div class="xtx">`
    + `<div class="xhd"><b class="xttl">${esc(x.title)}</b>`
    + `<a class="xopen pl" target="_blank" rel="noopener" data-lbl="Listen" data-short`
    + ` data-ap="${x.ap?esc("https://music.apple.com"+x.ap):""}" data-spid="${esc(x.sp||"")}" data-qb="${esc(qbPlay(x.qb||""))}" data-yt="${esc(ytPlay(x.yt||""))}"`
    + ` data-style="${esc(x.title)}">${HEADPH}<span class="plsvc"></span>${UPRIGHT}</a></div>`
    + (x.note?`<span class="xnote">${esc(x.note)}</span>`:"")
    + (links?`<p class="xlinks"><span class="xalso">${here?"Also on":"On"} </span>${links}</p>`:"")
    + `</div></div>`;
}
// ---------- Explore the connections ----------
// The lineage was inside the title, which made the map's own relationships a menu you had
// to know was there, and put them in the same control as Back. They are a section now,
// and Back is left to mean only where you have been.
function linksSect(n,anc,desc){
  const from=[...n.parents].sort(byYear), led=[...n.children].sort(byYear);
  if(!from.length && !led.length) return "";
  // Two cards side by side and nothing else: what came before on the left, what came
  // after on the right, the way the map reads. No column headings, no "In all" line under
  // them and no fold: the arrow on every row says which way it goes, and each list keeps
  // its name for a screen reader.
  const col=(cls,label,arrow,ids,none)=>`<div class="cxcol" role="group" aria-label="${esc(label)}">`
    + (ids.length
      // each row: the style's art without its title (the name is beside it), the name,
      // the year under it, and an arrow pointing back for before and on for after
      ? `<div class="listgrp sep cxlist">${ids.map(i=>`<button type="button" class="listrow cxgo ${cls}" data-go="${esc(i)}">`
          + `<span class="cxart">${cover(i,byId[i],true,true)}</span>`
          + `<span class="lrtx"><span class="lrlbl nm">${esc(byId[i].name)}</span>`
          + `<small class="lrsub cxyr">${byId[i].year<1950?esc(byId[i].disp):byId[i].year}</small></span>`
          + (arrow==="from"?CXROWL:CXROWR) + `</button>`).join("")}</div>`
      : `<p class="cxnone">${none}</p>`)
    + `</div>`;
  const n2=from.length+led.length;
  return sect("connections","Explore the Connections",
    `<div class="cxwrap">${col("cxfrom","Before this style","from",from,"Nothing earlier in the atlas.")}`
    + `${col("cxled","After this style","led",led,"Nothing later in the atlas yet.")}</div>`,
    `<span class="sectaside">${n2} ${n2===1?"style":"styles"}</span>`);
}
// ---------- Go deeper, grouped by what it is ----------
// One list of mixed media made you read every row to find the podcast. Grouped and
// folded, the format is the first thing you choose and the shelf stays short.
const DEEPGRP=[
  ["read","Read","Articles and books",["read","book"]],
  ["watch","Watch","Videos",["watch","look"]],
  ["listen","Listen","Podcasts",["listen"]],
  ["site","Browse","Websites and archives",["site"]]
];
// Every medium a group claims. A row whose type is in none of them used to be dropped
// without a word, and if that was every row on a style the whole section went with it.
const DEEPTYPES=new Set(DEEPGRP.reduce((a,g)=>a.concat(g[3]),[]));
function deepSect(n){
  const rows=(typeof READ!=="undefined" && READ[n.id]) || [];
  const fold=(label,sub,mine)=>
    `<details class="xfold deepfold" open><summary><span class="dgl">${esc(label)}</span>`
    + `<span class="dgs">${esc(sub)}</span><span class="dgn">${mine.length}</span>${FOLDTRI}</summary>`
    + `<div class="xfoldb"><div class="reads">${mine.map(readRow).join("")}</div></div></details>`;
  const folds=DEEPGRP.map(([k,label,sub,types])=>{
    const mine=rows.filter(r=>types.indexOf(r[7])>=0);
    if(!mine.length) return "";
    // open, where the connections above are shut: nine sources at most, and a title you
    // can read is the thing itself rather than a way to somewhere else
    return fold(label,sub,mine);
  }).join("");
  // anything no group claims still gets shown. test/read.test.js keeps this empty, so
  // seeing it means a new medium arrived without a group to live in.
  const spare=rows.filter(r=>!DEEPTYPES.has(r[7]));
  // the way more of these arrive: a link out to the suggestion form, with this style
  // already filled in. It opens on its own so the map keeps its place underneath.
  const sug = `<a class="deepsug" href="suggest.html?s=${encodeURIComponent(n.id)}" target="_blank" rel="noopener">`
    + `<i class="dsi"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10 4.5v11M4.5 10h11"/></svg></i>`
    + `<span>Suggest something</span></a>`;
  // Always a section, on all of them. It appeared on 125 styles and was missing from the
  // other 336, which are precisely the ones with nothing yet and so the ones where the
  // way to add the first thing matters most.
  const body = rows.length
    ? folds + (spare.length?fold("More","Not filed under a medium yet",spare):"") + sug
    : `<p class="note deepnone">Nothing here yet.</p>` + sug;
  return sect("read","Go Deeper", body,
    rows.length?`<span class="sectaside">${rows.length} ${rows.length===1?"source":"sources"}</span>`:"");
}
function panel(n,anc,desc){
  const who=n.whoList||[];
  const artistsHtml = `<div class="whorow acrow">${who.map(amCirc).join("")}</div>`;
  resetPages();
  $("panelBody").innerHTML = PHEAD + `<div class="more">
    ${styleHead(n)}
    ${startSect(n)}
    ${artistsSect(n,who,artistsHtml)}
    ${acrossSect(n)}
    ${inModesSect(n)}
    ${linksSect(n,anc,desc)}
    ${deepSect(n)}
    ${shareBtn(n)}</div></div>`;
  wrapStack(panelCard());
  paintPlay();
}
$("panel").addEventListener("change",e=>{
  const t=e.target; if(!t) return;
  if(t.classList.contains("svcsel")){ setSvc(t.value); return; }
  // both sorts swap what is on screen rather than rebuilding the page, which would throw
  // the scroll away: re-sorting is for looking at the same set again. The heading is
  // rebuilt too, because the picker's own label is the thing that says where you are.
  if(t.classList.contains("tsortsel")){
    setTopSort(t.value);
    const page=t.closest(".ppage");
    const list=page&&page.querySelector(".toplist");
    const head=page&&page.querySelector(".secthead.picksort");
    if(list) list.outerHTML=topListHtml();
    if(head) head.outerHTML=topSortHtml();
    return; }
  if(t.classList.contains("psortsel")){
    setPickSort(t.value);
    const page=t.closest(".ppage");
    const list=page&&page.querySelector(".picks");
    const m=page && typeof MODES!=="undefined"
      && MODES.find(x=>"mode:"+x[0]===page.dataset.p);
    // the heading is left as it is: its picker already shows the choice and the count does
    // not change with the order. It was rebuilt through pickSortHead(), which called itself
    // and threw on every change of sort.
    if(list&&m){ list.innerHTML=modePicks(m); amUpgrade(); syncPickTop(page,m); }
    return; }
});
// What's Current changes how many there are, so the count and Surprise Me's line are
// rewritten in place. Only their text: rebuilding the heading would take the open select
// out from under the person using it.
function syncPickTop(page,m){
  const n=(pickFilt()!=="all" && shownPicks(m).length) || m[4].filter(([id])=>byId[id]).length;
  page.querySelectorAll("[data-pickfilt]").forEach(b=>{ const on=String(b.dataset.pickfilt===pickFilt());
    b.setAttribute("aria-pressed",on); b.setAttribute("aria-checked",on); });
  const tr=page.querySelector(".pkfilt.gens");
  if(tr) tr.style.setProperty("--gi",GENSTOPS.findIndex(g=>g[0]===pickFilt()));
  // and the menu's own label, which the select under it does not redraw
  const sel=page.querySelector(".psortsel"), x=sel&&sel.parentElement.querySelector(".sortx");
  const o=PICKSORTS.find(p=>p[0]===pickSort());
  if(x&&o) x.textContent=o[1];
  if(sel) sel.setAttribute("aria-label",`Sort this collection. Currently ${o?o[1]:""}.`);
  const c=page.querySelector(".pkcount");
  if(c){ c.textContent=n; c.setAttribute("aria-label",n+" styles"); }
  const s=page.querySelector(".modetop [data-pickany]");
  if(s){ const sub=s.querySelector(".lrsub"); if(sub) sub.textContent=`One of these ${n}, at random`;
    const lab=`Open one of these ${n} styles, chosen at random`;
    s.setAttribute("aria-label",lab); s.setAttribute("title",lab); }
}
function clearNav(m){
  if(m._home){ m._home.appendChild(m); m._home=null; }
  m.style.cssText="";
}
function placeNav(btn,m){
  if(!m._home){ m._home=m.parentNode; document.body.appendChild(m); }
  // outside the panel it would lose the family tint, so carry those values across
  const pan=$("panel");
  if(pan){ const cs=getComputedStyle(pan);
    ["--panel","--fg","--muted","--line","--ink","--tint","--acc"].forEach(v=>{
      const val=cs.getPropertyValue(v); if(val) m.style.setProperty(v,val.trim()); }); }
  const b=btn.getBoundingClientRect();
  const led=!!(m._home&&m._home.classList.contains("nav-led"));
  const gap=6, edge=10;
  const below=innerHeight-b.bottom-gap-edge, above=b.top-gap-edge;
  // a bottom sheet leaves no room beneath it, so flip the menu over the map
  const up = below<220 && above>below;
  m.style.position="fixed";
  if(up){ m.style.bottom=Math.round(innerHeight-b.top+gap)+"px"; m.style.top="auto";
          m.style.maxHeight=Math.max(150,Math.round(above))+"px"; }
  else  { m.style.top=Math.round(b.bottom+gap)+"px"; m.style.bottom="auto";
          m.style.maxHeight=Math.max(150,Math.round(below))+"px"; }
  m.style.right="auto";
  m.style.left="0px";                       // measure at a known origin before placing
  // a menu hanging off a full-width list row looked detached at its own natural width:
  // it takes the row's instead, so it reads as that row opening rather than as a popup
  // .navmenu caps itself at 300px for a pill-sized button; a list row is wider than that,
  // so the cap has to come off with the width
  // a row's menu takes the row's width; the title's takes the card's, since two columns
  // need more than the name is wide
  const card=btn.closest(".pcard");
  const w0 = btn.classList.contains("listrow") ? Math.round(b.width)
    : btn.classList.contains("navttl") && card ? Math.round(card.getBoundingClientRect().width)
    : 0;
  m.style.width = w0 ? w0+"px" : "";
  m.style.maxWidth = w0 ? "none" : "";
  const w=m.offsetWidth;
  const cb = btn.classList.contains("navttl") && card ? card.getBoundingClientRect() : null;
  const want = cb ? cb.left : led ? b.right-w : b.left;
  const max = innerWidth-edge-w, min = edge;
  m.style.left=Math.round(max<min ? min : Math.min(Math.max(want,min),max))+"px";
}
function closeNav(except){
  document.querySelectorAll(".navmenu").forEach(m=>{
    const w=m._home||m.parentNode;
    if(w===except) return;
    if(m.parentNode===document.body && w && !w.isConnected){ m.remove(); return; }
    const b=w&&w.querySelector("[data-menu]");   // .navbtn, .listrow or the title
    m.hidden=true; if(b) b.setAttribute("aria-expanded","false");
    clearNav(m);
  });
}
document.addEventListener("click",e=>{ if(!e.target.closest(".navwrap") && !e.target.closest(".navmenu")) closeNav(); });
// menu items no longer sit inside #panel, so they need their own handler
document.addEventListener("click",e=>{
  const pb=e.target.closest(".navmenu [data-plbr]");
  if(pb){ const m=pb.closest(".navmenu"); m.innerHTML=plStylesHtml(pb.dataset.plbr); m.scrollTop=0; return; }
  const pk=e.target.closest(".navmenu [data-plback]");
  if(pk){ const m=pk.closest(".navmenu"); m.innerHTML=plMenuHtml(); m.scrollTop=0; return; }
  const fb=e.target.closest(".navmenu [data-fambr]");
  if(fb){ const m=fb.closest(".navmenu"); m.innerHTML=famStylesHtml(fb.dataset.fambr); m.scrollTop=0; return; }
  const bk=e.target.closest(".navmenu [data-brback]");
  if(bk){ const m=bk.closest(".navmenu"); m.innerHTML=famMenuHtml(); m.scrollTop=0; return; }
});
document.addEventListener("click",e=>{
  const g=e.target.closest(".navmenu [data-go]"); if(!g) return;
  e.preventDefault(); closeNav(); select(g.dataset.go); panelTop();
});
addEventListener("keydown",e=>{ if(e.key==="Escape") closeNav(); });
addEventListener("resize",()=>closeNav());
$("panel").addEventListener("click",e=>{
  const mb=e.target.closest("[data-menu]");
  if(mb){ const w=mb.closest(".navwrap");
    // while open the menu lives on <body>, so it is not under its wrapper any more
    const m=w&&(w.querySelector(".navmenu")
      || [...document.querySelectorAll("body > .navmenu")].find(x=>x._home===w));
    if(!m) return;
    const open=m.hidden;
    if(open && m.dataset.br==="fams") m.innerHTML=famMenuHtml();   // never reopen mid-drill
    if(open && m.dataset.br==="pl") m.innerHTML=plMenuHtml();
    closeNav(open?w:null);
    m.hidden=!open; mb.setAttribute("aria-expanded",String(open));
    if(open) placeNav(mb,m); else clearNav(m);
    return; }
  if(e.target.closest("#ptoggle")||e.target.closest("#grab")) return;   // the handle runs its own tap/drag logic
  const sv=e.target.closest("[data-svc]"); if(sv){ setSvc(sv.dataset.svc); return; }
  { const xm=e.target.closest("[data-xmore]");
    if(xm){ e.preventDefault(); const r=xm.parentNode.querySelector(".xrest");
      if(r) r.hidden=false; const f=r&&r.querySelector(".xgo"); xm.remove(); if(f) f.focus(); return; } }
  { const sv=e.target.closest("[data-save]");
    if(sv){ e.preventDefault(); e.stopPropagation(); paintSave(sv,toggleCrate(sv.dataset.save)); return; } }
  { const ca=e.target.closest("[data-crateadd]");
    if(ca){ e.preventDefault();
      const k=addToCrate(ca.dataset.crateadd.split(",")), l=ca.querySelector(".shlbl");
      ca.classList.add("done");
      if(l) l.textContent = k ? "Added "+k+" to your crate" : "Already in your crate";
      return; } }
  { const cc=e.target.closest("[data-crateclear]");
    if(cc){ e.preventDefault();
      if(confirm("Clear your saved styles and everything you’ve opened? This can’t be undone.")){
        crateWrite(CRATE_KEY,[]); crateWrite(SEEN_KEY,{});
        const list=cc.closest(".cratelist"); if(list) list.outerHTML=cratePageHtml(); }
      return; } }
  { const pg=e.target.closest("[data-page]");
    if(pg){ e.preventDefault(); pushPage(pg.dataset.page); return; } }
  { const hp=e.target.closest("[data-hitpg]");
    if(hp){ const r=hp.parentElement.querySelector(".hitrail");
      r.scrollBy({left:+hp.dataset.hitpg*r.clientWidth*0.85,behavior:reduce?"auto":"smooth"}); return; } }
  { const yb=e.target.closest("[data-year]");
    if(yb){ e.preventDefault(); openYear(+yb.dataset.year); return; } }
  { const yn=e.target.closest("[data-yearnow]");
    if(yn){ e.preventDefault(); openYear(viewYear()); return; } }
  // one of this collection, rather than one of the map: the point of standing in a
  // collection is that everything in it already fits
  // the generation switch, and Show All under a narrowed list, which is the same
  // switch reached from the bottom
  { const pa=e.target.closest("[data-pickfilt],[data-pickall]");
    if(pa){ e.preventDefault();
      const v=pa.dataset.pickfilt||"all";
      const page=pa.closest(".ppage"), list=page&&page.querySelector(".picks");
      const m=page && typeof MODES!=="undefined" && MODES.find(x=>"mode:"+x[0]===page.dataset.p);
      if(v!==pickFilt()){ setPickFilt(v);
        if(list&&m){ list.innerHTML=modePicks(m); amUpgrade(); syncPickTop(page,m); } }
      if(pa.dataset.pickall){ const sw=page&&page.querySelector('[data-pickfilt="all"]'); if(sw) sw.focus({preventScroll:true}); }
      return; } }
  { const pa=e.target.closest("[data-pickany]");
    if(pa){ e.preventDefault();
      const m=typeof MODES!=="undefined" && MODES.find(x=>x[0]===pa.dataset.pickany);
      const narrow=m && pickFilt()!=="all" ? shownPicks(m).map(([id])=>id) : [];
      const pool=m ? (narrow.length ? narrow : m[4].map(([id])=>id)).filter(id=>byId[id] && id!==state.sel) : [];
      const pick=pool[Math.floor(Math.random()*pool.length)];
      if(pick){ closeNav(); surpriseFrom(pool,pick); select(pick); panelTop(); } return; } }
  { const rr=e.target.closest("[data-random]");
    if(rr){ const pool=nodes.filter(n=>n.id!==state.sel);
      const pick=pool[Math.floor(Math.random()*pool.length)];
      if(pick){ closeNav(); surpriseFrom(pool.map(n=>n.id),pick.id); select(pick.id); panelTop(); } return; } }
  { const ag=e.target.closest("#panelAgain");
    if(ag){ e.preventDefault(); const pick=surpriseNext();
      if(pick){ closeNav(); select(pick,{again:true}); panelTop(); } return; } }
  // the sort swaps the rows where they stand rather than rebuilding the page: a rebuild
  // would throw away the scroll position, and the whole point of re-sorting is to look
  // at the same set from somewhere else
  { const md=e.target.closest("[data-mode]");
    if(md){ e.preventDefault(); pushPage("mode:"+md.dataset.mode); return; } }
  const fm=e.target.closest("[data-fam]");
  if(fm){ // jump to the family by selecting its most influential style, so the map centres and its lineage draws
    const k=fm.dataset.fam;
    const pick=nodes.filter(x=>x.fam===k).sort((x,y)=>y.children.length-x.children.length||x.year-y.year)[0];
    if(pick){ select(pick.id,{scroll:true,smooth:!reduce}); panelTop(); }
    return; }
  // a row that names a style navigates to it even on a minimised sheet, which is
  // otherwise tap-anywhere-to-open: the mode picks sit there, and expanding the panel
  // is not what tapping a named style asks for
  const g0=e.target.closest("[data-go]");
  if(g0){ closeNav(); select(g0.dataset.go); panelTop(); return; }
  // before tap-anywhere-to-open, or closing a minimised sheet opens it instead
  if(e.target.closest("[data-dismiss]")){ dismissSheet(); return; }
  if(!OPEN && OVERLAY){ if(!e.target.closest("a")) setOpen(true); return; }   // only the minimised sheet is tap-to-open
  { const ac=e.target.closest("[data-aboutcopy]");
    if(ac){ copyAbout(ac); return; } }
  { const ss=e.target.closest("[data-sharesheet]");
    if(ss){ openShareSheet(ss); return; } }
  { const sb=e.target.closest("[data-share]");
    if(sb){ shareSel(sb); return; } }
  if(e.target.closest("[data-close]")){ closePanel(); return; }
  const m=e.target.closest("[data-mode]"); if(m){ state.mode=m.dataset.mode; select(state.sel,{scroll:false}); }
});
$("lanes").addEventListener("click",e=>{ const l=e.target.closest(".lane"); if(!l) return; const lane=lanes.find(x=>x.k===l.dataset.fam); if(lane) scroller.scrollTo({top:Math.max(0,lane.y0-8),behavior:reduce?"auto":"smooth"}); });
// Desktop: a faint line and the year follow the pointer across the map, so the scale can
// be read anywhere, not only at the top. A mouse only; on touch there is no hover.
(function(){
  const sc=$("scroller"), fine=matchMedia("(hover:hover) and (pointer:fine)");
  let raf=0, lx=null;
  const show=()=>{ raf=0; const ln=document.getElementById("yrhov");
    if(lx==null || document.body.classList.contains("panning")){ axisPill("axhov",null); if(ln) ln.setAttribute("visibility","hidden"); return; }
    const y=yearAt(lx); if(y==null || y>END){ axisPill("axhov",null); if(ln) ln.setAttribute("visibility","hidden"); return; }
    const t = y<1950 ? Math.round(y/5)*5+"s" : String(Math.round(y));
    axisPill("axhov",lx,t,"axhov");
    if(ln){ ln.setAttribute("x1",lx); ln.setAttribute("x2",lx); ln.removeAttribute("visibility"); } };
  sc.addEventListener("pointermove",e=>{ if(e.pointerType!=="mouse" || !fine.matches) return;
    const r=sc.getBoundingClientRect(); lx=e.clientX-r.left+sc.scrollLeft;
    if(!raf) raf=requestAnimationFrame(show); },{passive:true});
  sc.addEventListener("pointerleave",()=>{ lx=null; if(!raf) raf=requestAnimationFrame(show); });
})();
// The names a style is known by: the artists its note leads with, then its other key
// artists. Worked out once; the panel and the hover card both read it.
function noteWho(n){
  if(n.whoList) return n.whoList;
  const fromNote=n.note.replace(/^[^:]{0,40}:\s*/,"").split(/;|\s·\s/)[0].replace(/\s*\([^)]*\)/g,"").replace(/'[^']*'/g,"").replace(/\s+,/g,",").replace(/,\s*,/g,",").replace(/\s{2,}/g," ").trim().replace(/^,|,$/g,"");
  // a note that is just a list of names becomes the artist list; prose stays a note
  // "binti" for Swahili names (Siti binti Saad); a capital with an accent (Étoile) counts
  const JOIN=new Set(["in","the","of","and","a","an","on","at","for","to","de","la","le","du","des","el","y","binti"]);
  const titleish = s=>{ const w=s.split(/\s+/); return w.length<=6 && w.every(x=> x==="&" || x==="+" || /^[("\u2018\u201c]*[\p{Lu}0-9]/u.test(x) || JOIN.has(x.toLowerCase().replace(/[^a-z]/g,""))); };
  const items = fromNote ? fromNote.split(",").map(s=>s.trim()).filter(Boolean) : [];
  const prose = /(?:^|\s)[a-z]+ed\b.*\bin\b/.test(fromNote||"")            // lowercase verb: prose, not a name
    || /\bvia\b|\bfrom\b|\bscene\b|\bera\b|\bstyle\b|\bmusic\b/i.test(fromNote||"");
  const looksLikeArtists = items.length>=1 && !prose && items.every(titleish);
  // Notes often open with where a style came from: "UK; named by Whistla 2009" or
  // "Johannesburg; three kicks per bar". The head before the semicolon is usually the
  // artist list, so that is what this reads, and a place at the front was being drawn as
  // a key artist. A single-word rule would have been wrong: Nirvana, Prince, Chic, Burial
  // and 240 others are one word. So the places are named instead.
  const PLACE=/^(UK|US|USA|US\/UK|Japan|Ghana|Trinidad|Jamaica|Dominican|Rotterdam|Durban|Johannesburg|Lagos|Medellín|Berlin\/Milan|Goa|India|South Africa|1080p)$|-led$|^(UK|US|USA) \S+$/i;   // and "UK 90s", "US SoundCloud": a place and a time or a site, not a name
  n.noteNames = looksLikeArtists ? fromNote.split(",").map(s=>s.trim().replace(/\s+in the (US|UK)$/,"")).filter(x=>x&&!PLACE.test(x)) : [];
  n.prose = looksLikeArtists ? "" : (n.note||"");
  n.whoList = [...new Set([...n.noteNames,...n.artists])];
  return n.whoList;
}
// Desktop: resting the pointer on a style shows a small card beside it: its art, family and
// year, the one-line description if it has one, and its key artists. A preview
// only: it takes no clicks, selects nothing and goes the moment the pointer leaves, the map
// moves, or anything is pressed. Not for the open style, whose panel already says all this.
(function(){
  const sc=$("scroller"), fine=matchMedia("(hover:hover) and (pointer:fine)");
  let el=null, cur=null, t=0;
  function hide(){ clearTimeout(t); cur=null; if(el){ el.remove(); el=null; } lift(null); }
  // The style under the pointer, and the styles it came from and led to, come up to full
  // strength with the lines between them, at once and over whatever the map is dimming
  // for a selection or a collection preview. The card is the slower, fuller answer.
  let lit=null;
  function lift(id){
    if(id===lit) return; const svg=$("chart");
    svg.querySelectorAll(".hv,.hvn,.hve").forEach(x=>x.classList.remove("hv","hvn","hve"));
    svg.classList.toggle("hov",!!id); lit=id; if(!id || !byId[id]) return;
    const n=byId[id], near=new Set([...n.parents,...n.children]);
    svg.querySelectorAll(".n").forEach(g=>{ const k=g.dataset.id;
      if(k===id) g.classList.add("hv"); else if(near.has(k)) g.classList.add("hvn"); });
    svg.querySelectorAll(".e").forEach(e=>{ if(e.dataset.p===id||e.dataset.c===id) e.classList.add("hve"); });
  }
  function show(id,g,touch){
    const n=byId[id]; if(!n) return; clearTimeout(t); if(el){ el.remove(); el=null; } cur=id;   // the card only: the lift stays
    const d=(typeof DESC!=="undefined"&&DESC[id])||"";
    // who to listen for, rather than the lineage the map already draws
    const who=noteWho(n).slice(0,5);
    el=document.createElement("div"); el.className="hovcard"; el.setAttribute("aria-hidden","true");
    el.style.setProperty("--c",FAM[n.fam].c);
    el.innerHTML=`<div class="hchead">${cover(id,n,true,true)}<div><div class="hcname">${esc(n.name)}</div>`
      +`<div class="hcmeta">${esc(FAM[n.fam].short)} · ${esc(n.year<1950?n.disp:String(n.year))}${hasPlay(id)?` · <span class="hcplay">Playlist</span>`:""}</div></div></div>`
      +(d?`<p class="hcdesc">${esc(d)}</p>`:"")
      +(who.length?`<div class="hcrel"><b>Key artists</b><span>${who.map(esc).join(", ")}</span></div>`:"");
    document.body.appendChild(el);
    // to the right of the name if it fits. Otherwise below it, or above: lines come in from
    // the left and leave to the right, so over or under the name covers the fewest of them.
    // The left side is the last resort.
    const r=g.getBoundingClientRect(), m0=sc.getBoundingClientRect(), w=el.offsetWidth, h=el.offsetHeight, gap=12;
    // on a phone the sheet covers the bottom of the map, so the card stays above it
    const pn=$("panel"), pt=touch&&pn ? pn.getBoundingClientRect().top : Infinity;
    const m={left:m0.left,right:m0.right,top:m0.top,bottom:Math.min(m0.bottom,pt)};
    const clampX=v=>Math.max(m.left+8,Math.min(v,m.right-8-w)), clampY=v=>Math.max(m.top+8,Math.min(v,m.bottom-8-h));
    let x, y;
    // A finger covers the name and everything under it, so on touch the card goes above,
    // then below, and only then beside
    if(touch && r.top-gap-h>=m.top+8){ x=clampX(r.left+r.width/2-w/2); y=r.top-gap-h; }
    else if(touch && r.bottom+gap+h<=m.bottom-8){ x=clampX(r.left+r.width/2-w/2); y=r.bottom+gap; }
    else if(r.right+gap+w<=m.right-8){ x=r.right+gap; y=clampY(r.top+r.height/2-h/2); }
    else if(r.bottom+gap+h<=m.bottom-8){ x=clampX(r.left-16); y=r.bottom+gap; }
    else if(r.top-gap-h>=m.top+8){ x=clampX(r.left-16); y=r.top-gap-h; }
    else { x=clampX(r.left-gap-w); y=clampY(r.top+r.height/2-h/2); }
    el.style.left=Math.round(x)+"px"; el.style.top=Math.round(y)+"px";
  }
  sc.addEventListener("pointerover",e=>{
    if(e.pointerType!=="mouse" || !fine.matches || OVERLAY) return;
    const g=e.target.closest && e.target.closest("#chart .n"); if(!g) return;
    const id=g.dataset.id; if(id===cur) { clearTimeout(t); return; }
    if(STEP || document.body.classList.contains("panning")){ hide(); return; }
    lift(id===state.sel?null:id);
    if(id===state.sel){ clearTimeout(t); if(el){ el.remove(); el=null; } cur=null; return; }
    clearTimeout(t);
    // moving from one style straight to the next swaps at once; the first one waits a beat,
    // so a pointer just crossing the map does not flash cards on the way
    if(el) show(id,g); else t=setTimeout(()=>show(id,g),320);
  });
  sc.addEventListener("pointerout",e=>{ const g=e.target.closest && e.target.closest("#chart .n"); if(!g) return;
    const to=e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest("#chart .n");
    if(to!==g){ clearTimeout(t); if(el) t=setTimeout(hide,80); else { cur=null; if(!to) lift(null); } } });
  sc.addEventListener("pointerleave",e=>{ if(e.pointerType==="mouse") hide(); });
  sc.addEventListener("pointerdown",hide);
  // Touch: there is no hover, so pressing and holding a style is the preview. The card and
  // the lift show while the finger stays down and go when it lifts, and lifting does not
  // open the style: a held press was a look, not a tap. Moving the finger is a pan, which
  // cancels it before it starts.
  let hold=0, held=false, hx=0, hy=0;
  const unhold=()=>{ clearTimeout(hold); hold=0; if(held){ hide(); } };
  sc.addEventListener("pointerdown",e=>{
    if(e.pointerType!=="touch") return;
    held=false; clearTimeout(hold);   // a held press with no click after it must not eat the next tap
    if(STEP) return;
    const g=e.target.closest && e.target.closest("#chart .n"); if(!g) return;
    hx=e.clientX; hy=e.clientY;
    hold=setTimeout(()=>{ hold=0; held=true;
      const id=g.dataset.id; lift(id); show(id,g,true);
      try{ const s=getSelection(); if(s && s.rangeCount) s.removeAllRanges(); }catch(x){}
      if(navigator.vibrate) try{ navigator.vibrate(8); }catch(x){} },420);
  });
  sc.addEventListener("pointermove",e=>{
    if(e.pointerType!=="touch") return;
    if(hold && Math.hypot(e.clientX-hx,e.clientY-hy)>8){ clearTimeout(hold); hold=0; }
  });
  ["pointerup","pointercancel"].forEach(k=>sc.addEventListener(k,e=>{ if(e.pointerType==="touch") unhold(); }));
  // the click that follows a held press is swallowed, before the map's own click handler
  sc.addEventListener("click",e=>{ if(held){ held=false; e.stopPropagation(); e.preventDefault(); } },true);
  // Android opens a context menu on a long press, iOS a callout; neither belongs on a node
  sc.addEventListener("contextmenu",e=>{ if(e.target.closest && e.target.closest("#chart .n")) e.preventDefault(); });
  sc.addEventListener("scroll",hide,{passive:true});
  sc.addEventListener("wheel",hide,{passive:true});
  document.addEventListener("keydown",hide,true);
  addEventListener("resize",hide);
})();
// Tap a year on the timeline for that year's page. The axis sits inside the scroller, so
// its box already moves with the map and the year is read straight off the tap.
$("axis").addEventListener("click",e=>{
  const r=e.currentTarget.getBoundingClientRect(), y=yearAt(e.clientX-r.left);
  if(y==null || y>END+0.5) return;
  openYear(y);
});
// picking another style keeps the card as it is; empty space collapses it, then clears the selection
$("chart").addEventListener("click",e=>{
  const g=e.target.closest(".n");
  if(g){ select(g.dataset.id,{scroll:true,smooth:!reduce,keepPlace:true}); if(OPEN) $("panel").scrollTop=0; return; }
  if(OPEN){ closePanel(); return; }
  if(state.sel) clearSel();
});
function clearSel(){
  peekEnd();
  closeNav();
  if(state.sel && !GOINGBACK) pushTrail();
  state.sel=null; paintYear();
  const svg=$("chart"); svg.classList.remove("sel");
  svg.querySelectorAll(".n.on,.n.cur").forEach(g=>g.classList.remove("on","cur"));
  svg.querySelectorAll(".e.on,.e.dir").forEach(e=>e.classList.remove("on","dir"));
  $("lanes").querySelectorAll(".lane.dim").forEach(l=>l.classList.remove("dim"));
  setHash(""); syncShare();
  emptyPanel(); syncBack();
}
// ---------- "open in Safari" ----------
// Add to Home Screen exists in Safari and nowhere else on iOS, so someone reading the
// install steps from Chrome, or from the browser inside Instagram or Slack, cannot follow
// them. A web page cannot choose a browser on a desktop, but both phone platforms have a
// scheme that can, so offer it to the people the steps do not work for.
// Every shared link names the site, not the address the page happens to be open at. A
// link built from location travels as whatever host made it: offshoots.netlify.app, a
// deploy preview, a file:// path, which is a link nobody else can follow. The hash is
// the only part that varies.
const SITE="https://musicatlas.us/";
function hereURL(){ return SITE; }
const UA = navigator.userAgent;
function isiOS(){ return /iPad|iPhone|iPod/.test(UA) ||
  (navigator.platform==="MacIntel" && navigator.maxTouchPoints>1); }   // iPadOS claims to be a Mac
function isAndroid(){ return /Android/.test(UA); }
// every iOS browser is WebKit, so Safari is told apart by what it is not: the other
// browsers' own tokens, and the in-app views, which carry no Version/ at all
function isSafari(){ return /Version\/[\d.]+/.test(UA) && /Safari/.test(UA) &&
  !/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|YaBrowser|DuckDuckGo|Instagram|FBAN|FBAV|FBIOS|Line\/|MicroMessenger|Snapchat/.test(UA); }
function isChrome(){ return /Chrome\//.test(UA) && !/EdgA?\/|OPR\/|SamsungBrowser|YaBrowser|DuckDuckGo/.test(UA); }
function installed(){ try{ return navigator.standalone===true ||
  matchMedia("(display-mode: standalone)").matches; }catch(e){ return false; } }
// the HTML for the row, or "" when the reader is already where they need to be
function openInRow(){
  const u=hereURL();
  // the schemes take the page's own protocol, but a file:// copy has no browser to open
  if(!/^https?:/.test(u) || installed()) return "";          // nothing to offer, or already added
  let href="", app="", note="";
  if(isiOS() && !isSafari()){
    href="x-safari-"+u; app="Safari";
    // on iOS this is not a preference: no other browser has the item at all
    note="You are not in Safari, and Add to Home Screen exists nowhere else on iOS. "
       + "If the button does nothing, tap <b>Share</b> and choose <b>Open in Safari</b>, which always works.";
  } else if(isAndroid() && !isChrome()){
    href="intent://"+u.replace(/^https?:\/\//,"")+"#Intent;scheme="+location.protocol.replace(":","")+";package=com.android.chrome;"
       + "S.browser_fallback_url="+encodeURIComponent(u)+";end";
    app="Chrome";
    // unlike iOS, the browser you are in can almost certainly do this itself
    note="Your own browser can install this too, under its own menu. The steps below describe Chrome, "
       + "which is the one most people have.";
  } else return "";
  return '<p class="openin"><a href="'+href+'" rel="nofollow"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 3h6v6"/><path d="M17 3l-8 8"/><path d="M15 12v4.2A1.8 1.8 0 0 1 13.2 18H4.8A1.8 1.8 0 0 1 3 16.2V7.8A1.8 1.8 0 0 1 4.8 6H9"/></svg><span>Open this page in '+app+'</span></a></p>'
   + '<p class="opennote">'+note+'</p>';
}

// the Share sheet is where Add to Home Screen lives, so on a browser that can open it
// from script there is no reason to send anyone off to find the button themselves
function canShareSheet(){ return !!(navigator.share && isiOS()); }
function shareStep(){ return canShareSheet()
  ? '<button type="button" class="sheetbtn" data-sharesheet>'+SHAREGLYPH+'<span>Open the Share sheet</span></button>'
  : ""; }
function openShareSheet(btn){
  const lbl=btn.querySelector("span");
  navigator.share({title:"Music Atlas", url:hereURL()}).catch(()=>{
    // a dismissed sheet rejects exactly like a refused one, so only say something
    // if it is still here to be said to
    if(lbl) lbl.textContent="Use the Share button at the bottom of the screen";
  });
}

// ---------- sharing ----------
// every style has a URL: the page plus #id, which boot() already reads back
function styleURL(id){ return SITE + "#" + hashOf(id); }
// "about" is the one hash that is not a style id
const ABOUT_HASH="about", INSTALL_HASH="install", MODES_HASH="modes", PICKS_HASH="picks";
// The Roots page was at #roots, which is also Roots Reggae's id and so its share link:
// arriving on it opened the page and never the style. A style's link wins now, and the
// page has an address no style can have.
const ROOTS_HASH="roots-of-the-map";
// The hashes that open a page rather than select a style. Roots and Most influential are
// in it because the Explore panel no longer carries a row to either: the map took that
// job back, and a page nothing links to is a page nobody can reach. The values are the
// selectors these were back when they were folds, and nothing reads them any more.
const FOLDS={[ABOUT_HASH]:".aboutwrap", [INSTALL_HASH]:".installwrap", [MODES_HASH]:".modelist",
  [PICKS_HASH]:".picklist", [ROOTS_HASH]:".plist", top:".plist", crate:".cratelist"};
function foldURL(hash){ return SITE + "#" + hash; }
function openAbout(scroll,hash){
  // these two used to be folds on the root panel; they are pages now, so the hash that
  // deep-links them pushes one
  return pushPage(hash||ABOUT_HASH);
}
// What an address names, the same way on arrival (boot) and on back or forward
// (showAddress): a style first, since every style's share link is its bare id, then a page.
function addressOf(h){
  if(!h) return "";
  if(byId[h]) return "style";
  if(pageExists(h) || FOLDS[h]) return "page";
  return "";
}
function hashOf(key){ return encodeURIComponent(key).replace(/%3A/g,":").replace(/%2C/g,","); }
function setHash(id){
  // whatever moved, the lit year follows it (after the move has finished settling state)
  Promise.resolve().then(()=>syncYear());
  const want = id ? "#"+hashOf(id) : "";
  if((location.hash||"") === want) return;
  // replace: the entry for this step was pushed already by histPush(), so this only names it
  // keeping the entry's own state, which carries its number (see histPush): replacing it
  // with null made every entry read as the first, and one back walked several
  try{ history.replaceState(history.state,"",want || location.pathname+location.search); }catch(e){ if(id) location.hash=want; }
}
function copyAbout(btn){
  const url=foldURL(btn.dataset.aboutcopy||ABOUT_HASH), lbl=btn.querySelector(".lbl");
  const flash=t=>{ if(!lbl) return; if(btn._was==null) btn._was=lbl.textContent;
    btn.classList.add("done"); lbl.textContent=t;
    clearTimeout(btn._t); btn._t=setTimeout(()=>{ btn.classList.remove("done");
      if(btn._was!=null){ lbl.textContent=btn._was; btn._was=null; } },1600); };
  const fallback=()=>{ const ta=document.createElement("textarea"); ta.value=url; ta.setAttribute("readonly","");
    ta.style.cssText="position:fixed;top:0;left:0;opacity:0"; document.body.appendChild(ta); ta.select();
    try{ document.execCommand("copy"); flash("Link copied"); }catch(e){ flash("Copy failed"); } ta.remove(); };
  if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(()=>flash("Link copied"),fallback);
  else fallback();
}
function shareSel(btn0){
  const page = btn0 && btn0.dataset && btn0.dataset.sharekey;
  const id=state.sel, n=(!page && id)?byId[id]:null;
  // a page says what it is; otherwise the selected style, and failing that the map itself
  const url = page ? foldURL(hashOf(page))
    : n ? styleURL(id)
    : hereURL();
  const nm = page ? (btn0.dataset.sharename||"") : n ? n.name : "";
  const title = nm ? "Music Atlas · "+nm : "Music Atlas";
  const text  = nm ? nm+" on Music Atlas" : "Find music for the moment, then trace it back to where it started.";
  const btn=btn0 || document.querySelector("#panel [data-share]");
  // the wide button says what happened in words; the round one has no room for words, so
  // .done swaps its glyph for a tick and that is the whole message
  const flash=t=>{ if(!btn) return; const nm=btn.querySelector(".shlbl");
    if(nm && btn._was==null) btn._was=nm.textContent;
    btn.classList.add("done"); if(nm) nm.textContent=t;
    clearTimeout(btn._t); btn._t=setTimeout(()=>{ btn.classList.remove("done");
      if(nm && btn._was!=null){ nm.textContent=btn._was; btn._was=null; } },1600); };
  const copy=()=>{ const done=()=>flash("Link copied");
    if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done,()=>fallback());
    else fallback();
    function fallback(){ const ta=document.createElement("textarea"); ta.value=url; ta.setAttribute("readonly","");
      ta.style.cssText="position:fixed;top:0;left:0;opacity:0"; document.body.appendChild(ta); ta.select();
      try{ document.execCommand("copy"); done(); }catch(e){ flash("Copy failed"); } ta.remove(); } };
  // the share sheet hands it to Messages, Mail and the rest; clipboard is the fallback
  if(navigator.share){
    navigator.share({title, text, url}).catch(err=>{
      if(err && (err.name==="AbortError"||err.name==="NotAllowedError")) return; copy(); });
  } else copy();
}
{ const sp=$("sheetpull"); if(sp) sp.addEventListener("click",()=>{ restoreSheet(); }); }
{ const pn=$("panel"); if(pn) pn.addEventListener("click",e=>{ if(e.target.closest("#panelBack")){ e.preventDefault(); e.stopPropagation(); backPressed(); } },true); }
// the header's home button is rebuilt with every panel, so it is caught here once
document.addEventListener("click",e=>{ const h=e.target.closest&&e.target.closest("#panelHome"); if(h){ e.preventDefault(); goHome(); } });
// the hardware/browser back gesture should feel the same as the button
addEventListener("keydown",e=>{
  if(e.key==="Backspace" && !/^(INPUT|TEXTAREA)$/.test((e.target.tagName||""))){ e.preventDefault(); goBack(); }
});
// the title carries the label now; it is rebuilt on every select, so this only has
// to catch the case where the panel is left standing
function syncShare(){
  const l=state.sel?"Share this style":"Share this app";
  document.querySelectorAll("#panel [data-share]:not([data-sharekey])").forEach(b=>{
  if(!b.classList.contains("done")){ b.setAttribute("aria-label",l); b.setAttribute("title",l);
    const t=b.querySelector(".shlbl"); if(t) t.textContent=l; } });
}
// The pinned copy for the docked sidebar (#sharefoot, shown by the desktop CSS). The
// in-flow button stays where it is in the card, the page stack and the root list, so a
// phone is unchanged and every test of the reading order still holds; this keeps a
// copy of the one the showing page carries. It follows the body with an observer rather
// than being told by select(), pushPage() and the rest, so a page that arrives by any
// route, or goes away by any route, is covered. A page on its way out (.pgin, removed
// after its slide) is skipped, so a pop shows the page underneath straight away.
function syncShareFoot(){
  const foot=$("sharefoot"), body=$("panelBody"); if(!foot||!body) return;
  const pages=[...body.querySelectorAll(".ppage")].filter(x=>!x.hidden && !x.classList.contains("pgin"));
  const scope=pages.length ? pages[pages.length-1] : body;
  const src=[...scope.querySelectorAll(".shbtn.wide[data-share]")]
    .find(b=>(b.closest(".ppage")||null)===(pages.length?scope:null));
  const have=foot.firstElementChild;
  if(!src){ if(have) foot.textContent=""; foot.hidden=true; return; }
  // same button, same label: leave it, so a "Link copied" flash is not cut short
  if(have && have.dataset.sharekey===src.dataset.sharekey && have.getAttribute("aria-label")===src.getAttribute("aria-label")) return;
  foot.innerHTML=src.outerHTML; foot.hidden=false;
}
{ const body=$("panelBody"); if(body && window.MutationObserver){ let raf=0;
  new MutationObserver(()=>{ if(raf) return; raf=requestAnimationFrame(()=>{ raf=0; syncShareFoot(); }); })
    .observe(body,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden","class","aria-label","data-sharekey"]}); } }

// the panel takes a wash of the family's cover-art ground; strength lives in CSS
// A skin is two trios: the family's cover-art ground for dark mode, and a pale wash of
// the same hue for light. Both are put on the panel and the stylesheet picks, the way
// every other pair of palettes in this file is picked, so following the system theme
// needs no listener and changing it mid-session cannot leave a panel on the wrong one.
function setTint(fam){
  const s=(typeof FAMSKIN!=="undefined"&&FAMSKIN[fam])||null;
  const el=$("panel"); if(!el) return;
  const names=["--tint-d","--ink-d","--acc-d","--tint-l","--ink-l","--acc-l"];
  if(s) names.forEach((n,i)=>el.style.setProperty(n, s[i] || s[i-3] || s[0]));
  else names.forEach(n=>el.style.removeProperty(n));
  el.classList.toggle("tinted",!!s);
}
// ---------- listening modes ----------
// a way in for people who know what they want the music to DO but not what to call it
let MODE=null;
function modePicks(m){
  // Narrowed to one age, the end of the list says so and offers the rest, so a collection
  // that keeps only a few never reads as a collection of a few
  let foot="";
  if(pickFilt()!=="all"){
    const all=m[4].filter(([id])=>byId[id]).length, n=shownPicks(m).length;
    const who=(GENSTOPS.find(g=>g[0]===pickFilt())||[])[3];
    foot=`<div class="pkfoot">`
      + `<p class="note">${n ? `Popular with ${esc(who)}: ${n} of ${all}.` : `Nothing here is popular with ${esc(who)}.`}</p>`
      + `<button type="button" class="pkall" data-pickall>Show All ${all}</button></div>`;
  }
  return shownPicks(m).map(([id,why])=>{
    const n=byId[id]; if(!n) return "";
    // Two acts on one row, said apart. The row is the style: it opens the style's own
    // panel and lands the map on it, which is where the "why" gets its answer. The pill
    // on the right is the music: the style's playlist, in your service, straight from
    // the collection, because the collection was built to be listened to rather than
    // read. It was one button that did the first and was titled "Show on the map", so
    // the shortest path to hearing anything was two taps and a guess.
    const ap=(typeof PLAY!=="undefined"&&PLAY[id])||"";
    const sp=(typeof SPLAY!=="undefined"&&SPLAY[id])||"";
    const qb=qbOf(id), yt=ytOf(id);
    const listen = (ap||sp||qb||yt)
      ? `<a class="pklis pl" target="_blank" rel="noopener" data-lbl="Listen" data-short`
        + ` data-ap="${ap?esc("https://music.apple.com"+ap):""}" data-spid="${esc(sp)}" data-qb="${esc(qb)}" data-yt="${esc(yt)}"`
        + ` data-style="${esc(n.name)}">${HEADPH}<span class="plsvc"></span>${UPRIGHT}</a>`
      : "";
    return `<div class="pk">`
      + `<button type="button" class="pick c withart" style="--c:${FAM[n.fam].c}" data-go="${esc(id)}"`
      + ` aria-label="Explore ${esc(n.name)}. ${esc(why)}" title="Explore ${esc(n.name)}">`
      + cover(id,n,true)
      + `<span class="pknm">${esc(n.name)}</span>`
      + `<span class="pkwhy">${esc(why)}</span>`
      + `<span class="pkfam">${esc(FAM[n.fam].short)} · ${n.year}</span></button>`
      + listen + `</div>`;
  }).join("") + foot;
}
// Hovering a style on any pushed page (a collection, Most Influential, a year, your crate)
// previews it on the map: it lights the style and the
// lines straight to and from it, and the map slides to it. A preview only. It is its own
// layer of classes (peek, pv, pvn, pve), so state.sel, the trail and the address are
// untouched. Moving off the list leaves it showing; leaving the page, opening a style,
// clicking the map or Escape puts the map's highlighting back as it was. Desktop
// with a mouse only: on a phone the sheet covers the map and there is no hover.
const PEEKOK=()=>!OVERLAY && matchMedia("(hover:hover) and (pointer:fine)").matches;
let PEEKID=null, PEEKT=0;
function peekStyle(id){
  const svg=$("chart"); if(!svg) return;
  svg.querySelectorAll(".pv,.pvn,.pve").forEach(g=>g.classList.remove("pv","pvn","pve"));
  PEEKID=id;
  if(!id || !byId[id]){ svg.classList.remove("peek"); return; }
  const n=byId[id], near=new Set([...n.parents,...n.children].map(x=>x.id||x));
  svg.classList.add("peek");
  svg.querySelectorAll(".n").forEach(g=>{
    const k=g.dataset.id;
    if(k===id){ g.classList.add("pv"); g.parentNode.appendChild(g); }
    else if(near.has(k)) g.classList.add("pvn");
  });
  svg.querySelectorAll(".e").forEach(e=>{ if(e.dataset.p===id||e.dataset.c===id) e.classList.add("pve"); });
  centerOn(n,true);
}
// a short wait, so sweeping the pointer down the list doesn't send the map lurching
// through every row it crosses on the way
document.addEventListener("pointerover",e=>{
  if(e.pointerType!=="mouse" || !PEEKOK()) return;
  // any style on a page opened from the panel: a collection, Most Influential, a year,
  // your crate, Roots. Not the style page itself, whose lineage would drag the map off
  // the style you are on.
  const b=e.target.closest && e.target.closest('.ppage:not([data-p="root"]) [data-go]');
  // off a row the map keeps showing the last style hovered, so the eye can travel from
  // the list to the map without the highlight vanishing on the way
  if(!b){ clearTimeout(PEEKT); return; }
  const id=b.dataset.go;
  if(id===PEEKID) { clearTimeout(PEEKT); return; }
  clearTimeout(PEEKT);
  PEEKT=setTimeout(()=>peekStyle(id), 140);
});
// It ends when the list it came from does: a page pushed or popped, a style opened, the
// map clicked, or Escape.
function peekEnd(){ clearTimeout(PEEKT); if(PEEKID && !STEP) peekStyle(null); }
// the first Escape only clears the preview; the next one goes back as usual
document.addEventListener("keydown",e=>{ if(e.key==="Escape" && PEEKID && !STEP){ e.stopPropagation(); e.preventDefault(); peekEnd(); } },true);
{ const sc=$("scroller"); if(sc) sc.addEventListener("pointerdown",peekEnd); }
// opening a style, or any repaint of the panel, ends the preview
document.addEventListener("click",e=>{ if(PEEKID && e.target.closest && e.target.closest("[data-go]")){ clearTimeout(PEEKT); peekStyle(null); } },true);
// Arrow keys step along the lineage from the selected style. Left opens a menu of what it
// came from, right a menu of what it led to, beside the style on the map; up and down
// move through it, Enter (or the same arrow again) goes there, Escape or the other arrow
// closes it. The row that is lit is previewed on the map the way a hovered row is, but
// without moving the map, so the menu stays put under the eye.
let STEP=null;   // {side, ids, i, el}
function stepClose(){
  if(!STEP) return;
  STEP.el.remove(); STEP=null;
  const svg=$("chart"); if(svg){ svg.classList.remove("peek");
    svg.querySelectorAll(".pv,.pvn,.pve").forEach(g=>g.classList.remove("pv","pvn","pve")); }
  PEEKID=null;
}
function stepLight(){
  const svg=$("chart"); if(!svg||!STEP) return;
  svg.querySelectorAll(".pv,.pvn,.pve").forEach(g=>g.classList.remove("pv","pvn","pve"));
  STEP.el.querySelectorAll(".stepit").forEach((b,k)=>{ const on=k===STEP.i;
    b.classList.toggle("on",on); b.setAttribute("aria-selected",on?"true":"false");
    if(on) b.scrollIntoView({block:"nearest"}); });
  const id=STEP.ids[STEP.i]; if(!id) { svg.classList.remove("peek"); return; }
  svg.classList.add("peek");
  const g=svg.querySelector(`.n[data-id="${CSS.escape(id)}"]`), me=svg.querySelector(`.n[data-id="${CSS.escape(state.sel)}"]`);
  if(g) g.classList.add("pv"); if(me) me.classList.add("pvn");
  svg.querySelectorAll(".e").forEach(e=>{ if((e.dataset.p===id&&e.dataset.c===state.sel)||(e.dataset.c===id&&e.dataset.p===state.sel)) e.classList.add("pve"); });
}
function stepOpen(side){
  stepClose();
  const n=byId[state.sel]; if(!n) return;
  const ids=(side==="before"?n.parents:n.children).filter(id=>byId[id])
    .sort((a,b)=>byId[a].year-byId[b].year || byId[a].name.localeCompare(byId[b].name));
  const g=document.querySelector(`#chart .n[data-id="${CSS.escape(n.id)}"]`);
  const el=document.createElement("div");
  el.className="stepmenu "+side; el.setAttribute("role","listbox");
  el.setAttribute("aria-label",(side==="before"?"Came before ":"Came after ")+n.name);
  el.innerHTML=`<div class="stephd">${side==="before"?"← Came Before":"Came After →"}</div>`
    + (ids.length ? ids.map((id,k)=>{ const x=byId[id];
        return `<button type="button" class="stepit" role="option" data-step="${k}" tabindex="-1">`
          + `<i class="sart">${cover(id,x,true)}</i>`
          + `<span class="stepnm">${esc(x.name)}</span><span class="stepyr">${esc(x.disp||String(x.year))}</span></button>`; }).join("")
      : `<p class="stepnone">${side==="before"?"Nothing earlier on the atlas":"Nothing has come out of it yet"}</p>`);
  document.body.appendChild(el);
  // just under the style, so it covers neither the style nor the row its lines run along:
  // hanging left from it for what came before, right from it for what came after, and
  // flipped above or back inside the screen when there is no room
  const r=g ? g.getBoundingClientRect() : {left:innerWidth/2,right:innerWidth/2,top:innerHeight/2,bottom:innerHeight/2};
  const w=el.offsetWidth, h=el.offsetHeight, pad=10;
  let x = side==="before" ? r.right-w : r.left;
  x=Math.max(pad, Math.min(x, innerWidth-w-pad));
  let y=r.bottom+8; if(y+h>innerHeight-pad) y=Math.max(pad, r.top-h-8);
  el.style.left=x+"px"; el.style.top=y+"px";
  STEP={side, ids, i:0, el};
  stepLight();
}
function stepGo(){
  if(!STEP) return;
  const id=STEP.ids[STEP.i]; stepClose();
  if(id) select(id);
}
document.addEventListener("keydown",e=>{
  if(e.metaKey||e.ctrlKey||e.altKey) return;
  const t=e.target, typing=t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName||"") || t.isContentEditable);
  if(typing) return;
  if(STEP){
    const k=e.key, n=STEP.ids.length;
    if(k==="ArrowDown"){ if(n){ STEP.i=(STEP.i+1)%n; stepLight(); } }
    else if(k==="ArrowUp"){ if(n){ STEP.i=(STEP.i-1+n)%n; stepLight(); } }
    else if(k==="Enter"||k===" "){ stepGo(); }
    else if(k==="ArrowRight"){ STEP.side==="after" ? stepGo() : stepClose(); }
    else if(k==="ArrowLeft"){ STEP.side==="before" ? stepGo() : stepClose(); }
    else if(k==="Escape"){ stepClose(); }
    else if(k==="Home"){ STEP.i=0; stepLight(); }
    else if(k==="End"){ if(n){ STEP.i=n-1; stepLight(); } }
    else { stepClose(); return; }
    e.preventDefault(); e.stopPropagation(); return;
  }
  if((e.key==="ArrowLeft"||e.key==="ArrowRight") && state.sel && !document.querySelector(".pgin")){
    // only when the map is what you are looking at: no open overlay, wiki or search
    const w=$("wikiwrap"); if(w && !w.hidden) return;
    if(OVERLAY && OPEN) return;
    e.preventDefault(); e.stopPropagation();
    stepOpen(e.key==="ArrowLeft"?"before":"after");
  }
},true);
document.addEventListener("pointerdown",e=>{
  if(!STEP) return;
  const it=e.target.closest && e.target.closest(".stepmenu .stepit");
  if(it && STEP.el.contains(it)){ e.preventDefault(); STEP.i=+it.dataset.step; stepGo(); return; }
  if(!(e.target.closest && e.target.closest(".stepmenu"))) stepClose();
},true);
document.addEventListener("pointermove",e=>{
  if(!STEP) return; const it=e.target.closest && e.target.closest(".stepmenu .stepit");
  if(it && +it.dataset.step!==STEP.i){ STEP.i=+it.dataset.step; stepLight(); }
});
addEventListener("resize",()=>stepClose());
{ const sc=$("scroller"); if(sc) sc.addEventListener("scroll",()=>stepClose(),{passive:true}); }
// twelve chips fill a phone screen, so the picks can open out of sight below them
// Bring the chosen mode's list to the top of the sheet. #panel is overflow:hidden and
// never scrolled, which is why the earlier version of this moved nothing at all: the
// scroller is #panelBody.
function showMode(){
  const body=$("panelBody"), o=body&&body.querySelector(".modeout");
  if(!o) return;
  const br=body.getBoundingClientRect(), or=o.getBoundingClientRect();
  body.scrollTo({top: body.scrollTop + (or.top-br.top) - 8, behavior: reduce?"auto":"smooth"});
}
// the way back: the chips' own section heading, not the chip row, so "What do you need
// it to do?" is on screen and the list reads as one thing you stepped into
function showChips(){
  const body=$("panelBody"), s=body&&body.querySelector(".modechips");
  if(!s) return;
  const head=s.closest(".sect")||s;
  const br=body.getBoundingClientRect(), hr=head.getBoundingClientRect();
  body.scrollTo({top: Math.max(0, body.scrollTop + (hr.top-br.top) - 8), behavior: reduce?"auto":"smooth"});
}
// About is the last thing in the panel, so opening it laid the text out below the fold
// and the tap looked like it had done nothing. Bring the row up to the top of the panel
// so the text you just asked for is the text you are looking at.
// toggle does not bubble, so this has to listen on the capture phase.
document.addEventListener("toggle",e=>{
  const d=e.target;
  if(!d.classList || !d.classList.contains("fold") || !d.open) return;
  const body=$("panelBody"); if(!body) return;
  requestAnimationFrame(()=>{
    const br=body.getBoundingClientRect(), dr=d.getBoundingClientRect();
    body.scrollTo({top: Math.max(0, body.scrollTop + (dr.top-br.top) - 8), behavior: reduce?"auto":"smooth"});
  });
},true);

// Families and influence as menus rather than two walls of chips. Same navwrap/navmenu
// machinery as the From and Led to buttons, so they portal, flip and close identically.
const TOPN=24;
// One list, so the number on the row is the number of rows on the page it opens. It was
// the constant before, which is the same number right up until the selection changes
// under it and the row keeps saying 24.
function topIds(){
  return [...nodes].sort((a,b)=>b.children.length-a.children.length||a.year-b.year)
    .slice(0,TOPN).map(x=>x.id);
}
function famCount(k){ return nodes.filter(n=>n.fam===k).length; }
function famMenuHtml(){
  const rows=[...FAMS].sort((x,y)=>famCount(y[0])-famCount(x[0])).map(([k,name])=>
    `<button type="button" role="menuitem" data-fambr="${k}" title="${esc(name)}: ${famCount(k)} styles"><i class="dot" style="background:${FAM[k].c}"></i><span class="nm">${esc(name)}</span><small>${famCount(k)}</small></button>`).join("");
  return `<div class="navhd">Families by size</div>${rows}`;
}
function famStylesHtml(k){
  const rows=nodes.filter(n=>n.fam===k).sort((x,y)=>x.year-y.year||x.name.localeCompare(y.name)).map(x=>
    `<button type="button" role="menuitem" data-go="${x.id}"><i class="dot" style="background:${FAM[x.fam].c}"></i><span class="nm">${esc(x.name)}</span><small>${x.year<1950?esc(x.disp):x.year}</small></button>`).join("");
  return `<button type="button" class="brback" data-brback="1"><i class="bk">${CHEV.from}</i><span class="nm">${esc(FAM[k].name)}</span><small>${famCount(k)}</small></button>${rows}`;
}
function topMenuHtml(){
  const rows=[...nodes].sort((x,y)=>y.children.length-x.children.length||x.year-y.year).slice(0,TOPN).map(x=>
    `<button type="button" role="menuitem" data-go="${x.id}" title="${esc(x.name)} led to ${x.children.length} styles"><i class="dot" style="background:${FAM[x.fam].c}"></i><span class="nm">${esc(x.name)}</span><small>${x.children.length}</small></button>`).join("");
  return `<div class="navhd">Most led to</div>${rows}`;
}
const hasPlay=id=>!!((typeof PLAY!=="undefined"&&PLAY[id])||(typeof SPLAY!=="undefined"&&SPLAY[id]));
const playable=()=>nodes.filter(n=>hasPlay(n.id));
// the first level: the styles nothing in this map leads to. The panel's forward button at
// the root points at these, so the map can be walked from its beginning as well as searched.
const firstLevel=()=>nodes.filter(n=>!n.parents.length).map(n=>n.id).sort(byYear);
function plCount(k){ return nodes.filter(n=>n.fam===k&&hasPlay(n.id)).length; }
// the catalog is 233 deep, so it drills by family rather than scrolling as one list
function plMenuHtml(){
  const rows=[...FAMS].filter(([k])=>plCount(k)).sort((x,y)=>plCount(y[0])-plCount(x[0])).map(([k,name])=>
    `<button type="button" role="menuitem" data-plbr="${k}" title="${esc(name)}: ${plCount(k)} playlists"><i class="dot" style="background:${FAM[k].c}"></i><span class="nm">${esc(name)}</span><small>${plCount(k)}</small></button>`).join("");
  return `<div class="navhd">Playlists by family</div>${rows}`;
}
function plStylesHtml(k){
  const rows=nodes.filter(n=>n.fam===k&&hasPlay(n.id)).sort((x,y)=>x.year-y.year).map(x=>
    `<button type="button" role="menuitem" data-go="${x.id}"><i class="dot" style="background:${FAM[x.fam].c}"></i><span class="nm">${esc(x.name)}</span><small>${x.year<1950?esc(x.disp):x.year}</small></button>`).join("");
  return `<button type="button" class="brback" data-plback="${k}"><i class="bk">${CHEV.from}</i><span class="nm">${esc(FAM[k].name)}</span><small>${plCount(k)}</small></button>${rows}`;
}

const FOLDTRI="<svg class=\"lrcv lrgov\" viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M181.66,133.66l-80,80A8,8,0,0,1,88,208V48a8,8,0,0,1,13.66-5.66l80,80A8,8,0,0,1,181.66,133.66Z\"/></svg>";
// a row that takes you somewhere points that way; the triangle unfolds what is already here
const GOCHEV="<svg class=\"lrcv lrgov\" viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M181.66,133.66l-80,80a8,8,0,0,1-11.32-11.32L164.69,128,90.34,53.66a8,8,0,0,1,11.32-11.32l80,80A8,8,0,0,1,181.66,133.66Z\"/></svg>";
// the same two arrows at row size, in the chevron's place and colour
const CXROWL="<svg class=\"lrcv lrgov cxrar\" viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M224,128a8,8,0,0,1-8,8H59.31l58.35,58.34a8,8,0,0,1-11.32,11.32l-72-72a8,8,0,0,1,0-11.32l72-72a8,8,0,0,1,11.32,11.32L59.31,120H216A8,8,0,0,1,224,128Z\"/></svg>";
const CXROWR="<svg class=\"lrcv lrgov cxrar\" viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M221.66,133.66l-72,72a8,8,0,0,1-11.32-11.32L196.69,136H40a8,8,0,0,1,0-16H196.69L138.34,61.66a8,8,0,0,1,11.32-11.32l72,72A8,8,0,0,1,221.66,133.66Z\"/></svg>";
const LRCHEV="<svg class=\"lrcv\" viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M181.66,133.66l-80,80a8,8,0,0,1-11.32-11.32L164.69,128,90.34,53.66a8,8,0,0,1,11.32-11.32l80,80A8,8,0,0,1,181.66,133.66Z\"/></svg>";
// every way of browsing the map is a collection you open, so they are one grouped list:
// icon, name, how many, chevron, hairlines starting at the name. They used to be three
// chips in a row, and the roots were a pill up in the header.
// The list rows, from the same Phosphor set as everything else.
const ROWICON={"roots":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M198.1,62.59a76,76,0,0,0-140.2,0A71.71,71.71,0,0,0,16,127.8C15.9,166,48,199,86.14,200A72.09,72.09,0,0,0,120,192.47V232a8,8,0,0,0,16,0V192.47A72.17,72.17,0,0,0,168,200l1.82,0C208,199,240.11,166,240,127.8A71.71,71.71,0,0,0,198.1,62.59ZM169.45,184a56.08,56.08,0,0,1-33.45-10v-41l43.58-21.78a8,8,0,1,0-7.16-14.32L136,115.06V88a8,8,0,0,0-16,0v51.06L83.58,120.84a8,8,0,1,0-7.16,14.32L120,156.94v17a56,56,0,0,1-33.45,10C56.9,183.23,31.92,157.52,32,127.84A55.77,55.77,0,0,1,67.11,76a8,8,0,0,0,4.53-4.67,60,60,0,0,1,112.72,0A8,8,0,0,0,188.89,76,55.79,55.79,0,0,1,224,127.84C224.08,157.52,199.1,183.23,169.45,184Z\"/></svg>","fams":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M230.91,172A8,8,0,0,1,228,182.91l-96,56a8,8,0,0,1-8.06,0l-96-56A8,8,0,0,1,36,169.09l92,53.65,92-53.65A8,8,0,0,1,230.91,172ZM220,121.09l-92,53.65L36,121.09A8,8,0,0,0,28,134.91l96,56a8,8,0,0,0,8.06,0l96-56A8,8,0,1,0,220,121.09ZM24,80a8,8,0,0,1,4-6.91l96-56a8,8,0,0,1,8.06,0l96,56a8,8,0,0,1,0,13.82l-96,56a8,8,0,0,1-8.06,0l-96-56A8,8,0,0,1,24,80Zm23.88,0L128,126.74,208.12,80,128,33.26Z\"/></svg>","pl":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M32,64a8,8,0,0,1,8-8H216a8,8,0,0,1,0,16H40A8,8,0,0,1,32,64Zm8,72H160a8,8,0,0,0,0-16H40a8,8,0,0,0,0,16Zm72,48H40a8,8,0,0,0,0,16h72a8,8,0,0,0,0-16Zm135.66-57.7a8,8,0,0,1-10,5.36L208,122.75V192a32.05,32.05,0,1,1-16-27.69V112a8,8,0,0,1,10.3-7.66l40,12A8,8,0,0,1,247.66,126.3ZM192,192a16,16,0,1,0-16,16A16,16,0,0,0,192,192Z\"/></svg>","top":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M240,56v64a8,8,0,0,1-16,0V75.31l-82.34,82.35a8,8,0,0,1-11.32,0L96,123.31,29.66,189.66a8,8,0,0,1-11.32-11.32l72-72a8,8,0,0,1,11.32,0L136,140.69,212.69,64H168a8,8,0,0,1,0-16h64A8,8,0,0,1,240,56Z\"/></svg>","random":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M237.66,178.34a8,8,0,0,1,0,11.32l-24,24a8,8,0,0,1-11.32-11.32L212.69,192H200.94a72.12,72.12,0,0,1-58.59-30.15l-41.72-58.4A56.1,56.1,0,0,0,55.06,80H32a8,8,0,0,1,0-16H55.06a72.12,72.12,0,0,1,58.59,30.15l41.72,58.4A56.1,56.1,0,0,0,200.94,176h11.75l-10.35-10.34a8,8,0,0,1,11.32-11.32ZM143,107a8,8,0,0,0,11.16-1.86l1.2-1.67A56.1,56.1,0,0,1,200.94,80h11.75L202.34,90.34a8,8,0,0,0,11.32,11.32l24-24a8,8,0,0,0,0-11.32l-24-24a8,8,0,0,0-11.32,11.32L212.69,64H200.94a72.12,72.12,0,0,0-58.59,30.15l-1.2,1.67A8,8,0,0,0,143,107Zm-30,42a8,8,0,0,0-11.16,1.86l-1.2,1.67A56.1,56.1,0,0,1,55.06,176H32a8,8,0,0,0,0,16H55.06a72.12,72.12,0,0,0,58.59-30.15l1.2-1.67A8,8,0,0,0,113,149Z\"/></svg>","about":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm0,192a88,88,0,1,1,88-88A88.1,88.1,0,0,1,128,216Zm16-40a8,8,0,0,1-8,8,16,16,0,0,1-16-16V128a8,8,0,0,1,0-16,16,16,0,0,1,16,16v40A8,8,0,0,1,144,176ZM112,84a12,12,0,1,1,12,12A12,12,0,0,1,112,84Z\"/></svg>","install":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M224,144v64a8,8,0,0,1-8,8H40a8,8,0,0,1-8-8V144a8,8,0,0,1,16,0v56H208V144a8,8,0,0,1,16,0Zm-101.66,5.66a8,8,0,0,0,11.32,0l40-40a8,8,0,0,0-11.32-11.32L136,124.69V32a8,8,0,0,0-16,0v92.69L93.66,98.34a8,8,0,0,0-11.32,11.32Z\"/></svg>"};
const ROWICON_PICKS="<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24ZM74.08,197.5a64,64,0,0,1,107.84,0,87.83,87.83,0,0,1-107.84,0ZM96,120a32,32,0,1,1,32,32A32,32,0,0,1,96,120Zm97.76,66.41a79.66,79.66,0,0,0-36.06-28.75,48,48,0,1,0-59.4,0,79.66,79.66,0,0,0-36.06,28.75,88,88,0,1,1,131.52,0Z\"/></svg>";
ROWICON.picks=ROWICON_PICKS;
ROWICON.year='<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M208,32H184V24a8,8,0,0,0-16,0v8H88V24a8,8,0,0,0-16,0v8H48A16,16,0,0,0,32,48V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32ZM72,48v8a8,8,0,0,0,16,0V48h80v8a8,8,0,0,0,16,0V48h24V80H48V48ZM208,208H48V96H208V208Z"/></svg>';
const rowIcon = k => {
  // the medium rows carry the medium's own glyph and colour, which the Go deeper rows on
  // every style already use, so the two read as the same thing seen from two directions
  const med = k.indexOf("med:")===0 ? k.slice(4) : "";
  return `<i class="lrico mi lr-${esc(med?"med-"+med:k)}">`
    + (med ? (MEDPAGEICON[med]||"") : (ROWICON[k]||MODEICON[k]||"")) + `</i>`;
};
// The roots menu, the roots row and the random row all lived here. Roots came off the
// Explore panel when the map took that job back, and Surprise me is now one of the two
// rows in On the map, written there rather than built by a helper of its own.
// Share is the one thing on either panel that acts rather than opens, so it is the one
// thing shaped like a button and the only thing in blue, under the list on the overview
// and under the text on a style.
const TICKGLYPH="<svg class=\"tick\" viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M229.66,77.66l-128,128a8,8,0,0,1-11.32,0l-56-56a8,8,0,0,1,11.32-11.32L96,188.69,218.34,66.34a8,8,0,0,1,11.32,11.32Z\"/></svg>";
function appShareBtn(){
  return `<button type="button" class="shbtn wide" data-share aria-label="Share this app" title="Share this app">`
    + SHAREGLYPH + TICKGLYPH + `<span class="shlbl">Share this app</span></button>`;
}
// Two shortcuts into the atlas, not a second way to browse it: the map itself is the
// browser, and a list of 461 names repeated under it would be a worse one. Each row says
// where it goes and, underneath, what you get for going there, which the bare count never
// did. Roots is not among them any more. It was a third list of styles competing with the
// map directly above it; the roots are all still on the map, still marked, and the page
// itself is still at #roots-of-the-map for anyone who wants it (#roots is Roots Reggae's).
function onMapSect(){
  const top=topIds();
  return sect("onmap","Explore the Atlas",
    `<div class="listgrp sep">`
    + goRow("top","Most Influential","Explore musical crossroads",top.length,
        ` data-page="top"`,`The ${top.length} styles that led to the most`)
    // The year pages were reachable only by tapping the timeline, which nothing said you
    // could do. This row opens the year the map is showing, and its line teaches the tap.
    + goRow("year","A Year in Music","Tap any year on the timeline, too",null,
        ` data-yearnow`,"Open the year the map is showing: its biggest songs and its styles")
    + goRow("random","Surprise Me","Jump somewhere unexpected",null,
        ` data-random`,"Open any style, chosen at random")
    // two collections that are about the atlas and the speaker rather than a moment,
    // so they live here and not on the Collections shelves
    + (byMode("curious")?goRow("curious",byMode("curious")[1],"Corners no collection reaches",byMode("curious")[4].length,
        ` data-mode="curious"`,byMode("curious")[2]):"")
    + (byMode("speakertest")?goRow("speakertest",byMode("speakertest")[1],"What a stereo has got",byMode("speakertest")[4].length,
        ` data-mode="speakertest"`,byMode("speakertest")[2]):"")
    + `</div>`,
    // the welcome card's line, word for word, paired with the one over Collections
    "", "", "Follow the connections between musical styles.");
}
const byMode=id=>typeof MODES!=="undefined" && MODES.find(m=>m[0]===id);
function goRow(key,label,sub,count,attr,title){
  return `<button type="button" class="listrow lrtwo"${attr||""}`
    + ` title="${esc(title||label)}" aria-label="${esc(title||label)}">`
    + rowIcon(key)
    + `<span class="lrtx"><b class="lrlbl">${esc(label)}</b>`
    + `<small class="lrsub">${esc(sub)}</small></span>`
    + (count!=null?`<em class="lrct">${count}</em>`:"")
    + GOCHEV + `</button>`;
}
// Phosphor Icons, MIT. Inlined as paths so the map stays one
// offline file. Chosen per mode for what the mode means rather than the nearest word:
// Sleep is a zzz and not a hotel bed, Getting it done is a double check, and the three
// drinks are three different glasses so no two modes wear the same one.
const MODEICON={"backthen":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M156.3,96a31.92,31.92,0,0,0,0,32H99.7a31.92,31.92,0,0,0,0-32ZM72,96a16,16,0,1,0,16,16A16,16,0,0,0,72,96ZM240,64V192a16,16,0,0,1-16,16H32a16,16,0,0,1-16-16V64A16,16,0,0,1,32,48H224A16,16,0,0,1,240,64ZM186,192l-15.6-20.8A8,8,0,0,0,164,168H92a8,8,0,0,0-6.4,3.2L70,192Zm30-80a32,32,0,0,0-32-32H72a32,32,0,0,0,0,64H184A32,32,0,0,0,216,112ZM184,96a16,16,0,1,0,16,16A16,16,0,0,0,184,96Z\"/></svg>","lonely":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M240,132a28,28,0,0,1-24,27.71V200a16,16,0,0,1-16,16H56a16,16,0,0,1-16-16V159.71A28,28,0,1,1,72,132v36a8,8,0,0,0,16,0V144h80v24a8,8,0,0,0,16,0V132a28,28,0,0,1,56,0ZM44,88a44.06,44.06,0,0,1,43.81,40h80.38A44.06,44.06,0,0,1,212,88a4,4,0,0,0,4-4V72a40,40,0,0,0-40-40H80A40,40,0,0,0,40,72V84A4,4,0,0,0,44,88Z\"/></svg>","curious":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm51.58,57.79-32,64a4.08,4.08,0,0,1-1.79,1.79l-64,32a4,4,0,0,1-5.37-5.37l32-64a4.08,4.08,0,0,1,1.79-1.79l64-32A4,4,0,0,1,179.58,81.79Z\"/></svg>","wander":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M120,48a32,32,0,1,1,32,32A32,32,0,0,1,120,48Zm88,88c-28.64,0-41.81-13.3-55.75-27.37-3.53-3.57-7.18-7.26-11-10.58-37-32.14-96.22,22.73-98.72,25.08a8,8,0,0,0,10.95,11.66A163.88,163.88,0,0,1,84,113c13.78-7.38,25.39-10.23,34.7-8.58L64.66,228.81a8,8,0,0,0,4.15,10.52A7.84,7.84,0,0,0,72,240a8,8,0,0,0,7.34-4.81l33.59-77.27L144,180.12V232a8,8,0,0,0,16,0V176a8,8,0,0,0-3.35-6.51l-37.2-26.57L132.88,112c2.64,2.44,5.26,5.07,8,7.84C155.05,134.19,172.69,152,208,152a8,8,0,0,0,0-16Z\"/></svg>","meditate":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M245.83,121.63a15.53,15.53,0,0,0-9.52-7.33,73.51,73.51,0,0,0-22.17-2.22c4-19.85,1-35.55-2.06-44.86a16.15,16.15,0,0,0-18.79-10.88,85.53,85.53,0,0,0-28.55,12.12,94.58,94.58,0,0,0-27.11-33.25,16.05,16.05,0,0,0-19.26,0A94.48,94.48,0,0,0,91.26,68.46,85.53,85.53,0,0,0,62.71,56.34,16.15,16.15,0,0,0,43.92,67.22c-3,9.31-6,25-2.06,44.86a73.51,73.51,0,0,0-22.17,2.22,15.53,15.53,0,0,0-9.52,7.33,16,16,0,0,0-1.6,12.27c3.39,12.57,13.8,36.48,45.33,55.32S113.13,208,128.05,208s42.67,0,74-18.78c31.53-18.84,41.94-42.75,45.33-55.32A16,16,0,0,0,245.83,121.63ZM59.14,72.14a.2.2,0,0,1,.23-.15A70.43,70.43,0,0,1,85.18,83.66,118.65,118.65,0,0,0,80,119.17c0,18.74,3.77,34,9.11,46.28A123.59,123.59,0,0,1,69.57,140C51.55,108.62,55.3,84,59.14,72.14Zm3,103.35C35.47,159.57,26.82,140.05,24,129.7a59.82,59.82,0,0,1,22.5-1.17,129.08,129.08,0,0,0,9.15,19.41,142.28,142.28,0,0,0,34,39.56A114.92,114.92,0,0,1,62.1,175.49ZM128,190.4c-9.33-6.94-32-28.23-32-71.23C96,76.7,118.38,55.24,128,48c9.62,7.26,32,28.72,32,71.19C160,162.17,137.33,183.46,128,190.4ZM170.82,83.66A70.43,70.43,0,0,1,196.63,72a.2.2,0,0,1,.23.15C200.7,84,204.45,108.62,186.43,140a123.32,123.32,0,0,1-19.54,25.48c5.34-12.26,9.11-27.54,9.11-46.28A118.65,118.65,0,0,0,170.82,83.66ZM232,129.72c-2.77,10.25-11.4,29.81-38.09,45.77a114.92,114.92,0,0,1-27.55,12,142.28,142.28,0,0,0,34-39.56,129.08,129.08,0,0,0,9.15-19.41A59.69,59.69,0,0,1,232,129.71Z\"/></svg>","cosmic":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M245.11,60.68c-7.65-13.19-27.84-16.16-58.5-8.66A95.93,95.93,0,0,0,32,128a98,98,0,0,0,.78,12.31C5.09,169,5.49,186,10.9,195.32,16,204.16,26.64,208,40.64,208a124.11,124.11,0,0,0,28.79-4A95.93,95.93,0,0,0,224,128a97.08,97.08,0,0,0-.77-12.25c12.5-13,20.82-25.35,23.65-35.92C248.83,72.51,248.24,66.07,245.11,60.68ZM128,48a80.11,80.11,0,0,1,78,62.2c-17.06,16.06-40.15,32.53-62.07,45.13C116.38,171.14,92.48,181,73.42,186.4A79.94,79.94,0,0,1,128,48ZM24.74,187.29c-1.46-2.51-.65-7.24,2.22-13a79.05,79.05,0,0,1,10.29-15.05,96,96,0,0,0,18,31.32C38,193.46,27.24,191.61,24.74,187.29ZM128,208a79.45,79.45,0,0,1-38.56-9.94,370,370,0,0,0,62.43-28.86c21.58-12.39,40.68-25.82,56.07-39.08A80.07,80.07,0,0,1,128,208ZM231.42,75.69c-1.7,6.31-6.19,13.53-12.63,21.13a95.69,95.69,0,0,0-18-31.35c14.21-2.35,27.37-2.17,30.5,3.24C232.19,70.28,232.24,72.63,231.42,75.69Z\"/></svg>","camping":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M223.62,226.42a8,8,0,0,1-10.05,5.2L128,204.39,42.43,231.62a8,8,0,1,1-4.85-15.25l64-20.37-64-20.38a8,8,0,1,1,4.85-15.24L128,187.6l85.57-27.22a8,8,0,1,1,4.85,15.24l-64,20.38,64,20.37A8,8,0,0,1,223.62,226.42ZM68,108c0-20.1,9.77-40.87,28.24-60a156,156,0,0,1,27.57-22.76,8,8,0,0,1,8.38,0C134.47,26.59,188,60.08,188,108a60,60,0,0,1-120,0Zm60,44a16,16,0,0,0,16-16c0-13.57-10-24.46-16-29.79-6,5.33-16,16.22-16,29.79A16,16,0,0,0,128,152ZM84,108a43.83,43.83,0,0,0,12.09,30.24c0-.74-.09-1.49-.09-2.24,0-28,26.44-45.91,27.56-46.66a8,8,0,0,1,8.88,0C133.56,90.09,160,108,160,136c0,.75,0,1.5-.09,2.24A43.83,43.83,0,0,0,172,108c0-32-32.26-58-44-66.34C116.27,50,84,76,84,108Z\"/></svg>","garage":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M226.76,69a8,8,0,0,0-12.84-2.88l-40.3,37.19-17.23-3.7-3.7-17.23,37.19-40.3A8,8,0,0,0,187,29.24,72,72,0,0,0,88,96,72.34,72.34,0,0,0,94,124.94L33.79,177c-.15.12-.29.26-.43.39a32,32,0,0,0,45.26,45.26c.13-.13.27-.28.39-.42L131.06,162A72,72,0,0,0,232,96,71.56,71.56,0,0,0,226.76,69ZM160,152a56.14,56.14,0,0,1-27.07-7,8,8,0,0,0-9.92,1.77L67.11,211.51a16,16,0,0,1-22.62-22.62L109.18,133a8,8,0,0,0,1.77-9.93,56,56,0,0,1,58.36-82.31l-31.2,33.81a8,8,0,0,0-1.94,7.1L141.83,108a8,8,0,0,0,6.14,6.14l26.35,5.66a8,8,0,0,0,7.1-1.94l33.81-31.2A56.06,56.06,0,0,1,160,152Z\"/></svg>","clockout":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M232,216H208V40a16,16,0,0,0-16-16H64A16,16,0,0,0,48,40V216H24a8,8,0,0,0,0,16H232a8,8,0,0,0,0-16Zm-40,0H176V40h16ZM64,40h96V216H64Zm80,92a12,12,0,1,1-12-12A12,12,0,0,1,144,132Z\"/></svg>","nightdrive":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M160,80a8,8,0,0,1,8-8h72a8,8,0,0,1,0,16H168A8,8,0,0,1,160,80Zm80,88H168a8,8,0,0,0,0,16h72a8,8,0,0,0,0-16Zm0-64H168a8,8,0,0,0,0,16h72a8,8,0,0,0,0-16Zm0,32H168a8,8,0,0,0,0,16h72a8,8,0,0,0,0-16ZM144,64V192a16,16,0,0,1-16,16H88A80,80,0,0,1,8,127.39C8.33,83.62,44.62,48,88.9,48H128A16,16,0,0,1,144,64Zm-16,0H88.9C53.38,64,24.26,92.49,24,127.51A64,64,0,0,0,88,192h40Z\"/></svg>","phone":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M176,16H80A24,24,0,0,0,56,40V216a24,24,0,0,0,24,24h96a24,24,0,0,0,24-24V40A24,24,0,0,0,176,16Zm8,200a8,8,0,0,1-8,8H80a8,8,0,0,1-8-8V40a8,8,0,0,1,8-8h96a8,8,0,0,1,8,8ZM168,56a8,8,0,0,1-8,8H96a8,8,0,0,1,0-16h64A8,8,0,0,1,168,56Z\"/></svg>",
  "aux":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M200,40a8,8,0,0,0,0,16,16,16,0,0,1,16,16v56H40V72A16,16,0,0,1,56,56a8,8,0,0,0,0-16A32,32,0,0,0,24,72v92a44,44,0,0,0,88,0V144h32v20a44,44,0,0,0,88,0V72A32,32,0,0,0,200,40Zm12.63,137.31L179.31,144H216v20A27.8,27.8,0,0,1,212.63,177.31ZM40,164V147.31l41.31,41.32A28,28,0,0,1,40,164Zm56,0a27.8,27.8,0,0,1-3.37,13.31L59.31,144H96Zm64,0V147.31l41.31,41.32A28,28,0,0,1,160,164Z\"/></svg>",
  "speakertest":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M192,24H64A16,16,0,0,0,48,40V216a16,16,0,0,0,16,16H192a16,16,0,0,0,16-16V40A16,16,0,0,0,192,24Zm0,192H64V40H192ZM116,76a12,12,0,1,1,12,12A12,12,0,0,1,116,76Zm12,116a40,40,0,1,0-40-40A40,40,0,0,0,128,192Zm0-64a24,24,0,1,1-24,24A24,24,0,0,1,128,128Z\"/></svg>","winddown":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M240,96a8,8,0,0,1-8,8H216v16a8,8,0,0,1-16,0V104H184a8,8,0,0,1,0-16h16V72a8,8,0,0,1,16,0V88h16A8,8,0,0,1,240,96ZM144,56h8v8a8,8,0,0,0,16,0V56h8a8,8,0,0,0,0-16h-8V32a8,8,0,0,0-16,0v8h-8a8,8,0,0,0,0,16Zm72.77,97a8,8,0,0,1,1.43,8A96,96,0,1,1,95.07,37.8a8,8,0,0,1,10.6,9.06A88.07,88.07,0,0,0,209.14,150.33,8,8,0,0,1,216.77,153Zm-19.39,14.88c-1.79.09-3.59.14-5.38.14A104.11,104.11,0,0,1,88,64c0-1.79,0-3.59.14-5.38A80,80,0,1,0,197.38,167.86Z\"/></svg>","sleep":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M216,72H32V48a8,8,0,0,0-16,0V208a8,8,0,0,0,16,0V176H240v32a8,8,0,0,0,16,0V112A40,40,0,0,0,216,72ZM32,88h72v72H32Zm88,72V88h96a24,24,0,0,1,24,24v48Z\"/></svg>","nightcap":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M224,88h0a95.63,95.63,0,0,0-15.53-52.37,8,8,0,0,0-6.7-3.63H54.23a8,8,0,0,0-6.7,3.63A95.63,95.63,0,0,0,32,88h0a96.12,96.12,0,0,0,88,95.66V216H88a8,8,0,0,0,0,16h80a8,8,0,0,0,0-16H136V183.66A96.12,96.12,0,0,0,224,88ZM58.7,48H197.3a79.52,79.52,0,0,1,10.3,32H48.4A79.52,79.52,0,0,1,58.7,48ZM128,168A80.11,80.11,0,0,1,48.4,96H207.6A80.11,80.11,0,0,1,128,168Z\"/></svg>","sit":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M158.66,196.44l-32,48a8,8,0,1,1-13.32-8.88l32-48a8,8,0,0,1,13.32,8.88ZM232,92a76.08,76.08,0,0,1-76,76H132.28l-29.62,44.44a8,8,0,1,1-13.32-8.88L113.05,168H76A52,52,0,0,1,76,64a53.26,53.26,0,0,1,8.92.76A76.08,76.08,0,0,1,232,92Zm-16,0A60.06,60.06,0,0,0,96,88.46a8,8,0,0,1-16-.92q.21-3.66.77-7.23A38.11,38.11,0,0,0,76,80a36,36,0,0,0,0,72h80A60.07,60.07,0,0,0,216,92Z\"/></svg>","deep":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M201.89,54.66A103.43,103.43,0,0,0,128.79,24H128A104,104,0,0,0,24,128v56a24,24,0,0,0,24,24H64a24,24,0,0,0,24-24V144a24,24,0,0,0-24-24H40.36A88,88,0,0,1,128,40h.67a87.71,87.71,0,0,1,87,80H192a24,24,0,0,0-24,24v40a24,24,0,0,0,24,24h16a24,24,0,0,0,24-24V128A103.41,103.41,0,0,0,201.89,54.66ZM64,136a8,8,0,0,1,8,8v40a8,8,0,0,1-8,8H48a8,8,0,0,1-8-8V136Zm152,48a8,8,0,0,1-8,8H192a8,8,0,0,1-8-8V144a8,8,0,0,1,8-8h24Z\"/></svg>","focus":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M221.87,83.16A104.1,104.1,0,1,1,195.67,49l22.67-22.68a8,8,0,0,1,11.32,11.32l-96,96a8,8,0,0,1-11.32-11.32l27.72-27.72a40,40,0,1,0,17.87,31.09,8,8,0,1,1,16-.9,56,56,0,1,1-22.38-41.65L184.3,60.39a87.88,87.88,0,1,0,23.13,29.67,8,8,0,0,1,14.44-6.9Z\"/></svg>","cooking":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M88,48V16a8,8,0,0,1,16,0V48a8,8,0,0,1-16,0Zm40,8a8,8,0,0,0,8-8V16a8,8,0,0,0-16,0V48A8,8,0,0,0,128,56Zm32,0a8,8,0,0,0,8-8V16a8,8,0,0,0-16,0V48A8,8,0,0,0,160,56Zm92.8,46.4L224,124v60a32,32,0,0,1-32,32H64a32,32,0,0,1-32-32V124L3.2,102.4a8,8,0,0,1,9.6-12.8L32,104V80a8,8,0,0,1,8-8H216a8,8,0,0,1,8,8v24l19.2-14.4a8,8,0,0,1,9.6,12.8ZM208,88H48v96a16,16,0,0,0,16,16H192a16,16,0,0,0,16-16Z\"/></svg>",
  "dinner":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M72,88V40a8,8,0,0,1,16,0V88a8,8,0,0,1-16,0ZM216,40V224a8,8,0,0,1-16,0V176H152a8,8,0,0,1-8-8,268.75,268.75,0,0,1,7.22-56.88c9.78-40.49,28.32-67.63,53.63-78.47A8,8,0,0,1,216,40ZM200,53.9c-32.17,24.57-38.47,84.42-39.7,106.1H200ZM119.89,38.69a8,8,0,1,0-15.78,2.63L112,88.63a32,32,0,0,1-64,0l7.88-47.31a8,8,0,1,0-15.78-2.63l-8,48A8.17,8.17,0,0,0,32,88a48.07,48.07,0,0,0,40,47.32V224a8,8,0,0,0,16,0V135.32A48.07,48.07,0,0,0,128,88a8.17,8.17,0,0,0-.11-1.31Z\"/></svg>","cocktails":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M237.66,45.66A8,8,0,0,0,232,32H24a8,8,0,0,0-5.66,13.66L120,147.31V208H88a8,8,0,0,0,0,16h80a8,8,0,0,0,0-16H136V147.31ZM43.31,48H212.69l-16,16H59.31ZM128,132.69,75.31,80H180.69Z\"/></svg>","coffee":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M80,56V24a8,8,0,0,1,16,0V56a8,8,0,0,1-16,0Zm40,8a8,8,0,0,0,8-8V24a8,8,0,0,0-16,0V56A8,8,0,0,0,120,64Zm32,0a8,8,0,0,0,8-8V24a8,8,0,0,0-16,0V56A8,8,0,0,0,152,64Zm96,56v8a40,40,0,0,1-37.51,39.91,96.59,96.59,0,0,1-27,40.09H208a8,8,0,0,1,0,16H32a8,8,0,0,1,0-16H56.54A96.3,96.3,0,0,1,24,136V88a8,8,0,0,1,8-8H208A40,40,0,0,1,248,120ZM200,96H40v40a80.27,80.27,0,0,0,45.12,72h69.76A80.27,80.27,0,0,0,200,136Zm32,24a24,24,0,0,0-16-22.62V136a95.78,95.78,0,0,1-1.2,15A24,24,0,0,0,232,128Z\"/></svg>","onmind":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M128,24A104,104,0,0,0,36.18,176.88L24.83,210.93a16,16,0,0,0,20.24,20.24l34.05-11.35A104,104,0,1,0,128,24Zm0,192a87.87,87.87,0,0,1-44.06-11.81,8,8,0,0,0-6.54-.67L40,216,52.47,178.6a8,8,0,0,0-.66-6.54A88,88,0,1,1,128,216Z\"/></svg>","together":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M244.8,150.4a8,8,0,0,1-11.2-1.6A51.6,51.6,0,0,0,192,128a8,8,0,0,1-7.37-4.89,8,8,0,0,1,0-6.22A8,8,0,0,1,192,112a24,24,0,1,0-23.24-30,8,8,0,1,1-15.5-4A40,40,0,1,1,219,117.51a67.94,67.94,0,0,1,27.43,21.68A8,8,0,0,1,244.8,150.4ZM190.92,212a8,8,0,1,1-13.84,8,57,57,0,0,0-98.16,0,8,8,0,1,1-13.84-8,72.06,72.06,0,0,1,33.74-29.92,48,48,0,1,1,58.36,0A72.06,72.06,0,0,1,190.92,212ZM128,176a32,32,0,1,0-32-32A32,32,0,0,0,128,176ZM72,120a8,8,0,0,0-8-8A24,24,0,1,1,87.24,82a8,8,0,1,0,15.5-4A40,40,0,1,0,37,117.51,67.94,67.94,0,0,0,9.6,139.19a8,8,0,1,0,12.8,9.61A51.6,51.6,0,0,1,64,128,8,8,0,0,0,72,120Z\"/></svg>","morning":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M240,152H199.55a73.54,73.54,0,0,0,.45-8,72,72,0,0,0-144,0,73.54,73.54,0,0,0,.45,8H16a8,8,0,0,0,0,16H240a8,8,0,0,0,0-16ZM72,144a56,56,0,1,1,111.41,8H72.59A56.13,56.13,0,0,1,72,144Zm144,56a8,8,0,0,1-8,8H48a8,8,0,0,1,0-16H208A8,8,0,0,1,216,200ZM72.84,43.58a8,8,0,0,1,14.32-7.16l8,16a8,8,0,0,1-14.32,7.16Zm-56,48.84a8,8,0,0,1,10.74-3.57l16,8a8,8,0,0,1-7.16,14.31l-16-8A8,8,0,0,1,16.84,92.42Zm192,15.16a8,8,0,0,1,3.58-10.73l16-8a8,8,0,1,1,7.16,14.31l-16,8a8,8,0,0,1-10.74-3.58Zm-48-55.16,8-16a8,8,0,0,1,14.32,7.16l-8,16a8,8,0,1,1-14.32-7.16Z\"/></svg>","coding":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M69.12,94.15,28.5,128l40.62,33.85a8,8,0,1,1-10.24,12.29l-48-40a8,8,0,0,1,0-12.29l48-40a8,8,0,0,1,10.24,12.3Zm176,27.7-48-40a8,8,0,1,0-10.24,12.3L227.5,128l-40.62,33.85a8,8,0,1,0,10.24,12.29l48-40a8,8,0,0,0,0-12.29ZM162.73,32.48a8,8,0,0,0-10.25,4.79l-64,176a8,8,0,0,0,4.79,10.26A8.14,8.14,0,0,0,96,224a8,8,0,0,0,7.52-5.27l64-176A8,8,0,0,0,162.73,32.48Z\"/></svg>","restless":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M56,96v64a8,8,0,0,1-16,0V96a8,8,0,0,1,16,0ZM88,24a8,8,0,0,0-8,8V224a8,8,0,0,0,16,0V32A8,8,0,0,0,88,24Zm40,32a8,8,0,0,0-8,8V192a8,8,0,0,0,16,0V64A8,8,0,0,0,128,56Zm40,32a8,8,0,0,0-8,8v64a8,8,0,0,0,16,0V96A8,8,0,0,0,168,88Zm40-16a8,8,0,0,0-8,8v96a8,8,0,0,0,16,0V80A8,8,0,0,0,208,72Z\"/></svg>","road":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M235.92,199A8,8,0,0,1,225,195.92L155.32,72H136v8a8,8,0,0,1-16,0V72H100.68L31,195.92A8,8,0,0,1,17,188.08L82.32,72H24a8,8,0,0,1,0-16H232a8,8,0,0,1,0,16H173.68L239,188.08A8,8,0,0,1,235.92,199ZM128,112a8,8,0,0,0-8,8v16a8,8,0,0,0,16,0V120A8,8,0,0,0,128,112Zm0,56a8,8,0,0,0-8,8v16a8,8,0,0,0,16,0V176A8,8,0,0,0,128,168Z\"/></svg>","gaming":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M176,112H152a8,8,0,0,1,0-16h24a8,8,0,0,1,0,16ZM104,96H96V88a8,8,0,0,0-16,0v8H72a8,8,0,0,0,0,16h8v8a8,8,0,0,0,16,0v-8h8a8,8,0,0,0,0-16ZM241.48,200.65a36,36,0,0,1-54.94,4.81c-.12-.12-.24-.24-.35-.37L146.48,160h-37L69.81,205.09l-.35.37A36.08,36.08,0,0,1,44,216,36,36,0,0,1,8.56,173.75a.68.68,0,0,1,0-.14L24.93,89.52A59.88,59.88,0,0,1,83.89,40H172a60.08,60.08,0,0,1,59,49.25c0,.06,0,.12,0,.18l16.37,84.17a.68.68,0,0,1,0,.14A35.74,35.74,0,0,1,241.48,200.65ZM172,144a44,44,0,0,0,0-88H83.89A43.9,43.9,0,0,0,40.68,92.37l0,.13L24.3,176.59A20,20,0,0,0,58,194.3l41.92-47.59a8,8,0,0,1,6-2.71Zm59.7,32.59-8.74-45A60,60,0,0,1,172,160h-4.2L198,194.31a20.09,20.09,0,0,0,17.46,5.39,20,20,0,0,0,16.23-23.11Z\"/></svg>","chores":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M173.66,98.34a8,8,0,0,1,0,11.32l-56,56a8,8,0,0,1-11.32,0l-24-24a8,8,0,0,1,11.32-11.32L112,148.69l50.34-50.35A8,8,0,0,1,173.66,98.34ZM224,48V208a16,16,0,0,1-16,16H48a16,16,0,0,1-16-16V48A16,16,0,0,1,48,32H208A16,16,0,0,1,224,48ZM208,208V48H48V208H208Z\"/></svg>","lift":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm0,192a88,88,0,1,1,88-88A88.1,88.1,0,0,1,128,216ZM80,108a12,12,0,1,1,12,12A12,12,0,0,1,80,108Zm96,0a12,12,0,1,1-12-12A12,12,0,0,1,176,108Zm-1.07,48c-10.29,17.79-27.4,28-46.93,28s-36.63-10.2-46.92-28a8,8,0,1,1,13.84-8c7.47,12.91,19.21,20,33.08,20s25.61-7.1,33.07-20a8,8,0,0,1,13.86,8Z\"/></svg>","showkid":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M92,140a12,12,0,1,1,12-12A12,12,0,0,1,92,140Zm72-24a12,12,0,1,0,12,12A12,12,0,0,0,164,116Zm-12.27,45.23a45,45,0,0,1-47.46,0,8,8,0,0,0-8.54,13.54,61,61,0,0,0,64.54,0,8,8,0,0,0-8.54-13.54ZM232,128A104,104,0,1,1,128,24,104.11,104.11,0,0,1,232,128Zm-16,0a88.11,88.11,0,0,0-84.09-87.91C120.32,56.38,120,71.88,120,72a8,8,0,0,0,16,0,8,8,0,0,1,16,0,24,24,0,0,1-48,0c0-.73.13-14.3,8.46-30.63A88,88,0,1,0,216,128Z\"/></svg>","family":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M240,208H224V136l2.34,2.34A8,8,0,0,0,237.66,127L139.31,28.68a16,16,0,0,0-22.62,0L18.34,127a8,8,0,0,0,11.32,11.31L32,136v72H16a8,8,0,0,0,0,16H240a8,8,0,0,0,0-16ZM48,120l80-80,80,80v88H160V152a8,8,0,0,0-8-8H104a8,8,0,0,0-8,8v56H48Zm96,88H112V160h32Z\"/></svg>","miles":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M152,88a32,32,0,1,0-32-32A32,32,0,0,0,152,88Zm0-48a16,16,0,1,1-16,16A16,16,0,0,1,152,40Zm67.31,100.68c-.61.28-7.49,3.28-19.67,3.28-13.85,0-34.55-3.88-60.69-20a169.31,169.31,0,0,1-15.41,32.34,104.29,104.29,0,0,1,31.31,15.81C173.92,186.65,184,207.35,184,232a8,8,0,0,1-16,0c0-41.7-34.69-56.71-54.14-61.85-.55.7-1.12,1.41-1.69,2.1-19.64,23.8-44.25,36.18-71.63,36.18A92.29,92.29,0,0,1,31.2,208,8,8,0,0,1,32.8,192c25.92,2.58,48.47-7.49,67-30,12.49-15.14,21-33.61,25.25-47C86.13,92.35,61.27,111.63,61,111.84A8,8,0,1,1,51,99.36c1.5-1.2,37.22-29,89.51,6.57,45.47,30.91,71.93,20.31,72.18,20.19a8,8,0,1,1,6.63,14.56Z\"/></svg>","workout":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M248,120h-8V88a16,16,0,0,0-16-16H208V64a16,16,0,0,0-16-16H168a16,16,0,0,0-16,16v56H104V64A16,16,0,0,0,88,48H64A16,16,0,0,0,48,64v8H32A16,16,0,0,0,16,88v32H8a8,8,0,0,0,0,16h8v32a16,16,0,0,0,16,16H48v8a16,16,0,0,0,16,16H88a16,16,0,0,0,16-16V136h48v56a16,16,0,0,0,16,16h24a16,16,0,0,0,16-16v-8h16a16,16,0,0,0,16-16V136h8a8,8,0,0,0,0-16ZM32,168V88H48v80Zm56,24H64V64H88V192Zm104,0H168V64h24V175.82c0,.06,0,.12,0,.18s0,.12,0,.18V192Zm32-24H208V88h16Z\"/></svg>","party":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M111.49,52.63a15.8,15.8,0,0,0-26,5.77L33,202.78A15.83,15.83,0,0,0,47.76,224a16,16,0,0,0,5.46-1l144.37-52.5a15.8,15.8,0,0,0,5.78-26Zm-8.33,135.21-35-35,13.16-36.21,58.05,58.05Zm-55,20,14-38.41,24.45,24.45ZM156,168.64,87.36,100l13-35.87,91.43,91.43ZM160,72a37.8,37.8,0,0,1,3.84-15.58C169.14,45.83,179.14,40,192,40c6.7,0,11-2.29,13.65-7.21A22,22,0,0,0,208,23.94,8,8,0,0,1,224,24c0,12.86-8.52,32-32,32-6.7,0-11,2.29-13.65,7.21A22,22,0,0,0,176,72.06,8,8,0,0,1,160,72ZM136,40V16a8,8,0,0,1,16,0V40a8,8,0,0,1-16,0Zm101.66,82.34a8,8,0,1,1-11.32,11.31l-16-16a8,8,0,0,1,11.32-11.32Zm4.87-42.75-24,8a8,8,0,0,1-5.06-15.18l24-8a8,8,0,0,1,5.06,15.18Z\"/></svg>","houseparty":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M120,64.37V16a8,8,0,0,0-16,0V64.37a88,88,0,1,0,16,0ZM183.54,144H151.77c-1.51-28.36-10.79-48.36-19.44-61.06A72.16,72.16,0,0,1,183.54,144Zm-95.3,16h47.52c-2,33.52-16.13,52.95-23.76,61.08C104.36,212.93,90.23,193.51,88.24,160Zm0-16c2-33.52,16.13-52.95,23.76-61.08,7.64,8.15,21.77,27.57,23.76,61.08Zm3.43-61.06C83,95.64,73.74,115.64,72.23,144H40.46A72.16,72.16,0,0,1,91.67,82.94ZM40.46,160H72.23c1.51,28.36,10.79,48.36,19.44,61.06A72.16,72.16,0,0,1,40.46,160Zm91.87,61.06c8.65-12.7,17.93-32.7,19.44-61.06h31.77A72.16,72.16,0,0,1,132.33,221.06ZM256,88a8,8,0,0,1-8,8h-8v8a8,8,0,0,1-16,0V96h-8a8,8,0,0,1,0-16h8V72a8,8,0,0,1,16,0v8h8A8,8,0,0,1,256,88ZM152,40a8,8,0,0,1,8-8h16V16a8,8,0,0,1,16,0V32h16a8,8,0,0,1,0,16H192V64a8,8,0,0,1-16,0V48H160A8,8,0,0,1,152,40Z\"/></svg>","burn":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M183.89,153.34a57.6,57.6,0,0,1-46.56,46.55A8.75,8.75,0,0,1,136,200a8,8,0,0,1-1.32-15.89c16.57-2.79,30.63-16.85,33.44-33.45a8,8,0,0,1,15.78,2.68ZM216,144a88,88,0,0,1-176,0c0-27.92,11-56.47,32.66-84.85a8,8,0,0,1,11.93-.89l24.12,23.41,22-60.41a8,8,0,0,1,12.63-3.41C165.21,36,216,84.55,216,144Zm-16,0c0-46.09-35.79-85.92-58.21-106.33L119.52,98.74a8,8,0,0,1-13.09,3L80.06,76.16C64.09,99.21,56,122,56,144a72,72,0,0,0,144,0Z\"/></svg>","hype":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M248,80a28,28,0,1,0-51.12,15.77l-26.79,33L146,73.4a28,28,0,1,0-36.06,0L85.91,128.74l-26.79-33a28,28,0,1,0-26.6,12L47,194.63A16,16,0,0,0,62.78,208H193.22A16,16,0,0,0,209,194.63l14.47-86.85A28,28,0,0,0,248,80ZM128,40a12,12,0,1,1-12,12A12,12,0,0,1,128,40ZM24,80A12,12,0,1,1,36,92,12,12,0,0,1,24,80ZM193.22,192H62.78L48.86,108.52,81.79,149A8,8,0,0,0,88,152a7.83,7.83,0,0,0,1.08-.07,8,8,0,0,0,6.26-4.74l29.3-67.4a27,27,0,0,0,6.72,0l29.3,67.4a8,8,0,0,0,6.26,4.74A7.83,7.83,0,0,0,168,152a8,8,0,0,0,6.21-3l32.93-40.52ZM220,92a12,12,0,1,1,12-12A12,12,0,0,1,220,92Z\"/></svg>","commute":"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M240,104H229.2L201.42,41.5A16,16,0,0,0,186.8,32H69.2a16,16,0,0,0-14.62,9.5L26.8,104H16a8,8,0,0,0,0,16h8v80a16,16,0,0,0,16,16H64a16,16,0,0,0,16-16V184h96v16a16,16,0,0,0,16,16h24a16,16,0,0,0,16-16V120h8a8,8,0,0,0,0-16ZM69.2,48H186.8l24.89,56H44.31ZM64,200H40V184H64Zm128,0V184h24v16Zm24-32H40V120H216ZM56,144a8,8,0,0,1,8-8H80a8,8,0,0,1,0,16H64A8,8,0,0,1,56,144Zm112,0a8,8,0,0,1,8-8h16a8,8,0,0,1,0,16H176A8,8,0,0,1,168,144Z\"/></svg>"};
// Holidays: Phosphor's gift, filled like the rest
MODEICON.holidays='<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M216,72H180.92c.39-.33.79-.65,1.17-1A29.53,29.53,0,0,0,192,49.57,32.62,32.62,0,0,0,158.44,16,29.53,29.53,0,0,0,137,25.91a54.94,54.94,0,0,0-9,14.48,54.94,54.94,0,0,0-9-14.48A29.53,29.53,0,0,0,97.56,16,32.62,32.62,0,0,0,64,49.57,29.53,29.53,0,0,0,73.91,71c.38.33.78.65,1.17,1H40A16,16,0,0,0,24,88v32a16,16,0,0,0,16,16v64a16,16,0,0,0,16,16h60a4,4,0,0,0,4-4V120H40V88h80v32h16V88h80v32H136v92a4,4,0,0,0,4,4h60a16,16,0,0,0,16-16V136a16,16,0,0,0,16-16V88A16,16,0,0,0,216,72ZM84.51,59a13.69,13.69,0,0,1-4.5-10A16.62,16.62,0,0,1,96.59,32h.49a13.69,13.69,0,0,1,10,4.5c8.39,9.48,11.35,25.2,12.39,34.92C109.71,70.39,94,67.43,84.51,59Zm87,0c-9.49,8.4-25.24,11.36-35,12.4C137.7,60.89,141,45.5,149,36.51a13.69,13.69,0,0,1,10-4.5h.49A16.62,16.62,0,0,1,176,49.08,13.69,13.69,0,0,1,171.49,59Z"/></svg>';
// ---------- what order the ways in come in ----------
// The row runs quietest first, which is where most listening starts, and then learns:
// the modes you open float to the front, most-opened leftmost, so the ones you actually
// use are in reach without a swipe. The tally is this browser's alone, it never leaves
// the page, and the row falls back to the plain order when it cannot be read. The full
// list behind the heading keeps that plain order, so there is one place where the
// they sit still and the colour runs quiet to loud down the page.
// The same tally, for styles rather than collections. A collection now runs to forty-odd
// entries, which is too many to read down every time, so the sort offers what this browser
// keeps coming back to. Local, never sent anywhere, and the sort falls back to the
// relevance order where there is nothing to go on, which is every first visit.
const STYLEUSE_KEY="musicatlas.styleuse";
function styleUse(){
  try{ const r=localStorage.getItem(STYLEUSE_KEY);
    const o=r?JSON.parse(r):null;
    return (o && typeof o==="object" && !Array.isArray(o)) ? o : {};
  }catch(e){ return {}; }
}
function bumpStyle(k){
  try{ const o=styleUse(); o[k]=(+o[k]||0)+1;
    // halved at 40, like the collection tally: a count that only grows freezes the order
    // around the first week's listening
    if(o[k]>=40) for(const i in o){ const v=Math.floor((+o[i]||0)/2); if(v) o[i]=v; else delete o[i]; }
    localStorage.setItem(STYLEUSE_KEY,JSON.stringify(o));
  }catch(e){}
}
// ---------- your crate ----------
// What this browser has kept and where it has been. Two lists in localStorage, like the
// tallies above, never sent anywhere: the styles saved with the bookmark beside a name,
// newest first, and every style opened with when it was last opened. The tally above
// halves itself to keep a sort fresh, so it cannot say what has ever been seen; this can.
// Ids no longer on the map are dropped on read rather than shown as blanks.
const CRATE_KEY="musicatlas.crate", SEEN_KEY="musicatlas.visited";
function crateRead(k,arr){
  try{ const r=localStorage.getItem(k), o=r?JSON.parse(r):null;
    if(arr) return Array.isArray(o) ? o.filter(id=>typeof id==="string" && byId[id]) : [];
    return (o && typeof o==="object" && !Array.isArray(o)) ? o : {};
  }catch(e){ return arr?[]:{}; }
}
function crateWrite(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} }
function crateIds(){ return crateRead(CRATE_KEY,true); }
function inCrate(id){ return crateIds().indexOf(id)>=0; }
function toggleCrate(id){
  const ids=crateIds().filter(x=>x!==id), had=ids.length!==crateIds().length;
  if(!had) ids.unshift(id);
  crateWrite(CRATE_KEY,ids);
  return !had;
}
function seenMap(){ const o=crateRead(SEEN_KEY,false), out={};
  for(const k in o) if(byId[k] && +o[k]>0) out[k]=+o[k];
  return out; }
function markSeen(id){ if(!byId[id]) return; const o=seenMap(); o[id]=Date.now(); crateWrite(SEEN_KEY,o); }
function seenRecent(n){ const o=seenMap();
  return Object.keys(o).sort((a,b)=>o[b]-o[a]).slice(0,n); }
// "today", "yesterday", "3 days ago", then the date: a list of where you have been reads
// better in days than in timestamps
function agoText(t){
  const d0=new Date(); d0.setHours(0,0,0,0);
  const days=Math.round((d0-new Date(t).setHours(0,0,0,0))/864e5);
  if(days<=0) return "Today";
  if(days===1) return "Yesterday";
  if(days<7) return days+" days ago";
  return new Date(t).toLocaleDateString(undefined,{month:"short",day:"numeric"});
}
const BOOKMARK_OFF="<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M184,32H72A16,16,0,0,0,56,48V224a8,8,0,0,0,12.24,6.78L128,193.43l59.77,37.35A8,8,0,0,0,200,224V48A16,16,0,0,0,184,32Zm0,177.57-51.77-32.35a8,8,0,0,0-8.48,0L72,209.57V48H184Z\"/></svg>";
const BOOKMARK_ON="<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M184,32H72A16,16,0,0,0,56,48V224a8,8,0,0,0,12.24,6.78L128,193.43l59.77,37.35A8,8,0,0,0,200,224V48A16,16,0,0,0,184,32Z\"/></svg>";
ROWICON.crate=BOOKMARK_OFF;
// the bookmark beside a style's name: the one control that puts it in the crate
function saveBtn(n){
  const on=inCrate(n.id);
  return `<button type="button" class="savebtn${on?" on":""}" data-save="${esc(n.id)}" aria-pressed="${on}"`
    + ` aria-label="${on?"Saved in your crate":"Save "+esc(n.name)+" to your crate"}"`
    + ` title="${on?"Saved in your crate. Tap to remove":"Save to your crate"}">`
    + `<i class="sboff">${BOOKMARK_OFF}</i><i class="sbon">${BOOKMARK_ON}</i></button>`;
}
function paintSave(btn,on){
  const n=byId[btn.dataset.save]; if(!n) return;
  btn.classList.toggle("on",on); btn.setAttribute("aria-pressed",String(on));
  btn.setAttribute("aria-label",on?"Saved in your crate":"Save "+n.name+" to your crate");
  btn.title=on?"Saved in your crate. Tap to remove":"Save to your crate";
}
// how much of each family this browser has opened
function crateProgress(){
  const seen=seenMap();
  return FAMS.map(f=>{ const all=nodes.filter(x=>x.fam===f[0]);
    return {k:f[0], name:FAM[f[0]].name, c:FAM[f[0]].c, total:all.length,
      seen:all.filter(x=>seen[x.id]).length}; }).filter(f=>f.total);
}
function crateSummary(){
  const saved=crateIds().length, seen=Object.keys(seenMap()).length;
  return {saved, seen,
    line:(saved?saved+" saved · ":"")+seen+" of "+nodes.length+" styles explored"};
}
// On the home panel only once there is something in it: a first visit has nothing to
// show, and the bookmark on every style is where the crate gets introduced.
function crateSect(){
  const s=crateSummary(); if(!s.saved && !s.seen) return "";
  return sect("crate","Your Crate",
    `<div class="listgrp sep">`
    + goRow("crate","Saved and Explored",s.line,s.saved||null,` data-page="crate"`,
        "Your crate: "+s.line)
    + `</div>`, "", "", "What you’ve kept and where you’ve been.");
}
function crateSec(key,title,sub,count,body){
  return `<section class="modesec cratesec crate-${key}" aria-labelledby="csec-${key}">`
    + `<h3 class="modesech" id="csec-${key}"><span class="msecttl">${esc(title)}</span>`
    + (sub?`<span class="msecsub">${esc(sub)}</span>`:"")
    + (count!=null?`<span class="sectaside">${count}</span>`:"") + `</h3>${body}</section>`;
}
// A crate travels as a link: #crate:shoegaze,dub,bebop. It opens a page of those styles
// for whoever has the link, with a way to keep them, and touches nobody's own crate until
// they ask. Capped so a link stays a link.
const CRATE_SHARE_MAX=150;
function crateKey(ids){ return "crate:"+ids.slice(0,CRATE_SHARE_MAX).join(","); }
function sharedIds(key){
  const seen=new Set();
  return key.slice(6).split(",").map(s=>s.trim()).filter(id=>byId[id] && !seen.has(id) && seen.add(id))
    .slice(0,CRATE_SHARE_MAX);
}
function sharedCratePage(key){
  const ids=sharedIds(key);
  if(!ids.length) return {title:"A Shared Crate",
    html:`<div class="modelist cratelist sharedcrate"><p class="note crateempty">None of the styles in this link are on the map any more.</p></div>`};
  const n=ids.length;
  return {title:"A Shared Crate",
    lede:(n===1?"One style":spellCount(n)+" styles")+" someone saved on Music Atlas and sent you.",
    html:`<div class="modelist cratelist sharedcrate">`
      + crateSec("shared","In This Crate","",n,
          `<div class="moderows listgrp" role="list">${ids.map(topRow).join("")}</div>`)
      + `<button type="button" class="shbtn wide crateadd" data-crateadd="${esc(ids.join(","))}"`
      + ` aria-label="Add these ${n} styles to your crate">`
      + BOOKMARK_OFF.replace("<svg ","<svg class=\"shg\" ")+TICKGLYPH+`<span class="shlbl">Add to your crate</span></button>`
      + `</div>`};
}
// adds what is missing, in the order sent, after what is already there at the top
function addToCrate(ids){
  const mine=crateIds(), add=ids.filter(id=>byId[id] && mine.indexOf(id)<0);
  crateWrite(CRATE_KEY,add.concat(mine));
  return add.length;
}
function cratePageHtml(){
  const saved=crateIds(), seen=seenMap(), recent=seenRecent(12), prog=crateProgress();
  const nseen=Object.keys(seen).length;
  const savedHtml = saved.length
    ? `<div class="moderows listgrp" role="list">${saved.map(topRow).join("")}</div>`
    : `<p class="note crateempty">Nothing saved yet. Tap the bookmark beside a style’s name to keep it here.</p>`;
  const recentHtml = recent.length
    ? styleRows(recent,x=>agoText(seen[x.id]))
    : `<p class="note crateempty">Open a style on the map and it shows up here.</p>`;
  const pct=Math.round(100*nseen/nodes.length);
  const progHtml=`<div class="listgrp crateprog">` + prog.map(f=>
      `<button type="button" class="listrow cprow" data-fam="${esc(f.k)}" style="--fc:${esc(f.c)}"`
      + ` aria-label="${esc(f.name)}: ${f.seen} of ${f.total} explored. Shows the family on the map."`
      + ` title="Show ${esc(f.name)} on the map">`
      + `<i class="dot" style="background:${esc(f.c)}"></i>`
      + `<span class="cptx"><span class="lrlbl">${esc(f.name)}</span>`
      // no bar until something in the family has been opened: a column of empty tracks
      // read as stray rules, not as gauges
      + (f.seen?`<span class="cpbar" aria-hidden="true"><i style="width:${(100*f.seen/f.total).toFixed(1)}%"></i></span>`:"")
      + `</span>`
      + `<em class="lrct">${f.seen}/${f.total}</em>${GOCHEV}</button>`).join("") + `</div>`;
  return `<div class="modelist cratelist">`
    + crateSec("saved","Saved","Newest first",saved.length||null,savedHtml
        + (saved.length?pageShareBtn(crateKey(saved),"A crate of "+saved.length+" styles","Share your saved styles"):""))
    + crateSec("recent","Recently Opened","",null,recentHtml)
    + crateSec("prog","How Far You’ve Gone",nseen+" of "+nodes.length+" styles · "+pct+"%",null,progHtml)
    + `<button type="button" class="crateclear" data-crateclear>Clear your crate and history</button>`
    + `</div>`;
}
const MODEUSE_KEY="musicatlas.modeuse";
function modeUse(){
  try{ const r=localStorage.getItem(MODEUSE_KEY);
    const o=r?JSON.parse(r):null;
    return (o && typeof o==="object" && !Array.isArray(o)) ? o : {};
  }catch(e){ return {}; }
}
function bumpMode(k){
  try{ const o=modeUse(); o[k]=(+o[k]||0)+1;
    // one mode must not run away with it: a tally that only ever grows would freeze the
    // order around whatever you liked in the first week, so everything halves at 40
    if(o[k]>=40) for(const i in o){ const v=Math.floor((+o[i]||0)/2); if(v) o[i]=v; else delete o[i]; }
    localStorage.setItem(MODEUSE_KEY,JSON.stringify(o));
  }catch(e){}
}
// ---------- the part of the day each collection suits ----------
// A first visit in the afternoon used to open on Sleep and Wind Down, because the only order
// was quiet to loud. The Right now sort cuts the day into five parts (local time) and each
// part lists the collections that suit it, best first. A collection in no part is not tied
// to the clock (a mood, a speaker, a person). Edited by hand in the Collection Hours tool.
const DAYPARTS=[["late",0,5,"Late night"],["morning",5,12,"This morning"],
  ["afternoon",12,17,"This afternoon"],["evening",17,21,"This evening"],["tonight",21,24,"Tonight"]];
const MODEPARTS={
  late:["sleep", "nightdrive", "nightcap", "lonely", "cosmic", "party", "onmind", "gaming"],
  morning:["miles", "workout", "morning", "coffee", "commute", "focus", "chores", "garage", "phone", "restless", "showkid"],
  afternoon:["coding", "restless", "coffee", "focus", "garage", "chores", "showkid", "miles", "wander", "family", "gaming"],
  evening:["commute", "cooking", "dinner", "cocktails", "together", "family", "gaming", "workout", "miles", "lonely", "deep", "wander", "houseparty"],
  tonight:["coding", "houseparty", "gaming", "nightcap", "together", "deep", "lonely", "onmind", "winddown", "party", "nightdrive", "cosmic", "camping", "cocktails", "sleep"]};
function clockHour(){ const d=new Date(); return d.getHours()+d.getMinutes()/60; }
// The collections on the Collections page's shelves. Speaker Test and Something New are
// collections too, but they open from Explore the Atlas: they are about a speaker and
// about the atlas itself, not a moment someone is in.
const SHELFIDS=new Set(typeof SHELVES==="undefined" ? [] : Object.values(SHELVES).flatMap(s=>s[1]));
const shelved=()=>SHELFIDS.size ? MODES.filter(m=>SHELFIDS.has(m[0])) : MODES;
const partAt=h=>DAYPARTS.find(([,a,b])=>h>=a && h<b) || DAYPARTS[0];
// what to call the part of the day, for the first section's heading
function dayPart(h){ return partAt(h)[3]; }
// Three groups: the current part's list in its own order, the collections in no part, and
// the rest by how soon a part that lists them comes round (then their place in that part).
function clockGroups(h){
  const SM=shelved(), byId=Object.fromEntries(SM.map(m=>[m[0],m])), cur=partAt(h);
  const now=(MODEPARTS[cur[0]]||[]).filter(id=>byId[id]).map(id=>byId[id]);
  const inNow=new Set(now.map(m=>m[0]));
  const timed=new Set(Object.values(MODEPARTS).flat());
  const any=SM.filter(m=>!timed.has(m[0]));
  const later=[];
  SM.forEach((m,i)=>{ if(inNow.has(m[0]) || !timed.has(m[0])) return;
    let k=Infinity;
    DAYPARTS.forEach(([key,a])=>{ const at=(MODEPARTS[key]||[]).indexOf(m[0]);
      if(at>=0) k=Math.min(k, ((a-h)%24+24)%24*100 + at); });
    later.push({m,i,k}); });
  later.sort((a,b)=>a.k-b.k||a.i-b.i);
  return {now, any, later:later.map(x=>x.m)};
}
function clockOrder(h){ const g=clockGroups(h==null?clockHour():h); return g.now.concat(g.any,g.later); }
// The root's row follows the clock and nothing else: what suits the hour leads every time
// it is built. It used to float the most-opened collections to the front once a browser
// had a tally, which froze the row on last week's habits whatever the time.

// ---------- an inline picker ----------
// The sorts were a segmented track of unlabelled glyphs. Four little drawings, one of
// them a speaker with one more wave on it than its neighbour, standing for ideas no
// drawing really carries: "most used" is not a shape. This is the control the Listen on
// row already uses, a word and a chevron with a native select over the top of them. One
// element instead of four, the order said in words rather than inferred from which glyph
// is lit, and the open list is the platform's own, which reads correctly to a screen
// reader and lands where a thumb expects it on a phone.
// Its own text class, not .svctx: paintPlay rewrites every .svctx on the panel to the
// service name, and a sort that renamed itself "Apple Music" is a funny bug to find.
function inlinePick(attr,label,opts,now){
  const cur=(opts.find(o=>o[0]===now)||opts[0])[1];
  return `<span class="svc svcinline sortpick" title="${esc(label)}">`
    + `<span class="sortx">${esc(cur)}</span>${SVCCHEV}`
    + `<select ${attr} aria-label="${esc(label)} Currently ${esc(cur)}.">`
    + opts.map(([k,l])=>`<option value="${esc(k)}"${k===now?" selected":""}>`
        + `${esc(l)}</option>`).join("")
    + `</select></span>`;
}
// How far a case leans, derived from its own name rather than drawn fresh.
//
// Math.random() would be wrong twice over. The row rebuilds on a resize, on a back, on
// every return to Explore, so a fresh roll each time means the whole shelf twitches
// while you are looking at it. And the row REORDERS as you use it, most-opened first, so
// anything keyed to position would re-lean a case that had not moved. Keyed to the mode
// id, Wind down leans the same way for as long as it is called Wind down.
//
// The circles used to lean. That was for the jewel cases, which wanted to read as things
// on a shelf; a circle has no up, so there is nothing to lean.
// One collection, as a circle with its name under it. Three places draw this now: the
// row on the root panel, the Collections page, and the collections a style belongs to.
// They are the same thing, so they are the same markup.
function modeTile(m,deck){
  // With deck, the one-line descriptor is printed under the name. The row upstairs stays
  // name-only (the pictures do that work at a glance), but the Collections page is where
  // you choose between thirty-four, and "Sit with it" or "Third eye" do not say what they
  // are for until you are told. Opening one is the act the whole tile does, so the name
  // reads as the way in and nothing on it suggests playback.
  return `<button type="button" class="mcirc lv${m[5]||3}${deck?" withdeck":""}" data-mode="${esc(m[0])}"`
    + ` title="${esc(m[2])}" aria-label="${esc(m[1])}. ${esc(m[2])} Opens the collection.">`
    + `<i class="mco mi hasimg">${moodArt(m[0])}`
    + `<b class="facefb">${MODEICON[m[0]]||""}</b></i>`
    + `<span class="mclbl">${esc(m[1])}</span>`
    + (deck?`<span class="mcdeck">${esc(m[2])}</span>`:"")
    + `</button>`;
}
// The Collections page and its filter results in the home panel's speed-dial tiles: the
// picture fills a rounded square and the name sits on it. Four across, as many rows as a
// section needs. The one-line descriptor is in each tile's label for a screen reader.
const modeGrid=rows=>`<div class="mdial mgrid" role="list">${rows.map(m=>modeTile(m)).join("")}</div>`;
function modeSect(){
  if(typeof MODES==="undefined") return "";
  // Apple Maps puts its Places on a row of filled circles you swipe through, with the
  // whole set one tap away behind the heading. Twenty-six modes suit that exactly: a
  // few are in reach, the heading opens the lot, and nothing is buried under a scroll
  // of its own.
  // Only what suits the hour (the first group of the Right now sort), then a last circle
  // that opens every collection. A row of all thirty-four put Sleep a swipe from Coffee
  // Shop at ten in the morning; the page behind the heading and the last circle is where
  // the rest live. Should no collection suit the hour, the any-time ones stand in.
  // (The test suites set __MA_ROWALL before the page loads to get every collection in the
  // row in clock order, as it was: they click a given collection from the root at whatever
  // hour they run. Nothing else sets it.)
  if(window.__MA_ROWALL) return sect("modes","Collections",
    `<div class="mrow" role="list">${clockOrder().map(m=>modeTile(m)).join("")}</div>`,
    "", "modes", "Find music for the moment.", true);
  // A speed dial, not a row: four across and two down, the first seven in the Right now
  // order (what suits the hour, then the any-time ones, then what comes up next) and the
  // last cell opening every collection. The row asked for a sideways swipe to see a fourth;
  // this is the most-used way into the app, so the likely picks are all in view at once
  // and one tap from playing.
  const circles=clockOrder().slice(0,DIALN-1).map(m=>modeTile(m)).join("")
    + `<button type="button" class="mcirc mcall" data-page="modes"`
    + ` aria-label="All ${shelved().length} collections" title="All ${shelved().length} collections">`
    + `<i class="mco mcallco"><svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true">`
    + `<path d="M221.66,133.66l-72,72a8,8,0,0,1-11.32-11.32L196.69,136H40a8,8,0,0,1,0-16H196.69L138.34,61.66a8,8,0,0,1,11.32-11.32l72,72A8,8,0,0,1,221.66,133.66Z"/></svg></i>`
    + `<span class="mclbl">Show All</span></button>`;
  // The lede is the welcome card's line, word for word. Not a caption for the pictures
  // ("By mood, place or task" was that, and the pictures said it better): it says why
  // this section is a different way in from the Atlas below it, in the words the
  // welcome already used to draw the same line.
  return sect("modes","Collections",
    `<div class="mdial" role="list">${circles}</div>`,
    "", "modes", "Find music for the moment.", true);
}
const DIALN=8;   // four across, two down: seven collections and Show All
// The page in shelves, one per question someone arrives with (SHELVES): what they are
// doing, where they are going, who is there, how they feel, how far down they are
// winding. Forty-one equal tiles in one grid asked a person to look at every one; five
// headings ask them which question is theirs, then show seven or nine pictures. Each
// shelf is a row you swipe, the way the charts rail on a year page is. Above them, Right
// Now: four from what suits the hour, which is all the old "Right now" sort was really for.
const RAILPG=`<button type="button" class="hitpg prev" data-hitpg="-1" aria-label="Back along the row" hidden><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4.5 7 10l5.5 5.5"/></svg></button>`
  + `<button type="button" class="hitpg next" data-hitpg="1" aria-label="Further along the row"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 4.5 13 10l-5.5 5.5"/></svg></button>`;
function modeShelf(key,title,rows,sub){
  return `<section class="modesec mshelf" data-shelf="${esc(key)}" aria-labelledby="msec-${esc(key)}">`
    + `<h3 class="modesech" id="msec-${esc(key)}"><span class="msecttl">${esc(title)}</span>`
    + (sub?`<span class="msecsub">${esc(sub)}</span>`:"") + `<span class="sectaside">${rows.length}</span></h3>`
    + `<div class="hitwrap mshelfwrap"><div class="hitrail mrail mdial" role="list">${rows.map(m=>modeTile(m)).join("")}</div>${RAILPG}</div>`
    + `</section>`;
}
function modeListHtml(){
  if(typeof MODES==="undefined") return "";
  const byId=Object.fromEntries(MODES.map(m=>[m[0],m])), h=clockHour(), g=clockGroups(h);
  const now=g.now.concat(g.any).slice(0,4);
  return `<div class="modelist">`
    + (now.length ? modeShelf("now","Right Now",now,dayPart(h)) : "")
    + Object.entries(SHELVES).map(([k,[t,ids]])=>modeShelf(k,t,ids.map(id=>byId[id]).filter(Boolean))).join("")
    + `</div>`;
}
// The arrows on a row show only where it can move: none on a row that fits, the back one
// once it has moved. Rows are drawn before they are measured, so each new page is checked.
function syncRails(root){
  (root||document).querySelectorAll(".hitwrap").forEach(w=>{ const r=w.querySelector(".hitrail"); if(!r) return;
    const p=w.querySelector(".hitpg.prev"), n=w.querySelector(".hitpg.next"); if(!p||!n) return;
    p.hidden=r.scrollLeft<4; n.hidden=r.scrollLeft>=r.scrollWidth-r.clientWidth-4; });
}
addEventListener("resize",()=>syncRails());
// ---------- finding a collection by what you type ----------
// The Collections page has its own filter: type a mood, a place, a moment or a feeling
// and the list narrows to the collections that fit. Every word typed is matched against
// the collection's name, the words in MODEWORDS (what someone might call that need), the
// line under the name, and, for longer words, the lede paragraph. A word counts if it
// starts a word there ("slee" finds Sleep) or is that word with an ending on it ("relaxed"
// finds relax). Words like quiet or loud also lean on how loud each collection is. The
// list is ranked by how many of the words found something, then by where they found it.
const MSTOP=new Set(("a an and the to for of in on at by my me i im ive id want wanna need some "
  +"something feel feeling feels like with when while it its is am are be just really very "
  +"bit kind sort music song songs tunes listen listening put play get go up").split(" "));
const MLOUD={quiet:[1,2],calm:[1,2],soft:[1,2],gentle:[1,2],mellow:[1,2],chill:[1,2],
  peaceful:[1,2],low:[1,2],slow:[1,2],still:[1],hushed:[1],
  loud:[4,5],energy:[4,5],energetic:[4,5],intense:[4,5],upbeat:[3,4,5],fast:[4,5],
  high:[4,5],heavy:[5],wild:[5],big:[4,5]};
const mwords=v=>unq(String(v||"").toLowerCase()).split(/[^a-z0-9à-ÿ]+/).filter(Boolean);
// what a no-match falls back to: a feeling, a restless one, a place, a drive, a time
// late and a time early, one collection each
const MFTRY=["sad","restless","kitchen","drive","late","morning"];
let MFIDX=null;
function mfIndex(){
  if(MFIDX) return MFIDX;
  return MFIDX=MODES.map(m=>({m, name:mwords(m[1]), key:mwords((typeof MODEWORDS!=="undefined"&&MODEWORDS[m[0]])||""),
    deck:mwords(m[2]), lede:mwords(m[3]), lv:m[5]||3}));
}
// how well one typed word fits one word of a collection's text
// one letter off: a slip of the thumb ("hapy", "nostalgc"), for words long enough that
// one letter does not turn them into a different word
function near1(a,b){
  if(Math.abs(a.length-b.length)>1 || a===b) return false;
  let i=0; while(i<a.length && a[i]===b[i]) i++;
  if(a.length===b.length) return a.slice(i+1)===b.slice(i+1)
    || (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2));
  return a.length>b.length ? a.slice(i+1)===b.slice(i) : a.slice(i)===b.slice(i+1);
}
function mfit(w,q,typo){
  if(w===q) return 1;
  if(q.length>=3 && w.startsWith(q)) return .85;
  // an ending on the word ("relaxed" for relax), not a longer word that contains it:
  // "heartbreak" must not find every lede with "heart" in it
  if(q.length>=5 && w.length>=4 && q.length-w.length<=3 && q.startsWith(w)) return .75;
  if(typo && q.length>=4 && w.length>=4 && near1(w,q)) return .6;
  return 0;
}
function modeFind(text){
  const qs=mwords(text).filter(q=>!MSTOP.has(q));
  if(!qs.length) return null;
  const X=mfIndex();
  // An exact word beats a near one ("lifting" is Workout's word, not Lift the Mood's
  // name with an ending on it), and among keywords the one listed earlier is the one the
  // collection is built around ("concentrate" opens Focus's list and is sixth in Can't
  // Zone In's). Both are small, so they only ever break ties.
  const one=(x,q,typo)=>{
    const best=(ws,wt,min)=> q.length<min ? 0 : wt*Math.max(0,...ws.map((w,i)=>{
      const f=mfit(w,q,typo); if(!f) return 0;
      return f + (f===1?.15:0) - .1*i/Math.max(1,ws.length); }));
    const loud = MLOUD[q] && MLOUD[q].includes(x.lv) ? 1.5 : 0;
    return Math.max(best(x.name,4,1), best(x.key,3,2), best(x.deck,2,3), best(x.lede,1,4), loud); };
  // a typed word is read as a typo only when it finds nothing as typed: "bummer" is a word
  // of its own and must not also bring in everything with "summer" in it
  const per=qs.map(q=>{ const s=X.map(x=>one(x,q,false));
    return s.some(v=>v>0) ? s : X.map(x=>one(x,q,true)); });
  const out=[];
  X.forEach((x,i)=>{ let sc=0, hit=0;
    for(const s of per) if(s[i]>0){ sc+=s[i]; hit++; }
    if(hit) out.push({m:x.m, sc, hit}); });
  return out.sort((a,b)=>b.hit-a.hit || b.sc-a.sc || a.m[1].localeCompare(b.m[1]));
}
function modeFindHtml(){
  return `<div class="mfind" role="search">`
    + `<svg class="mfico" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5"/><path d="M13 13l4 4"/></svg>`
    + `<input class="mfindin" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off"`
    + ` autocapitalize="none" spellcheck="false" data-1p-ignore data-lpignore="true"`
    + ` placeholder="A mood, a place, a moment" aria-label="Find a collection by mood, place, moment or feeling">`
    + `<button type="button" class="mfclear" aria-label="Clear" hidden><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg></button>`
    + `</div>`;
}
// what the filter shows in place of the sorted sections while something is typed
function modeFindOut(text){
  const r=modeFind(text);
  if(!r) return "";
  // Nothing found is not a dead end. The words the message used to suggest typing are
  // looked up here instead, and what they find is shown: a feeling, a place, a drive and
  // two times of day, one collection each, ready to tap rather than to retype.
  if(!r.length){
    const seen=new Set(), alt=[];
    for(const w of MFTRY){ const f=modeFind(w); const m=f&&f.find(x=>!seen.has(x.m[0]));
      if(m){ seen.add(m.m[0]); alt.push(m.m); } }
    return `<section class="modesec mfres mfalt"><h3 class="modesech"><span class="msecttl">Nothing fits</span>`
      + `<span class="msecsub">“${esc(text.trim())}”. Start from one of these</span></h3>`
      + modeGrid(alt) + `</section>`;
  }
  return `<section class="modesec mfres"><h3 class="modesech"><span class="msecttl">`
    + `${r.length===1?"One fits":spellCount(r.length)+" fit"}</span>`
    + `<span class="msecsub">“${esc(text.trim())}”</span></h3>`
    + modeGrid(r.map(x=>x.m)) + `</section>`;
}
function runModeFind(inp){
  const page=inp.closest(".ppage"); if(!page) return;
  const v=inp.value, on=!!modeFind(v);
  let out=page.querySelector(".mfindout");
  if(!out){ out=document.createElement("div"); out.className="mfindout"; out.setAttribute("aria-live","polite");
    const list=page.querySelector(".modelist"); if(list) list.before(out); }
  out.innerHTML=on ? modeFindOut(v) : "";
  page.classList.toggle("mfinding",on);
  const c=page.querySelector(".mfclear"); if(c) c.hidden=!v;
}
document.addEventListener("input",e=>{ const t=e.target; if(t&&t.classList&&t.classList.contains("mfindin")) runModeFind(t); });
// On a phone the keyboard takes the bottom half of the screen, which is where the sheet
// was showing the matches. While the field has focus the sheet goes almost to the top,
// the field scrolls up under the header, and the body is padded by the keyboard's height
// so the last match can still be scrolled clear of it.
function kbdPad(){
  const b=$("panelBody"), vv=window.visualViewport; if(!b) return;
  const kb = KBDFIELD && vv ? Math.max(0, Math.round(innerHeight-(vv.height+vv.offsetTop))) : 0;
  b.style.paddingBottom = kb ? kb+"px" : "";
}
// Below the header, not under it. The header's row is short and its buttons overhang
// it, so the row's own height put the field behind them: the band painted on scroll is
// what has to be cleared, and it is at least a tap target plus its 8px.
function fieldToTop(inp,smooth){
  const b=$("panelBody"); if(!b) return;
  const nav=b.querySelector(".pcard > .navrow");
  const tap=parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--tap"))||44;
  const band=Math.max(nav?nav.getBoundingClientRect().height:0, tap+8);
  const br=b.getBoundingClientRect(), ir=inp.getBoundingClientRect();
  b.scrollTo({top: Math.max(0, b.scrollTop + (ir.top-br.top) - band - 10), behavior: smooth&&!reduce?"smooth":"auto"});
}
// Raise the sheet and lift the field on the touch, before the focus: iOS pans the page to
// a field as it focuses it, and a field already near the top gives it nothing to pan for.
function kbdUp(t){
  if(!OVERLAY) return;
  const first=!KBDFIELD; KBDFIELD=true;
  if(!OPEN) setOpen(true); else syncSheetH();
  kbdPad();
  if(first) fieldToTop(t,false);
  // and again once the sheet has finished growing and the keyboard is up
  setTimeout(()=>{ kbdPad(); fieldToTop(t,true); },360);
}
// The tap is taken at touchend, not touchstart: moving the field out from under a finger
// that is still down cancels the focus. Here the finger is up, so the field is placed
// first and then focused in the same gesture, which is what lets iOS raise its keyboard
// for a focus() call. A touch that moved is a scroll and is left alone.
let MFT=null;
document.addEventListener("touchstart",e=>{
  const t=e.target; MFT = t&&t.classList&&t.classList.contains("mfindin") && document.activeElement!==t
    ? {t, x:e.touches[0].clientX, y:e.touches[0].clientY} : null;
},{capture:true,passive:true});
document.addEventListener("touchend",e=>{
  const s=MFT; MFT=null; if(!s || !OVERLAY) return;
  const c=e.changedTouches[0]; if(Math.hypot(c.clientX-s.x,c.clientY-s.y)>10) return;
  e.preventDefault();
  kbdUp(s.t);
  s.t.focus({preventScroll:true});
},{capture:true,passive:false});
document.addEventListener("focusin",e=>{
  const t=e.target; if(t&&t.classList&&t.classList.contains("mfindin")) kbdUp(t);
});
document.addEventListener("focusout",e=>{
  const t=e.target; if(!(t&&t.classList&&t.classList.contains("mfindin"))) return;
  KBDFIELD=false; kbdPad(); syncSheetH();
});
if(window.visualViewport) visualViewport.addEventListener("resize",()=>{ if(KBDFIELD) kbdPad(); });
document.addEventListener("click",e=>{
  const c=e.target.closest&&e.target.closest(".mfclear"); if(!c) return;
  const i=c.parentNode.querySelector(".mfindin"); if(!i) return;
  i.value=""; runModeFind(i); i.focus();
});
// Escape clears what is typed first; a second Escape goes back, as it does everywhere else
document.addEventListener("keydown",e=>{
  const t=e.target; if(!(t&&t.classList&&t.classList.contains("mfindin"))) return;
  if(e.key==="Escape" && t.value){ e.stopPropagation(); e.preventDefault(); t.value=""; runModeFind(t); }
  if(e.key==="Enter"){ e.preventDefault(); t.blur(); }
},true);
// The collections this style turns up in. The rest of the panel says what the style is
// and where it came from; this says what it is for, which is the question a collection
// answers. 92 of the 461 styles are in none, and those get no section rather than an
// empty one.
function inModesSect(n){
  if(typeof MODES==="undefined") return "";
  const mine=MODES.filter(m=>m[4].some(p=>p[0]===n.id));
  if(!mine.length) return "";
  // the same side-scrolling row the artists above it use, which is the same row the root
  // panel puts collections in. .mrow and .whorow.acrow are one rule, and the drag-to-
  // scroll handler already binds to both.
  return sect("inmodes","Collections",
    `<div class="mrow" role="list">${mine.map(m=>modeTile(m)).join("")}</div>`,
    `<span class="sectaside">${mine.length}</span>`,
    // the heading opens every collection, as the root's does: a section named for a place
    // in the app is the way to that place
    "modes", "Where this style turns up.");
}

// ---------- the panel as a stack of pages ----------
// Pushing slides the new page in from the right and the old one a little to the left,
// and the panel's own back button pops it. The alternative was a menu thrown over the
// top of the panel, which told you nothing about where you had been.
let PSTACK=[];
function panelCard(){ return $("panelBody").querySelector(".pcard"); }
function wrapStack(card){
  if(!card || card.querySelector(":scope > .pstack")) return null;
  const nav=card.querySelector(":scope > .navrow");
  const stack=document.createElement("div"); stack.className="pstack";
  const page=document.createElement("div"); page.className="ppage"; page.dataset.p="root";
  [...card.children].forEach(k=>{ if(k!==nav) page.appendChild(k); });
  stack.appendChild(page); card.appendChild(stack);
  return stack;
}
function resetPages(){ PSTACK=[]; }
// Twelve picks fitted on a screen and needed no order but the one they were written in.
// Forty do not, so the order is stated and chosen. Best fit is that written order, which
// is the collection's own argument about what fits it best, and stays the default. It was
// labelled Relevance, which reads like a search score; nothing is scored, it is editorial.
const PICKSORT_KEY="musicatlas.picksort";
const PICKSORTS=[
  ["fit","Best fit","Best fit for this collection first"],
  ["az","A\u2013Z","By name, A to Z"],
  ["used","Most used","What this browser opens most"]];
// The era switch narrows a collection to the styles one generation grew up on: All, then
// oldest to youngest (Vinyl, Cassette, CD, Stream). A control of its own, not entries in the sort menu, where nobody
// would find it: it changes what is listed, the menu only changes the order. Kept on this
// device, so it is set once and holds for every collection. Gen Z keeps the key the first
// version of this switch ("What's Current") saved, so nobody's setting is lost.
const PICKFILT_KEY="musicatlas.pickfilter";
// It asks who is listening, because that is why anyone would touch it: you alone, the
// kids in the back seat, the parents at dinner. The answers are ages, which everyone
// knows, rather than generations, which people are unsure of, and each age keeps what it
// plays now (AGES), old and new, not only what it grew up on. Everyone is the default.
const GENSTOPS=[
  ["all","Everyone","Everyone: all {n} styles","everyone"],
  ["2","Under 30","Popular with under-30s: {n} styles","under-30s"],
  ["3","30–44","Popular with 30 to 44: {n} styles","30 to 44"],
  ["4","45–59","Popular with 45 to 59: {n} styles","45 to 59"],
  ["6","60+","Popular with 60 and up: {n} styles","60 and up"]];
// a setting saved by the earlier versions of this switch lands on the nearest age
const OLDFILT={current:"2",M:"3",X:"4",B:"6"};
function pickFilt(){ try{ let v=localStorage.getItem(PICKFILT_KEY); if(OLDFILT[v]) v=OLDFILT[v];
  return GENSTOPS.some(g=>g[0]===v) ? v : "all"; }catch(e){ return "all"; } }
const genHas=(id,g)=> g==="all" ? true : typeof AGES!=="undefined" && !!AGES[id] && AGES[id].includes(g);
function setPickFilt(v){ try{ localStorage.setItem(PICKFILT_KEY,v); }catch(e){} }
function pickSort(){
  try{ const v=localStorage.getItem(PICKSORT_KEY);
    return PICKSORTS.some(p=>p[0]===v) ? v : "fit";
  }catch(e){ return "fit"; }
}
function setPickSort(v){ try{ localStorage.setItem(PICKSORT_KEY,v); }catch(e){} }
const isCurrent=id=>typeof CURRENT!=="undefined" && !!CURRENT[id];
function pickOrder(m,how){
  const list=m[4].filter(([id])=>byId[id]);
  if(how==="az") return list.slice().sort((a,b)=>
    byId[a[0]].name.localeCompare(byId[b[0]].name));
  if(how==="used"){
    // ties keep the relevance order, so an untouched browser reads top to bottom as
    // written rather than scrambling into whatever order the ids happen to sit in
    const use=styleUse();
    return list.map((p,i)=>[p,i]).sort((a,b)=>
      ((+use[b[0][0]]||0)-(+use[a[0][0]]||0)) || a[1]-b[1]).map(x=>x[0]);
  }
  return list;
}
// the list as shown: in the chosen order, narrowed when the switch says so
function shownPicks(m){
  const l=pickOrder(m,pickSort());
  const g=pickFilt();
  return g==="all" ? l : l.filter(([id])=>genHas(id,g));
}
// left and right step along the generation switch, as a radio group does
document.addEventListener("keydown",e=>{
  const b=e.target.closest && e.target.closest(".pkfilt.gens [data-pickfilt]");
  if(!b || (e.key!=="ArrowLeft" && e.key!=="ArrowRight")) return;
  const all=[...b.parentElement.querySelectorAll("[data-pickfilt]")], i=all.indexOf(b)+(e.key==="ArrowRight"?1:-1);
  const to=all[Math.max(0,Math.min(all.length-1,i))]; if(!to||to===b) return;
  e.preventDefault(); to.focus(); to.click();
});
// Five stops in one track under the question, the one chosen filled. No counts on them: the
// heading and Surprise Me already say how many are shown. An age with nothing in this
// collection is dimmed and cannot be chosen, so the switch never leads to an empty list.
function pickFiltHtml(m){
  const on=pickFilt(), have=m[4].filter(([id])=>byId[id]);
  const i=GENSTOPS.findIndex(g=>g[0]===on);
  return `<p class="pkq" id="pkq-${esc(m[0])}">Who's listening?</p>`
    + `<div class="pkfilt gens" role="radiogroup" aria-labelledby="pkq-${esc(m[0])}" style="--gi:${i};--gn:${GENSTOPS.length}">`
    + `<span class="pkthumb" aria-hidden="true"></span>`
    + GENSTOPS.map(([k,lbl,sr])=>{ const n=have.filter(([id])=>genHas(id,k)).length;
        const off=!n && on!==k;
        return `<button type="button" class="pkfb" role="radio" data-pickfilt="${k}" aria-checked="${on===k}" aria-pressed="${on===k}"`
          + (off?` disabled aria-disabled="true"`:"")
          + ` aria-label="${esc(n ? sr.replace("{n}",n) : lbl+": none in this collection")}" title="${esc(n ? sr.replace("{n}",n) : lbl+": none in this collection")}">`
          + `<span class="pkfl">${esc(lbl)}</span></button>`; }).join("")
    + `</div>`;
}
function pickSortHtml(){
  return inlinePick('class="psortsel"',"Sort this collection.",PICKSORTS,pickSort());
}
// A collection is a shelf of forty now, and picking off a shelf is work. This does the
// picking: one of these, opened, which is the whole transaction most of the time. It takes
// from the collection rather than from the map, so what it lands on is something that
// belongs here, and every one of them has a playlist to play.
function modeTop(m){
  // the count and Surprise Me follow What's Current when it is on, unless it leaves
  // nothing, when they go back to the whole collection
  const cur=pickFilt()!=="all" ? shownPicks(m).length : 0;
  const n=cur || m[4].filter(([id])=>byId[id]).length;
  // The same row as Surprise me on the Explore panel, because it is the same act: the
  // scope is the only difference, and the second line is where that gets said. Drawn as a
  // button in accent fill first, which made it the loudest thing on the page and read as
  // the thing to do rather than the shortcut past the list.
  // the switch first, so Surprise Me sits on the list it draws from, under the choice
  // that decides what that list is
  return pickFiltHtml(m) + `<div class="listgrp modetop">`
    + goRow("random","Surprise Me",`One of these ${n}, at random`,null,
        ` data-pickany="${esc(m[0])}"`,
        `Open one of these ${n} styles, chosen at random`)
    + `</div>`
    // the count beside the heading, so "these 31" above has its referent and the length
    // of the shelf is known before scrolling it
    + `<div class="secthead picksort"><h3 class="secttl">Styles That Fit`
    + `<span class="pkcount" aria-label="${n} styles">${n}</span></h3>`
    + pickSortHtml() + `</div>`;
}
// A collection lists styles. Sometimes one recording is the whole point of it, and
// burying that in a list of forty-three is the wrong shape: this sits above the list on
// its own and opens the song rather than a playlist or a style.
//
// Its link is a whole URL per service, not the id fragment PLAY and SPLAY keep, because a
// track is addressed differently from a playlist. paintPlay repoints it with the rest,
// off .trkbtn, so the service picker moves this too.
function headTrack(k){
  const h = (typeof HEADTRACK!=="undefined") && HEADTRACK[k];
  if(!h) return "";
  // the song on one line with the same listen pill a style row carries: headphones and
  // an arrow out, the service named only to screen readers. The row back to its style on
  // the map went; the song is the point here, not where it is filed.
  return `<div class="trkcard"><div class="trkhead">`
    + `<span class="trktx"><b class="trkttl">${esc(h.title)}</b>`
    + `<span class="trkby">${esc(h.artist)} \u00b7 ${h.year}</span></span>`
    + `<a class="trkbtn" target="_blank" rel="noopener"`
    + ` data-ap="${esc(h.ap||"")}" data-spid="${esc(h.sp||"")}" data-qb="${esc(qbPlay(h.qb||""))}" data-yt="${esc(ytPlay(h.yt||""))}"`
    + ` data-style="${esc(h.title)}" data-lbl="Listen on">`
    + `${HEADPH}<span class="plsvc"></span>${UPRIGHT}</a></div>`
    + (h.why?`<p class="trkwhy">${esc(h.why)}</p>`:"")
    + `</div>`;
}
// The foot of a collection, where the style panel keeps its own: in the flow under
// everything, so it scrolls away rather than sitting over the list.
function pageShareBtn(key,name,label){
  return `<button type="button" class="shbtn wide" data-share`
    + ` data-sharekey="${esc(key)}" data-sharename="${esc(name)}"`
    + ` aria-label="Share ${esc(name)}" title="Share ${esc(name)}">`
    + SHAREGLYPH + TICKGLYPH + `<span class="shlbl">${esc(label||"Share this collection")}</span></button>`;
}
function modePage(k){
  const m=typeof MODES!=="undefined" && MODES.find(x=>x[0]===k);
  if(!m) return null;
  // The page is titled what the circle you pressed is called. It used to be titled with
  // the short descriptor instead, so Focus opened a page headed "Working or studying" and
  // nothing on it said Focus. The descriptor earns its keep as a line under the title.
  return {title:m[1], icon:moodArt(m[0])+`<b class="facefb">${MODEICON[m[0]]||""}</b>`,
    // The name, then one line on when you would reach for it, then the picks. m[3] is a
    // longer paragraph on how the collection sounds; it is not shown. Three stacked texts
    // above the first playlist was a page you read before you got to use it, and the
    // paragraph was the one of the three nobody needed in order to choose. It stays in
    // data.js rather than being deleted, so it can come back without being rewritten.
    iconCls:"hasimg", lv:m[5]||3, deck:m[2], top:headTrack(k)+modeXplay(k)+modeTop(m),
    html:`<div class="picks">${modePicks(m)}</div>`
      + pageShareBtn("mode:"+m[0], m[1])};
}
// The cross-style playlists a collection opens with (MODEXPLAY), as the same cards the
// Across Styles section draws on a style, above the styles that fit.
function modeXplay(k){
  const want=(typeof MODEXPLAY!=="undefined" && MODEXPLAY[k]) || [];
  const xs=want.map(id=>(typeof XPLAY!=="undefined"?XPLAY:[]).find(x=>x.id===id)).filter(Boolean);
  if(!xs.length) return "";
  return `<div class="modexplay"><div class="secthead"><h3 class="secttl">Playlists`
    + `<span class="pkcount" aria-label="${xs.length} playlists">${xs.length}</span></h3></div>`
    + xs.map(x=>xcard(x,null)).join("") + `</div>`;
}
function pageExists(key){
  if(key.indexOf("crate:")===0) return key.length>6;
  if(key.indexOf("mode:")===0) return typeof MODES!=="undefined"
    && MODES.some(m=>m[0]===key.slice(5));
  if(key.indexOf("med:")===0) return !!mediaPage(key.slice(4));
  if(key.indexOf("year:")===0) return isYearKey(key);
  return !!PAGES_DEF[key];
}
function pushPage(key){
  peekEnd();
  if(key.indexOf("mode:")===0) bumpMode(key.slice(5));
  const def = key.indexOf("crate:")===0 ? (()=>sharedCratePage(key))
    : key.indexOf("mode:")===0 ? (()=>modePage(key.slice(5)))
    : key.indexOf("med:")===0 ? (()=>mediaPage(key.slice(4)))
    : isYearKey(key) ? (()=>yearPage(+key.slice(5)))
    : PAGES_DEF[key];
  if(!def) return false;
  const card=panelCard(); if(!card) return false;
  const stack=card.querySelector(":scope > .pstack") || wrapStack(card);
  if(!stack) return false;
  if(PSTACK.length && PSTACK[PSTACK.length-1].key===key) return true;
  const d=def(); if(!d) return false;
  // A page popped in the last quarter second is still in the stack, sliding out. Pushing
  // over it left the page under it showing too: back then a quick tap put the root above
  // the new page, with a back pill and nothing to explain it. It goes now, not later.
  while(stack.children.length>PSTACK.length+1) stack.lastElementChild.remove();
  const body=$("panelBody"), cur=stack.lastElementChild;
  const page=document.createElement("div");
  page.className="ppage pgin"; page.dataset.p=key;
  if(d.lv) page.classList.add("lv"+d.lv);
  // the deck says when you would reach for this page; the lede says what it sounds
  // like. Only the collections carry a deck.
  const h1=`<h1 class="bigttl"><span class="mn">${esc(d.title)}</span></h1>`;
  // a page can flank its title with a control each side (a year's earlier and later)
  const ttl=d.flank?`<div class="pgflank">${d.flank[0]}${h1}${d.flank[1]}</div>`:h1;
  const say=(d.deck?`<p class="pgdeck">${esc(d.deck)}</p>`:"")
    + (d.lede?`<p class="note pglede">${esc(d.lede)}</p>`:"");
  // With a picture, the title and what it says sit in a column beside it, so the
  // description starts where the title does instead of wrapping full width under the
  // circle and leaving a hole next to it. The h1 still holds nothing but the title, which
  // is what the compact header bar and measure() read.
  page.innerHTML=(d.icon
      ? `<div class="pghead"><i class="pgi mi${d.iconCls?" "+d.iconCls:""}">${d.icon}</i>`
        + `<div class="pghtx">${ttl}${say}</div></div>`
      : ttl+say)
    // a slot between the lede and the body, for a control that acts on the whole page
    + (d.top||"")
    + `<div class="more pgbody">${d.html}</div>`;
  histPush();
  PSTACK.push({key,title:d.title,scroll:body.scrollTop});
  setHash(key);
  stack.appendChild(page);
  // Going back is also an instant swap. Animating it hides the outgoing page 240ms later,
  // which takes its height out of the scroller and slides the offset we just restored.
  if(reduce || GOINGBACK){ cur.hidden=true; page.classList.remove("pgin"); }
  else {
    cur.classList.add("pgout");
    requestAnimationFrame(()=>page.classList.remove("pgin"));
    // and if it was popped again before this fires, the page under it is back in front:
    // hiding it then emptied the panel
    const depth=PSTACK.length;
    setTimeout(()=>{ cur.classList.remove("pgout");
      if(PSTACK.length>=depth && cur!==stack.lastElementChild) cur.hidden=true; },240);
  }
  body.scrollTop=0; setOpen(true); syncBack(); closeNav();
  body.dispatchEvent(new Event("scroll"));
  amUpgrade();   // a pushed page brings its own artist links, which start life as search URLs
  requestAnimationFrame(()=>syncRails(page));
  if(isYearKey(key)) paintSongArt(page);
  paintPlay();   // and its own play links, which have no href until the service is read
  return true;
}
function popPage(){
  peekEnd();
  if(!PSTACK.length) return false;
  const card=panelCard(), stack=card&&card.querySelector(":scope > .pstack");
  if(!stack){ PSTACK=[]; syncBack(); return false; }
  const body=$("panelBody"), cur=stack.lastElementChild, prev=cur.previousElementSibling;
  const was=PSTACK.pop();
  setHash(PSTACK.length ? PSTACK[PSTACK.length-1].key : (state.sel||""));
  if(prev){ prev.hidden=false; if(!reduce){ prev.classList.add("pgout");
    requestAnimationFrame(()=>prev.classList.remove("pgout")); } }
  if(reduce) cur.remove();
  else { cur.classList.add("pgin");
    setTimeout(()=>{ if(!cur.isConnected) return; cur.remove(); if(prev) body.scrollTop=was.scroll||0;
      body.dispatchEvent(new Event("scroll")); },240); }
  if(reduce && prev) body.scrollTop=was.scroll||0;
  syncBack();
  body.dispatchEvent(new Event("scroll"));
  return true;
}

// ---------- pages inside the panel ----------
// A panel is a stack. Tapping a row pushes a page in from the right and the back button
// pops it, rather than unfolding a block under your thumb or throwing a menu over the
// top: a list of seventeen styles is a place you go, not a thing that drops down.
// ---------- the order the most influential come in ----------
// The page is an argument about influence, so influence is the default and stays first.
// The other two are the same pair the collections page offers, for the same reasons: a
// name you already know, or the ones this browser keeps opening.
const TOPSORT_KEY="musicatlas.topsort";
const TOPSORTS=[
  ["infl","Influence","Most came out of it first"],
  ["az","A\u2013Z","By name, A to Z"],
  ["used","Most used","What this browser opens most"]];
function topSort(){
  try{ const v=localStorage.getItem(TOPSORT_KEY);
    return TOPSORTS.some(t=>t[0]===v) ? v : "infl";
  }catch(e){ return "infl"; }
}
function setTopSort(v){ try{ localStorage.setItem(TOPSORT_KEY,v); }catch(e){} }
function topOrderBy(how){
  const ids=topIds();
  if(how==="az") return ids.slice().sort((a,b)=>byId[a].name.localeCompare(byId[b].name));
  if(how==="used"){
    // ties keep the influence order, so an untouched browser reads as the page's own
    // argument rather than scrambling into whatever order the ids happen to sit in
    const use=styleUse();
    return ids.map((id,i)=>[id,i]).sort((a,b)=>
      ((+use[b[0]]||0)-(+use[a[0]]||0)) || a[1]-b[1]).map(x=>x[0]);
  }
  return ids;
}
function topSortHtml(){
  return `<div class="secthead picksort"><h3 class="secttl">Sorted by `
    + inlinePick('class="tsortsel"',"Sort the most influential.",TOPSORTS,topSort())
    + `</h3></div>`;
}
// The same structures the Collections page uses, row for row: a rounded square of the
// art, the name, one line on what it is, the count before the chevron, and the list cut
// into titled sections wherever the sort cuts it. Two pages of the same kind should not
// look like two different components. The square is tinted with the family's colour, so
// a style whose art has not loaded still says where it lives.
function topRow(id){
  const x=byId[id], n=x.children.length;
  const deck=(typeof DESC!=="undefined"&&DESC[id]) || (FAM[x.fam].name+" \u00b7 "+(x.disp||x.year));
  return `<button type="button" class="moderow toprow" data-go="${esc(id)}"`
    + ` style="--lvc:${esc(FAM[x.fam].c)}" title="Show ${esc(x.name)} on the map"`
    + ` aria-label="${esc(x.name)}. ${n} styles came out of it. Shows it on the map.">`
    + `<i class="mrart hasimg">${cover(id,x,true)}</i>`
    + `<span class="mrtx"><b class="mrlbl">${esc(x.name)}</b>`
    + `<span class="mrdeck">${esc(deck)}</span></span>`
    + `<em class="mrct">${n}</em>` + GOCHEV + `</button>`;
}
// Influence is cut into bands by how much came out of each, the way Quietest is cut into
// bands of intensity; A to Z by letter; Most used by what this browser has opened.
const TOPBANDS=[[15,"Fifteen or More"],[12,"Twelve to Fourteen"],[0,"Under Twelve"]];
function topSections(how){
  const ids=topOrderBy(how), out=[];
  const add=(key,title,sub,id)=>{ const g=out[out.length-1];
    if(g && g.key===key) g.rows.push(id); else out.push({key,title,sub,rows:[id]}); };
  if(how==="az"){ ids.forEach(id=>{ const k=byId[id].name[0].toUpperCase(); add(k,k,"",id); }); return out; }
  if(how==="used"){
    const use=styleUse(), hot=ids.filter(id=>(+use[id]||0)>0), cold=ids.filter(id=>!((+use[id]||0)>0));
    if(hot.length) out.push({key:"hot",title:"Opened Here",sub:"What this browser comes back to",rows:hot});
    if(cold.length) out.push({key:"cold",title:hot.length?"Not Opened Yet":"Everything",sub:hot.length?"":"Nothing opened here yet",rows:cold});
    return out; }
  ids.forEach(id=>{ const n=byId[id].children.length, b=TOPBANDS.find(t=>n>=t[0]);
    add("b"+b[0],b[1],"Styles that came out of each",id); });
  return out;
}
function topListHtml(){
  const secs=topSections(topSort()).map(g=>
    `<section class="modesec" aria-labelledby="tsec-${esc(String(g.key))}">`
    + `<h3 class="modesech" id="tsec-${esc(String(g.key))}"><span class="msecttl">${esc(g.title)}</span>`
    + (g.sub?`<span class="msecsub">${esc(g.sub)}</span>`:"")
    + `<span class="sectaside">${g.rows.length}</span></h3>`
    + `<div class="moderows listgrp" role="list">${g.rows.map(topRow).join("")}</div></section>`).join("");
  return `<div class="modelist toplist">${secs}</div>`;
}
// ---------- a year ----------
// Tap a year on the timeline and this is what was going on: the ten biggest songs on the
// Billboard Hot 100 that year (HITS, from 1959), the styles that were taking off, and the
// styles that began. The map lights all of them while the page is up. The earlier and
// later arrows swap the page in place, so back still means back to where you were.
const YMIN=1900, YMAX=END;
const isYearKey=k=>/^year:\d{4}$/.test(k||"") && +k.slice(5)>=YMIN && +k.slice(5)<=YMAX;
// Taking off: of the artists the atlas names for a style, how many started out in the six
// years up to this one and were still going in it. A share, so a style with eight names
// and five newcomers outranks one with forty and six; four names with years at least,
// so one early starter does not make a scene.
function yearRising(Y){
  const out=[];
  for(const x of nodes){ if(x.year>Y) continue;
    const names=[...new Set([...(ART[x.id]||[]),...(ROSTER[x.id]||[])])];
    const sp=names.map(n=>ACTIVE[n]).filter(Boolean); if(sp.length<4) continue;
    const fresh=sp.filter(([a,b])=>a<=Y && a>=Y-6 && (b||YMAX)>=Y).length;
    if(fresh>=2) out.push({id:x.id,fresh,of:sp.length,score:fresh/sp.length}); }
  return out.sort((a,b)=>b.score-a.score||b.fresh-a.fresh).slice(0,8);
}
const yearHits=Y=>(typeof HITS!=="undefined" && HITS[Y]) || [];
const yearNew=Y=>nodes.filter(x=>x.year===Y).map(x=>x.id);
// the styles that held the most of the year's Hot 100, wherever they began (POPULAR)
const yearPopular=Y=>((typeof POPULAR!=="undefined" && POPULAR[Y]) || []).filter(([id])=>byId[id]);
function yearSets(Y){
  return {hit:new Set(yearHits(Y).map(h=>h[2]).filter(id=>byId[id])),
    up:new Set([...yearPopular(Y).map(p=>p[0]),...yearRising(Y).map(r=>r.id),...yearNew(Y)])};
}
// the first name on a credit, which is whose face or record a card shows
const leadArtist=a=>a.split(/ (?:Featuring|featuring|Feat\.|feat\.|With|with|&|And His|and His|And The|and The|x|X|Duet With|, )/)[0].trim();
// a style as the Most Influential rows draw it: its art, its name, its one line
function yearRow(id,detail){
  const x=byId[id], deck=(typeof DESC!=="undefined"&&DESC[id]) || (FAM[x.fam].name+" \u00b7 "+(x.disp||x.year));
  return `<button type="button" class="moderow toprow" data-go="${esc(id)}" style="--lvc:${esc(FAM[x.fam].c)}"`
    + ` title="Show ${esc(x.name)} on the map" aria-label="${esc(x.name)}. ${esc(deck)}${detail?" "+esc(detail)+".":""} Shows it on the map.">`
    + `<i class="mrart hasimg">${cover(id,x,true)}</i>`
    + `<span class="mrtx"><b class="mrlbl">${esc(x.name)}</b><span class="mrdeck">${esc(deck)}</span></span>`
    + (detail?`<em class="mrct yrct">${esc(detail)}</em>`:"") + GOCHEV + `</button>`;
}
// The record each song came out on, looked up from Apple's catalogue the first time a year
// is opened and kept on this device. The circle starts as the artist's photo or silhouette
// and the cover slides in over it when it arrives; offline, it simply stays as it was.
let SONGART={}; try{ SONGART=JSON.parse(localStorage.getItem("songart")||"{}")||{}; }catch(e){}
// The same lookup gives the song's own page in Apple Music, which is where the card links.
// A search link was what it had before, and the Music app on a Mac opens a search link by
// launching and then doing nothing. Kept beside the art; "" when the catalogue had no match.
let SONGURL={}; try{ SONGURL=JSON.parse(localStorage.getItem("songurl")||"{}")||{}; }catch(e){}
const songKey=(t,a)=>t+"\u0000"+a;
function songArt(t,a){
  const k=songKey(t,a); if(SONGART[k]!==undefined && SONGURL[k]!==undefined) return Promise.resolve(SONGART[k]);
  const norm=v=>String(v||"").toLowerCase().replace(/\(.*?\)|\[.*?\]/g,"").replace(/[^a-z0-9]+/g," ").trim();
  const nt=norm(t), na=norm(leadArtist(a));
  return fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(t+" "+leadArtist(a))}&entity=song&limit=8&country=US`)
    .then(r=>r.json()).then(j=>{ const rs=j.results||[];
      const hit=rs.find(r=>norm(r.trackName).startsWith(nt) && norm(r.artistName).includes(na))
        || rs.find(r=>norm(r.artistName).includes(na)) || null;
      SONGART[k]=hit&&hit.artworkUrl100 ? hit.artworkUrl100.replace(/100x100bb/,"300x300bb") : "";
      SONGURL[k]=hit&&/^https:\/\/music\.apple\.com\//.test(hit.trackViewUrl||"") ? hit.trackViewUrl.replace(/[?&]uo=\d+/,"") : "";
      try{ localStorage.setItem("songart",JSON.stringify(SONGART)); localStorage.setItem("songurl",JSON.stringify(SONGURL)); }catch(e){}
      return SONGART[k]; }).catch(()=>null);
}
// Apple Music only: the card goes to the song itself once it has been looked up. Failing
// that, the artist's page, and only then the search it used to open.
function songHref(t,a){
  const u=SONGURL[songKey(t,a)]; if(u) return u;
  const who=leadArtist(a); return AMID[who] ? amHref(who) : svcHref(t+" "+a);
}
function songLink(el){ if(SVC==="apple") el.href=songHref(el.dataset.song,el.dataset.by); }
// a tap before the lookup has come back waits for it rather than opening the search: the
// tab is opened inside the tap, so it is not blocked, and pointed where it goes once known
document.addEventListener("click",e=>{
  const el=e.target.closest && e.target.closest("a.hitsong[data-song]");
  if(!el || SVC!=="apple" || e.metaKey||e.ctrlKey||e.shiftKey) return;
  const t=el.dataset.song, by=el.dataset.by;
  if(SONGURL[songKey(t,by)]){ el.href=SONGURL[songKey(t,by)]; return; }
  e.preventDefault();
  const w=window.open("about:blank","_blank");
  const go=()=>{ const u=songHref(t,by); el.href=u; if(w) w.location.href=u; else location.href=u; };
  Promise.race([songArt(t,by),new Promise(r=>setTimeout(r,4000))]).then(go,go);
});
function paintSongArt(root){
  (root||document).querySelectorAll(".hitsong[data-song]:not([data-art])").forEach(el=>{
    el.dataset.art="1";
    songArt(el.dataset.song,el.dataset.by).then(u=>{ songLink(el); if(!u) return;
      const face=el.querySelector(".hitface"); if(!face) return;
      const img=new Image(); img.alt=""; img.decoding="async"; img.className="hitrec";
      // the record replaces the stand-in outright: the silhouette's ink filter applies to
      // every image in a .hasfb face, and would tint the cover too
      img.onload=()=>{ face.querySelectorAll("img").forEach(i=>i.remove()); face.classList.remove("hasfb","hascov");
        face.appendChild(img); face.classList.add("hasimg","hasrec"); };
      img.src=u; }); });
}
document.addEventListener("scroll",e=>{ const r=e.target;
  if(!r.classList || !r.classList.contains("hitrail")) return;
  const w=r.parentElement, end=r.scrollWidth-r.clientWidth-4;
  w.querySelector(".hitpg.prev").hidden=r.scrollLeft<4; w.querySelector(".hitpg.next").hidden=r.scrollLeft>=end; },true);
function yearPage(Y){
  if(!(Y>=YMIN && Y<=YMAX)) return null;
  // each style is listed once: what was biggest first, then what was taking off, then new
  const born=yearNew(Y), pop=yearPopular(Y).filter(([id])=>!born.includes(id)),
    up=yearRising(Y).filter(r=>!born.includes(r.id) && !pop.some(p=>p[0]===r.id)), hits=yearHits(Y);
  // the year sits between its arrows: round buttons, each named for the year it goes to
  const nav=(y,dir)=> y<YMIN||y>YMAX ? `<span class="yrstep off" aria-hidden="true"></span>`
    : `<button type="button" class="yrstep" data-year="${y}" aria-label="${y}" aria-haspopup="menu" title="${y} \u00b7 hold for decades">`
      + (dir<0?`<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4.5 7 10l5.5 5.5"/></svg>`
              :`<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 4.5 13 10l-5.5 5.5"/></svg>`)
      + `</button>`;
  const head=(t,n)=>`<h3 class="modesech yrsech"><span class="msecttl">${esc(t)}</span>`
    + (n?`<span class="sectaside">${n}</span>`:"") + `</h3>`;
  // a card per song, side by side: the record in a circle, then the song, who, and the
  // style it belongs to under its own art, so all ten styles are a swipe away instead of
  // a scroll down
  const song=(h,i)=>{ const [t,a,id]=h, x=byId[id];
    return `<div class="hitcard">`
      + `<a class="hitsong" href="${svcHref(t+" "+a)}" target="_blank" rel="noopener" title="Find it in ${svcName()}"`
      + ` data-song="${esc(t)}" data-by="${esc(a)}">`
      + `<span class="hitart">${artFace(leadArtist(a),"hitface mi")}<em class="hitn">${i+1}</em></span>`
      + `<b class="hitttl">${esc(t)}</b><span class="hitby">${esc(a)}</span></a>`
      + (x?`<button type="button" class="hitsty" data-go="${x.id}" title="${esc(x.name)} on the map">`
        + `<i class="hitsart hasimg">${cover(x.id,x,true)}</i><span>${esc(x.name)}</span></button>`:"")
      + `</div>`; };
  const charts = hits.length
    ? head("On the Charts") + `<div class="hitwrap"><div class="hitrail" role="list">${hits.map(song).join("")}</div>`
      // a mouse has no sideways swipe, so the rail gets arrows where one can hover
      + `<button type="button" class="hitpg prev" data-hitpg="-1" aria-label="Earlier on the chart" hidden><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4.5 7 10l5.5 5.5"/></svg></button>`
      + `<button type="button" class="hitpg next" data-hitpg="1" aria-label="Further down the chart"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 4.5 13 10l-5.5 5.5"/></svg></button></div>`
    : "";   // no chart that year (the Hot 100 starts in 1959): the section is left out
  // biggest first. The share itself is left off: it is of the whole chart, of which only
  // about two fifths finds a style, so even the year's leader reads as a few percent
  const popular = pop.length ? head("Most Popular",pop.length)
    + `<div class="moderows listgrp yrrows" role="list">${pop.map(([id])=>yearRow(id,"")).join("")}</div>` : "";
  const rising = up.length
    ? head("Taking Off",up.length)
      + `<div class="moderows listgrp yrrows" role="list">${up.map(r=>yearRow(r.id,r.fresh+" new")).join("")}</div>`
    : "";
  const newborn = born.length ? head("New This Year",born.length)
    + `<div class="moderows listgrp yrrows" role="list">${born.map(id=>yearRow(id,"")).join("")}</div>` : "";
  return {title:String(Y),
    flank:[nav(Y-1,-1),nav(Y+1,1)],
    html:`<div class="yrpage">${charts}${popular}${rising}${newborn}`
      + (charts||popular||rising||newborn?"":`<p class="note yrnone">Nothing on the atlas for this year.</p>`) + `</div>`
      + `<p class="note yrsrc">Charts: Billboard Hot 100, each song scored 101 minus its position for every week that year, via the weekly archive at github.com/mhollingshead/billboard-hot-100. Most popular: the styles with the most of the year's chart points, from songs by artists the atlas names for them. Taking off: the share of a style's named artists who started in the six years up to this one.</p>`
      + pageShareBtn("year:"+Y,String(Y),"Share this year")};
}
// the year the map is lit for, or null; undefined forces the next sync to redo it
let YLIT=null;
function syncYear(force){
  const top=PSTACK.length?PSTACK[PSTACK.length-1].key:"";
  const Y = !state.sel && isYearKey(top) ? +top.slice(5) : null;
  const svg=$("chart"); if(!svg) return;
  const changed = force || Y!==YLIT;
  if(changed){
    svg.querySelectorAll(".n.yh,.n.yt").forEach(g=>g.classList.remove("yh","yt"));
    svg.classList.toggle("yrlit",Y!=null);
    if(Y!=null){ const s=yearSets(Y);
      svg.querySelectorAll(".n").forEach(g=>{ const k=g.dataset.id;
        if(s.hit.has(k)) g.classList.add("yh"); else if(s.up.has(k)) g.classList.add("yt"); }); }
  }
  const was=YLIT; YLIT=Y;
  if(Y==null){ if(was!=null) paintYear(); return; }
  const x=xOf(Y), ln=document.getElementById("yrguide");
  axisPill("axsel",x,String(Y),"axsel");
  if(ln){ ln.setAttribute("x1",x); ln.setAttribute("x2",x); ln.setAttribute("y2",svg.getAttribute("height")||9999); ln.removeAttribute("visibility"); }
  // bring the year into view, a third of the way across, when it is a new one
  if(changed && was!==Y){ const sc=$("scroller"), left=Math.max(0,x-sc.clientWidth/3);
    if(Math.abs(sc.scrollLeft-left)>sc.clientWidth/4) sc.scrollTo({left,behavior:reduce?"auto":"smooth"}); }
}
// The year at the middle of the map as it is scrolled. Back in the roots, before the charts
// begin (where the map opens), it is this year instead: a page of what is playing now beats
// a page about 1959 for somebody who has not scrolled yet.
function viewYear(){
  const sc=$("scroller"), ax=$("axis");
  const s=sc.getBoundingClientRect(), a=ax.getBoundingClientRect();
  const y=yearAt(s.left+s.width/2-a.left);
  const first=typeof HITS!=="undefined" ? Math.min(...Object.keys(HITS).map(Number)) : 1950;
  if(y==null || y<first) return END;
  return Math.round(Math.min(END,y));
}
// open a year: in place over a year page already showing, otherwise as a new page
function openYear(Y){
  Y=Math.max(YMIN,Math.min(YMAX,Math.round(Y)));
  const top=PSTACK.length?PSTACK[PSTACK.length-1].key:"";
  if(isYearKey(top) && !state.sel){ swapYear(Y); return; }
  if(state.sel) clearSel();
  pushPage("year:"+Y);
}
// Hold either arrow and a menu of decades opens beside it: a quicker way from 1962 to
// the 2010s than fifty taps. A right-click opens it too. The release that ends a hold
// does not also step the year, and the menu goes on a choice, a tap outside, Escape,
// or the panel scrolling.
let DEC=null, decHeld=false, decTimer=0;
function decClose(){ if(DEC){ DEC.el.remove(); const b=DEC.btn; DEC=null; if(b&&b.isConnected) b.setAttribute("aria-expanded","false"); } }
function decOpen(btn){
  decClose();
  const top=PSTACK.length?PSTACK[PSTACK.length-1].key:"", Y=isYearKey(top)?+top.slice(5):+btn.dataset.year;
  const cur=Math.floor(Y/10)*10, el=document.createElement("div");
  el.className="stepmenu decmenu"; el.setAttribute("role","menu"); el.setAttribute("aria-label","Jump to a decade");
  let h=`<div class="stephd">Jump to a decade</div>`;
  for(let d=Math.floor(YMIN/10)*10; d<=YMAX; d+=10)
    h+=`<button type="button" role="menuitem" class="stepit decit${d===cur?" on":""}" data-dec="${d}">`
      + `<span class="stepnm">${d}s</span>${d===cur?`<span class="stepyr">${Y}</span>`:""}</button>`;
  el.innerHTML=h; document.body.appendChild(el);
  // under the arrow, kept on screen; the decade you are in scrolled into view
  const r=btn.getBoundingClientRect(), w=el.offsetWidth, hh=el.offsetHeight, m=8;
  let x=btn.matches(".yrstep:first-child")?r.left:r.right-w; x=Math.max(m,Math.min(x,innerWidth-m-w));
  let y=r.bottom+6; if(y+hh>innerHeight-m) y=Math.max(m,r.top-6-hh);
  el.style.left=Math.round(x)+"px"; el.style.top=Math.round(y)+"px";
  const on=el.querySelector(".decit.on")||el.querySelector(".decit");
  el.scrollTop=Math.max(0,on.offsetTop-(el.clientHeight-on.offsetHeight)/2); on.focus({preventScroll:true});
  btn.setAttribute("aria-expanded","true");
  DEC={el,btn};
}
document.addEventListener("pointerdown",e=>{
  if(DEC && !e.target.closest(".decmenu")) decClose();
  const b=e.target.closest && e.target.closest(".pgflank .yrstep[data-year]"); if(!b) return;
  decHeld=false; clearTimeout(decTimer);
  decTimer=setTimeout(()=>{ decHeld=true; if(navigator.vibrate) try{ navigator.vibrate(8); }catch(_){}
    decOpen(b); },450);
},true);
["pointerup","pointercancel","pointerleave"].forEach(t=>document.addEventListener(t,e=>{
  if(e.target.closest && e.target.closest(".pgflank .yrstep")) clearTimeout(decTimer); },true));
document.addEventListener("contextmenu",e=>{
  const b=e.target.closest && e.target.closest(".pgflank .yrstep[data-year]"); if(!b) return;
  e.preventDefault(); clearTimeout(decTimer); decHeld=true; decOpen(b);
},true);
// the click that ends a hold is swallowed, so the year stays where the menu opened it
document.addEventListener("click",e=>{
  if(decHeld && e.target.closest && e.target.closest(".pgflank .yrstep")){ e.preventDefault(); e.stopImmediatePropagation(); decHeld=false; return; }
  const it=e.target.closest && e.target.closest(".decmenu .decit");
  if(it){ e.preventDefault(); e.stopImmediatePropagation(); const d=+it.dataset.dec; decClose(); openYear(d<YMIN?YMIN:d); }
},true);
document.addEventListener("keydown",e=>{
  if(!DEC) return;
  if(e.key==="Escape"){ e.preventDefault(); e.stopImmediatePropagation(); const b=DEC.btn; decClose(); b.focus(); return; }
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){ e.preventDefault(); e.stopImmediatePropagation();
    const its=[...DEC.el.querySelectorAll(".decit")], i=its.indexOf(document.activeElement);
    const n=its[Math.max(0,Math.min(its.length-1,(i<0?0:i)+(e.key==="ArrowDown"?1:-1)))]; n.focus(); n.scrollIntoView({block:"nearest"}); }
},true);
addEventListener("resize",decClose);
document.addEventListener("scroll",e=>{ if(DEC && !(e.target.closest && e.target.closest(".decmenu"))) decClose(); },true);
function swapYear(Y){
  const card=panelCard(), stack=card&&card.querySelector(":scope > .pstack"), page=stack&&stack.lastElementChild;
  const d=yearPage(Y); if(!page||!d) return;
  page.dataset.p="year:"+Y;
  page.innerHTML=`<div class="pgflank">${d.flank[0]}<h1 class="bigttl"><span class="mn">${esc(d.title)}</span></h1>${d.flank[1]}</div>`
    + `<div class="more pgbody">${d.html}</div>`;
  const t=PSTACK[PSTACK.length-1]; t.key="year:"+Y; t.title=d.title;
  setHash(t.key); syncBack(); paintSongArt(page);
  const body=$("panelBody"); body.scrollTop=0; body.dispatchEvent(new Event("scroll"));
}
function styleRows(ids,detail){
  return `<div class="listgrp plist">` + ids.map(id=>{ const x=byId[id];
    return `<button type="button" class="listrow" data-go="${x.id}">`
      + `<i class="dot" style="background:${FAM[x.fam].c}"></i>`
      + `<span class="lrlbl">${esc(x.name)}</span>`
      + `<em class="lrct">${detail(x)}</em>${GOCHEV}</button>`; }).join("") + `</div>`;
}
// The lede on the Collections page said "Twenty-eight" in prose, which was true until a
// twenty-ninth was added and then quietly was not. Counted, not claimed.
const SPELLED=["zero","one","two","three","four","five","six","seven","eight","nine","ten",
  "eleven","twelve","thirteen","fourteen","fifteen","sixteen","seventeen","eighteen",
  "nineteen","twenty"];
function spellCount(n){
  const w = n<=20 ? SPELLED[n]
    : n<30 ? "twenty-"+SPELLED[n-20]
    : n<40 ? "thirty-"+SPELLED[n-30] : String(n);
  return w.charAt(0).toUpperCase()+w.slice(1);
}
const PAGES_DEF={
  artists:()=>{
    const n=state.sel?byId[state.sel]:null; if(!n) return null;
    const all=artistAll(n), key=n.whoList||[];
    // the same symbol and the same colour the circle upstairs wears, so a name you saw in
    // the row is the same thing here. Tinted rather than filled, which is what the ways in
    // do between their circles and their list: a column of saturated discs is a lot of
    // paint for a list you are reading down, and the hue carries the identity on its own.
    const row=(x,i)=>{ const r=artRole(x);
      return `<a class="listrow amrow r-${r}" href="${svcHref(x)}" data-name="${esc(x)}"`
      + ` target="_blank" rel="noopener" title="Open ${esc(x)} in ${svcName()}">`
      + artFace(x,"lrico mi")
      + `<span class="lrlbl">${esc(x)}</span>`
      + (activeYears(x)?`<em class="lrct amyr">${esc(activeYears(x))}</em>`:"")
      + `<i class="lrcv lrgov">${OPENGO}</i></a>`; };
    return {title:"Key Artists",
      lede:`Everyone the atlas names for ${n.name}, the three or four on the panel first.`,
      // the same control the style panel carries, because this is where the links it
      // governs actually are. Saying "each one opens in Apple Music" in the lede was a
      // fact with no handle on it, and it went stale the moment you changed the service
      top:`<div class="sect sect-listen pagelisten"><div class="secthead">`
        + `<h3 class="secttl">Listen on ${svcPicker("inline")}</h3></div></div>`,
      html:`<div class="listgrp sep amlist">${all.map(row).join("")}</div>`};
  },
  modes:()=>({title:"Collections",
    lede:spellCount(shelved().length)+" moods, places and tasks, each opening the styles that suit it.",
    top:modeFindHtml(),
    // the same share button every collection page ends with, not the bare copy-link
    // that About and How to install carry: this page is something to hand to someone
    html:modeListHtml()+pageShareBtn("modes","Collections","Share the collections")}),
  picks:()=>picksPage("pete"),
  [ROOTS_HASH]:()=>({title:"Roots",
    lede:"Styles with nothing before them here. Everything else in the atlas descends from these.",
    html:styleRows(firstLevel(),x=>x.year<1950?x.disp:x.year)}),
  crate:()=>({title:"Your Crate",
    lede:"Kept on this device and nowhere else. Save a style with the bookmark beside its name.",
    html:cratePageHtml()}),
  top:()=>({title:"Most Influential",
    lede:"The styles that led to the most, counted by what came directly out of them.",
    top:topSortHtml(),
    html:topListHtml()+pageShareBtn("top","Most Influential","Share this list")}),
  about:()=>{ const np=playable().length,
      withSrc=DATA.filter(r=>Array.isArray(r[7])&&r[7].length).length;
    return {title:"About Music Atlas", html:`
    <div class="about"><div class="abouthd"><img class="appicon" alt="" src="${ICONSRC()}"><p class="stats">${$("stats").textContent} · ${np} with a playlist</p></div>
    <h4 class="subh">What It Is</h4>
    <p>Every style sits at the year it became a named, recorded scene, joined to the styles it grew out of. Time runs left to right; follow a line backwards and you get the ingredients of a sound. It is here to make the inheritance visible, not to settle arguments.</p>
    <h4 class="subh">Reading It</h4>
    <p>The bigger the name, the more styles grew out of it. A play triangle means the style has a playlist. Everything before 1950 sits left of the divider, in italic, on its own compressed scale.</p>
    <h4 class="subh">Where It Comes From</h4>
    <p>Compiled by hand from the music-historical record: scene histories, discographies, reference works and criticism, cross-checked where accounts disagree. ${withSrc} entries list the sources they were checked against.</p>
    <h4 class="subh">What a Link Claims</h4>
    <p>That one style is a direct stylistic parent of another, not merely an influence or a neighbour in time. A year marks when a scene cohered, not its earliest precursor. Lineage is contested; take each link as the consensus reading and the atlas as an argument you are free to disagree with.</p>
    <h4 class="subh">The Playlists</h4>
    <p>Each runs in chronological order and opens just outside its own style, on the records that pushed it into being, before arriving at it. If the first tracks sound like something else, that is what it grew out of.</p>
    <h4 class="subh">Go Deeper</h4>
    <p>The class catalog, how the playlists and covers are made, and the atlas as data for a language model live in the wiki. <a class="wikilink" href="${esc(new URL("wiki/",SITE).href)}" target="_blank" rel="noopener">Open the wiki ↗</a></p>
    <p class="note">Icons by <b>Phosphor</b>, MIT licence.</p>
    <button type="button" class="aboutcopy" data-aboutcopy="about"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.4 11.6a3.2 3.2 0 0 0 4.6 0l2.6-2.6a3.2 3.2 0 0 0-4.6-4.6l-1 1"/><path d="M11.6 8.4a3.2 3.2 0 0 0-4.6 0L4.4 11a3.2 3.2 0 0 0 4.6 4.6l1-1"/></svg><span class="lbl">Copy a link to this</span></button></div>`}; },
  install:()=>({title:"How to Install It", html:`<div class="about">${openInRow()}<p>Music Atlas is a web page, so there is nothing to download and no app store. Every platform below can pin it to a home screen or dock, where it opens full screen with no browser chrome around it.</p><h4 class="subh">iPhone and iPad</h4><ol class="steps"><li>Open this page in <b>Safari</b>. Chrome and Firefox on iOS cannot do this.</li><li>Tap the <b>Share</b> button, the square with an arrow coming out of it: ${SHAREGLYPH}${shareStep()}</li><li>Scroll down the list and tap <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol><h4 class="subh">Android</h4><ol class="steps"><li>Open this page in <b>Chrome</b>.</li><li>Tap the <b>three dots</b> at the top right.</li><li>Tap <b>Add to Home screen</b>, then <b>Install</b> or <b>Add</b>. Samsung Internet and Firefox have the same item in their own menus.</li></ol><h4 class="subh">Mac</h4><ol class="steps"><li>In <b>Safari</b>, choose <b>File &rsaquo; Add to Dock</b>, then <b>Add</b>. It lands in the Dock and opens in its own window.</li><li>In <b>Chrome</b>, the same thing is under the three dots at <b>Cast, Save and Share &rsaquo; Install page as app</b>.</li></ol><h4 class="subh">Windows</h4><ol class="steps"><li>In <b>Edge</b> or <b>Chrome</b>, look for the <b>install icon</b> at the right-hand end of the address bar, a monitor with an arrow in it, and click it.</li><li>No icon there? Open the <b>three dots</b> menu and choose <b>Apps &rsaquo; Install this site as an app</b> in Edge, or <b>Cast, Save and Share &rsaquo; Install page as app</b> in Chrome.</li><li>Tick <b>Pin to taskbar</b> when it offers, and it behaves like any other app.</li></ol><details class="xfold"><summary class="subh"><span>Linux: Ubuntu and Linux Mint</span>${FOLDTRI}</summary><div class="xfoldb"><p class="note">Both ship <b>Firefox</b> as the default browser, and Firefox on the desktop cannot do this at all: it dropped the feature years ago and has no Install or Add to Home Screen item in any menu. You need a Chromium-based browser for this part. On Ubuntu, <code>sudo snap install chromium</code>; on Mint, <code>sudo apt install chromium</code>. Google Chrome and Edge work the same way.</p><ol class="steps"><li>Open this page in <b>Chromium</b>, <b>Chrome</b> or <b>Edge</b>.</li><li>Look for the <b>install icon</b> at the right-hand end of the address bar, a monitor with an arrow in it, and click it. Otherwise open the <b>three dots</b> menu and choose <b>Cast, Save and Share &rsaquo; Install page as app</b>.</li><li>Click <b>Install</b>. It is added to your applications menu like anything installed from a package.</li><li>To keep it to hand: on <b>Ubuntu</b>, open <b>Show Applications</b>, right-click it and choose <b>Pin to Dash</b>. On <b>Mint</b>, find it in the menu, right-click and choose <b>Add to panel</b> or <b>Add to desktop</b>.</li></ol><p class="note">Ubuntu's Chromium is a snap, which is confined and keeps its own storage. That changes nothing here, but it does mean the installed copy is sandboxed separately from Firefox and will not see anything saved in it.</p></div></details><h4 class="subh">What You Get</h4><p>Music Atlas is a single file, so once it has loaded it keeps working without a connection. The playlist links still need one, since those open Apple Music or Spotify.</p><button type="button" class="aboutcopy" data-aboutcopy="install"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.4 11.6a3.2 3.2 0 0 0 4.6 0l2.6-2.6a3.2 3.2 0 0 0-4.6-4.6l-1 1"/><path d="M11.6 8.4a3.2 3.2 0 0 0-4.6 0L4.4 11a3.2 3.2 0 0 0 4.6 4.6l1-1"/></svg><span class="lbl">Copy a link to this</span></button></div>`})
};
// the link that puts a page's own URL on the clipboard, which About and How to install
// already ended with. Any page in FOLDS can be opened straight from that link.
function copyRow(hash){
  return `<button type="button" class="aboutcopy pagecopy" data-aboutcopy="${esc(hash)}">`
    + `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.4 11.6a3.2 3.2 0 0 0 4.6 0l2.6-2.6a3.2 3.2 0 0 0-4.6-4.6l-1 1"/><path d="M11.6 8.4a3.2 3.2 0 0 0-4.6 0L4.4 11a3.2 3.2 0 0 0 4.6 4.6l1-1"/></svg>`
    + `<span class="lbl">Copy a link to this</span></button>`;
}

// ---------- guest picks ----------
// A section that belongs to a person instead of to a style. Everything in it is an
// ordinary Go deeper row living on whatever styles it belongs to; PICKED only says whose
// it is. So this page is a view over the existing data rather than a second copy of it,
// and a pick cannot drift out of sync with the row it is.
const PICKER_GLYPH="<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M230.92,212c-15.23-26.33-38.7-45.21-66.09-54.16a72,72,0,1,0-73.66,0C63.78,166.78,40.31,185.66,25.08,212a8,8,0,1,0,13.85,8c18.84-32.56,52.14-52,89.07-52s70.23,19.44,89.07,52a8,8,0,1,0,13.85-8ZM72,96a56,56,0,1,1,56,56A56.06,56.06,0,0,1,72,96Z\"/></svg>";
function pickEntry(url){ return (typeof PICKED!=="undefined" && PICKED[url]) || null; }
function pickerOf(url){ const e=pickEntry(url); return e ? (Array.isArray(e)?e[0]:e) : ""; }
function pickNote(url){ const e=pickEntry(url); return (Array.isArray(e) && e[1]) || ""; }
function pickers(){ return (typeof PICKERS!=="undefined" && PICKERS) || {}; }
// every picked source, once, with the styles it sits on. A work picked for seven styles
// is one pick that names seven places, not seven picks.
function pickList(who){
  const seen=new Map();
  for(const [sid,rows] of Object.entries((typeof READ!=="undefined"&&READ)||{})){
    for(const r of rows){
      if(pickerOf(r[0])!==who) continue;
      if(!seen.has(r[0])) seen.set(r[0],{row:r,styles:[]});
      if(byId[sid]) seen.get(r[0]).styles.push(sid);
    }
  }
  return [...seen.values()];
}
function pickCount(who){ return pickList(who).length; }
// the placeholder. There is no photograph yet, so the mark is drawn rather than loaded,
// and the day there is one only PICKERS[].avatar changes.
function pickerAvatar(p,size){
  const cls="pava"+(size?" "+size:"");
  return p.avatar
    ? `<span class="${cls}" style="background-image:url(${esc(p.avatar)})"></span>`
    : `<span class="${cls} pavanone">${PICKER_GLYPH}</span>`;
}
function picksPage(who){
  const p=pickers()[who]; if(!p) return null;
  const items=pickList(who);
  if(!items.length) return null;
  // the pick's own note where it has one, so the book is described as a book here and as
  // a chapter of itself over on the style
  const html=items.map(x=>sourceItem(x,pickNote(x.row[0]))).join("");
  return {title:p.name+"\u2019s Picks",
    lede:p.blurb,
    top:`<div class="pickhead">${pickerAvatar(p,"big")}`
      + `<div class="pickwho2"><b>${esc(p.name)}</b><em>${esc(p.role)}</em></div></div>`,
    html:`<div class="picklist">${html}</div>`+copyRow(PICKS_HASH)};
}

// ---------- everything to read, watch and hear, by medium ----------
// The same view trick as the picks page: these pages hold no sources of their own, they
// only gather the Go deeper rows that already live on the styles. A source on four
// styles is one entry here that names four places.
//
// Podcasts and audio are one row and not two. The data knows a source is something you
// listen to; it does not know whether that is a podcast episode or an archive recording,
// and splitting them on a guess would put things in the wrong half.
const MEDIA=[
  ["read","Articles","Reporting, reviews, obituaries and longform"],
  ["book","Books","Histories, memoirs, oral histories and 33 1/3s"],
  ["listen","Audio","Podcasts, interviews and recordings"],
  ["watch","Videos","Documentaries, explainers and demonstrations"],
  ["look","Pictures","Photo essays and scene reports"],
  ["site","Websites","Labels, archives and sites to browse"]
];
const MEDPAGEICON={
  read:"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M88,112a8,8,0,0,1,8-8h80a8,8,0,0,1,0,16H96A8,8,0,0,1,88,112Zm8,40h80a8,8,0,0,0,0-16H96a8,8,0,0,0,0,16ZM232,64V184a24,24,0,0,1-24,24H32A24,24,0,0,1,8,184.11V88a8,8,0,0,1,16,0v96a8,8,0,0,0,16,0V64A16,16,0,0,1,56,48H216A16,16,0,0,1,232,64Zm-16,0H56V184a23.84,23.84,0,0,1-1.37,8H208a8,8,0,0,0,8-8Z\"/></svg>",
  book:"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M231.65,194.55,198.46,36.75a16,16,0,0,0-19-12.39L132.65,34.42a16.08,16.08,0,0,0-12.3,19l33.19,157.8A16,16,0,0,0,169.16,224a16.25,16.25,0,0,0,3.38-.36l46.81-10.06A16.09,16.09,0,0,0,231.65,194.55ZM136,50.15c0-.06,0-.09,0-.09l46.8-10,3.33,15.87L139.33,66Zm6.62,31.47,46.82-10.05,3.34,15.9L146,97.53Zm6.64,31.57,46.82-10.06,13.3,63.24-46.82,10.06ZM216,197.94l-46.8,10-3.33-15.87L212.67,182,216,197.85C216,197.91,216,197.94,216,197.94ZM104,32H56A16,16,0,0,0,40,48V208a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V48A16,16,0,0,0,104,32ZM56,48h48V64H56Zm0,32h48v96H56Zm48,128H56V192h48v16Z\"/></svg>",
  listen:"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M168,16A72.07,72.07,0,0,0,96,88a73.29,73.29,0,0,0,.63,9.42L27.12,192.22A15.93,15.93,0,0,0,28.71,213L43,227.29a15.93,15.93,0,0,0,20.78,1.59l94.81-69.53A73.29,73.29,0,0,0,168,160a72,72,0,1,0,0-144Zm56,72a55.72,55.72,0,0,1-11.16,33.52L134.49,43.16A56,56,0,0,1,224,88ZM54.32,216,40,201.68,102.14,117A72.37,72.37,0,0,0,139,153.86ZM112,88a55.67,55.67,0,0,1,11.16-33.51l78.34,78.34A56,56,0,0,1,112,88Zm-2.35,58.34a8,8,0,0,1,0,11.31l-8,8a8,8,0,1,1-11.31-11.31l8-8A8,8,0,0,1,109.67,146.33Z\"/></svg>",
  watch:"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M216,104H102.09L210,75.51a8,8,0,0,0,5.68-9.84l-8.16-30a15.93,15.93,0,0,0-19.42-11.13L35.81,64.74a15.75,15.75,0,0,0-9.7,7.4,15.51,15.51,0,0,0-1.55,12L32,111.56c0,.14,0,.29,0,.44v88a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V112A8,8,0,0,0,216,104ZM192.16,40l6,22.07-22.62,6L147.42,51.83Zm-66.69,17.6,28.12,16.24-36.94,9.75L88.53,67.37Zm-79.4,44.62-6-22.08,26.5-7L94.69,89.4ZM208,200H48V120H208v80Z\"/></svg>",
  look:"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M208,32H80A16,16,0,0,0,64,48V64H48A16,16,0,0,0,32,80V208a16,16,0,0,0,16,16H176a16,16,0,0,0,16-16V192h16a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32ZM80,48H208v69.38l-16.7-16.7a16,16,0,0,0-22.62,0L93.37,176H80Zm96,160H48V80H64v96a16,16,0,0,0,16,16h96Zm32-32H116l64-64,28,28v36Zm-88-64A24,24,0,1,0,96,88,24,24,0,0,0,120,112Zm0-32a8,8,0,1,1-8,8A8,8,0,0,1,120,80Z\"/></svg>",
  site:"<svg viewBox=\"0 0 256 256\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm88,104a87.62,87.62,0,0,1-6.4,32.94l-44.7-27.49a15.92,15.92,0,0,0-6.24-2.23l-22.82-3.08a16.11,16.11,0,0,0-16,7.86h-8.72l-3.8-7.86a15.91,15.91,0,0,0-11-8.67l-8-1.73L96.14,104h16.71a16.06,16.06,0,0,0,7.73-2l12.25-6.76a16.62,16.62,0,0,0,3-2.14l26.91-24.34A15.93,15.93,0,0,0,166,49.1l-.36-.65A88.11,88.11,0,0,1,216,128ZM143.31,41.34,152,56.9,125.09,81.24,112.85,88H96.14a16,16,0,0,0-13.88,8l-8.73,15.23L63.38,84.19,74.32,58.32a87.87,87.87,0,0,1,69-17ZM40,128a87.53,87.53,0,0,1,8.54-37.8l11.34,30.27a16,16,0,0,0,11.62,10l21.43,4.61L96.74,143a16.09,16.09,0,0,0,14.4,9h1.48l-7.23,16.23a16,16,0,0,0,2.86,17.37l.14.14L128,205.94l-1.94,10A88.11,88.11,0,0,1,40,128Zm102.58,86.78,1.13-5.81a16.09,16.09,0,0,0-4-13.9,1.85,1.85,0,0,1-.14-.14L120,174.74,133.7,144l22.82,3.08,45.72,28.12A88.18,88.18,0,0,1,142.58,214.78Z\"/></svg>"
};
// unique by URL, with the styles each one sits on, sorted by title so a long list can be
// scanned. The same shape pickList returns, so one renderer draws both.
function sourceList(pred){
  const seen=new Map();
  for(const [sid,rows] of Object.entries((typeof READ!=="undefined"&&READ)||{})){
    for(const r of rows){
      if(!pred(r)) continue;
      if(!seen.has(r[0])) seen.set(r[0],{row:r,styles:[]});
      if(byId[sid]) seen.get(r[0]).styles.push(sid);
    }
  }
  const key=x=>x.row[1].replace(/^(the|a|an)\s+/i,"").toLowerCase();
  return [...seen.values()].sort((a,b)=>key(a)<key(b)?-1:key(a)>key(b)?1:0);
}
function medCount(t){ return sourceList(r=>r[7]===t).length; }
// one entry: the row as it appears on a style, and where it appears
function sourceItem({row,styles},note){
  const r = note ? row.slice(0,6).concat([note],row.slice(7)) : row;
  const where=styles.map(id=>`<button type="button" class="pickwho" data-go="${esc(id)}">`
    + `<i class="dot" style="background:${FAM[byId[id].fam].c}"></i>`
    + `<span>${esc(byId[id].name)}</span></button>`).join("");
  return `<div class="pickit">${readRow(r)}`
    + (where?`<div class="pickon"><span class="pickonl">On</span>${where}</div>`:"")
    + `</div>`;
}
function mediaPage(t){
  const m=MEDIA.find(x=>x[0]===t); if(!m) return null;
  const items=sourceList(r=>r[7]===t);
  if(!items.length) return null;
  return {title:m[1], lede:m[2]+". "+items.length+" of them, across the whole atlas.",
    html:`<div class="picklist">${items.map(x=>sourceItem(x)).join("")}</div>`};
}
// the section under the browse list: a person's shelf first, then the whole library by
// medium. Separate from Explore above it, which is about styles rather than sources.
function deeperSect(){
  // Pete's Picks sits in the grid with the mediums rather than in a card above them. It
  // was its own group on the grounds that a person's shelf is not a medium, which is true
  // and cost a whole card to say: one row, full width, over a tidy grid of five. Six fills
  // three rows of two exactly. The counts came off these: five numbers stacked down the
  // edge of a panel read as a scoreboard, and the number only matters once you are inside
  // the thing counting. Each page still says how many it holds.
  const pete=pickCount("pete")
    ? pageRow("picks","Pete\u2019s Picks",null,"Pete\u2019s Picks: sources chosen by a guest")
    : "";
  const med=MEDIA.map(([t,label,blurb])=>medCount(t)
      ? pageRow("med:"+t,label,null,label+": "+blurb)
      : "").join("");
  return sect("deeper","Go Deeper",
    `<div class="listgrp two medgrp">${pete}${med}</div>`,
    "", "", "Stories and context behind the music.");
}
function pageRow(key,label,count,title){
  return `<button type="button" class="listrow" data-page="${key}"${title?` title="${esc(title)}" aria-label="${esc(title)}"`:""}>`
    + rowIcon(key)
    + `<span class="lrlbl">${esc(label)}</span>${count!=null?`<em class="lrct">${count}</em>`:""}${GOCHEV}</button>`;
}
// What the map is, folded shut under its own title, the way a style's description sits
// under its name. It was a row at the foot of the panel before, which is the last place
// anyone looks for the thing that explains the first screen they saw. Short on purpose:
// the full page is one tap further on, and holds the method and sources. The data link,
// the colophon and the rest of the working detail moved to the wiki.
// It was a fold directly under the title, which put the one paragraph explaining the
// whole thing in the one place nobody opens, and spent the top of the panel on a closed
// row. It is an ordinary section now, in the body with the others, open: a short
// paragraph is cheaper to read than a disclosure triangle is to decide about.
// This section answers two questions and should be the size of two questions: what am I
// looking at, and where did this come from. It briefly held the whole methodology
// paragraph as the row's own label, eleven lines of prose on a phone, which is the
// answer and not the question. The page behind it is already organised under exactly
// those two headings, so the row points at them and the page does the explaining.
function aboutMapSect(){
  return sect("about","About Music Atlas",
    `<div class="listgrp abmore">`
    + goRow("about","What this is and where it\u2019s from",
        "Compiled by hand. What it is, how to read it, and its sources.",
        null,` data-page="about"`,
        "About Music Atlas: what it is for, where it comes from, and what a link claims")
    + `</div>`);
}
// The two settings that belong to the whole app rather than to any style: where playlists
// open, and how to keep the map to hand. Compact and at the foot, because you set the
// service once and install once.
function ovFooter(){
  return `<div class="sect sect-appset nohead"><div class="secbody">`
    + `<div class="svcline"><span class="svclbl">Music service</span>${svcPicker("inline")}</div>`
    + `<button type="button" class="instlink" data-page="install"`
    + ` aria-label="How to install Music Atlas">Install Music Atlas${GOCHEV}</button>`
    + `</div></div>`;
}
function emptyPanel(){
  setTint("");
  syncBack();                      // so the map pill is in its home state from the first paint
  setExpandLabel("", "What grew out of what", "Explore");
  setPbar("Music Atlas", FAMS.length+" families · "+nodes.length+" styles");
  syncPull();
  const top=[...nodes].sort((a,b)=>b.children.length-a.children.length||a.year-b.year).slice(0,12);
  const np=playable().length;
  const withSrc=DATA.filter(r=>Array.isArray(r[7])&&r[7].length).length;
  resetPages();
  $("panelBody").innerHTML=`<div class="pcard ovcard"><div class="navrow"><div class="navleft">${HOMEBTN}<button id="panelBack" class="navback" type="button" hidden aria-label="Back" title="Back"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 10H4.6"/><path d="M9.4 4.6L4 10l5.4 5.4"/></svg><span class="bklbl"></span><svg class="bkmap" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.8 5.4L7.4 3.4v11.2L2.8 16.6z"/><path d="M7.4 3.4l5.2 2v11.2l-5.2-2z"/><path d="M12.6 5.4l4.6-2v11.2l-4.6 2z"/></svg></button></div><div class="navttl navgap ovttl"><span class="mn">Music Atlas</span></div>${CLOSEBTN}</div><h1 class="bigttl"><span class="mn">Music Atlas</span></h1><div class="more">
    ${modeSect()}
    ${crateSect()}
    ${onMapSect()}
    ${deeperSect()}
    ${aboutMapSect()}
    ${ovFooter()}
    ${appShareBtn()}</div></div>`;
  wrapStack(panelCard());
}



// ---------- floating Wikipedia reader ----------
const wrap=$("wikiwrap"), wframe=$("wikiframe"), wfail=$("wikifail");
let wtimer=0;
function mobileWiki(u){ return u.replace("://en.wikipedia.org","://en.m.wikipedia.org"); }
function openWiki(url,title){
  $("wikittl").textContent=title; $("wikiout").href=url; wfail.querySelector(".go").href=url; $("wikihintlink").href=url;
  wfail.hidden=true; wframe.hidden=false; wframe.src=mobileWiki(url);
  wrap.hidden=false; document.body.style.overflow="hidden";
  clearTimeout(wtimer); wtimer=setTimeout(()=>{ if(!wframe.dataset.ok) wikiFail(); },3500);
}
function wikiBlocked(){ // a refused frame sits on about:blank (readable); a real article is cross-origin and throws
  try{ const h=wframe.contentWindow && wframe.contentWindow.location.href; return !h || h==="about:blank"; }catch(e){ return false; }
}
function wikiFail(){ clearTimeout(wtimer); wfail.hidden=false; wframe.hidden=true; }
wframe.addEventListener("load",()=>{ if(wikiBlocked()){ wikiFail(); return; } wframe.dataset.ok="1"; clearTimeout(wtimer); wfail.hidden=true; });
wframe.addEventListener("error",wikiFail);
function closeWiki(){ wrap.hidden=true; wframe.removeAttribute("src"); delete wframe.dataset.ok; clearTimeout(wtimer); document.body.style.overflow=""; }
wrap.addEventListener("click",e=>{ if(e.target.closest("[data-wclose]")) closeWiki(); });
document.addEventListener("click",e=>{ const a=e.target.closest("a.wk:not(.pl):not(.sp)"); if(!a) return; e.preventDefault(); openWiki(a.href, a.dataset.name||"Wikipedia"); });

// ---------- search ----------
// Three kinds of thing can come back, because three kinds of thing are worth finding.
// A STYLE is the map's own content and wins on any decent match. A SOURCE is one of the
// Go deeper rows: the map holds several hundred books, articles and films, and until now
// the only way to a named one was to already know which style it sat on. A PAGE is a
// place rather than a thing, so that typing "Pete" or "podcasts" goes where you meant.
//
// Scores are a single ladder rather than a bucket per kind, so a precise title can beat
// a loose style match while a style name still beats everything.
const q=$("q"), res=$("res"); let hits=[], act=0;
// built once: a flat list of every source with the styles it sits on, and one blob of
// lowercase text to match against, so typing is a scan over an array rather than a walk
// of READ on every keystroke.
let SRC=null;
function srcIndex(){
  if(SRC) return SRC;
  SRC=sourceList(()=>true).map(x=>{
    const r=x.row;
    return {row:r, styles:x.styles, url:r[0],
      title:(r[1]||"").toLowerCase(), by:(r[2]||"").toLowerCase(),
      kind:(r[4]||"").toLowerCase(), note:(r[6]||"").toLowerCase(),
      subj:(r[8]||"").toLowerCase(), who:pickerOf(r[0])};
  });
  return SRC;
}
// Every crossing, with its tracklist flattened into one blob to match against. The acts
// on these are not in ROSTER and the titles are not in SONGS, because they belong to no
// single style: without this index a crossing is invisible to a search for the one act
// that made you want it.
let XIDX=null;
function xIndex(){
  if(XIDX) return XIDX;
  const X=(typeof XPLAY!=="undefined")?XPLAY:[];
  XIDX=X.map(x=>{
    const tr=x.tracks||[];
    // a credit naming two acts is two names to type, so it is split rather than kept whole
    const acts=[]; const seen=new Set();
    for(const [a] of tr) for(const one of String(a).split(/,\s*/)){
      const k=one.toLowerCase(); if(!k||seen.has(k)) continue; seen.add(k); acts.push(one); }
    const songs=tr.map(t=>t[1]);
    return {x, acts, songs,
      title:(x.title||"").toLowerCase(), note:(x.note||"").toLowerCase(),
      who:acts.join(" | ").toLowerCase(), what:songs.join(" | ").toLowerCase(),
      exact:new Set(songs.map(s=>fold(String(s).toLowerCase())))};
  });
  return XIDX;
}
// the pages this search can land on, with the words someone would actually type for them
function pageIndex(){
  const out=MEDIA.filter(([t])=>medCount(t)).map(([t,label,blurb])=>({
    key:"med:"+t, label, sub:medCount(t)+" across the atlas",
    terms:(label+" "+blurb).toLowerCase()}));
  for(const [who,p] of Object.entries(pickers())){
    if(!pickCount(who)) continue;
    out.unshift({key:"picks", label:p.name+"\u2019s Picks",
      sub:pickCount(who)+" chosen by a guest",
      terms:(p.name+" picks "+p.role+" "+p.blurb).toLowerCase()});
  }
  // every collection by name, and the two list pages themselves. A collection is found by
  // its name or the line under it ("dinner", "drive"), not by the longer paragraph, which
  // would put half of them under any three letters.
  if(typeof MODES!=="undefined") for(const m of MODES){
    const n=m[4].filter(([id])=>byId[id]).length;
    const w=(typeof MODEWORDS!=="undefined" && MODEWORDS[m[0]])||"";
    out.push({key:"mode:"+m[0], label:m[1], sub:m[2]+" \u00b7 "+n+" styles",
      mode:m[0], lv:m[5]||3, words:w.toLowerCase().split(/\s+/).filter(Boolean),
      terms:(m[1]+" "+m[2]+" "+w+" collection").toLowerCase()});
  }
  out.push({key:"modes", label:"Collections", sub:"Every collection, by mood, place or task",
    terms:"collections moods modes ways in"});
  out.push({key:"top", label:"Most Influential", sub:"The styles that led to the most",
    terms:"most influential influence"});
  return out;
}
// apostrophes drop out on both sides, so "cant" finds Can't Zone In and a phone's curly
// quote finds it as well as a straight one
const unq=v=>v.replace(/['\u2019]/g,"");
// Does the query land at the START of a word in this blob, or inside one?
//
// Everything here is matched with a bare indexOf, which has no idea where words begin, so
// typing "andy" hits Mandy Patinkin, Randy Stonehill, Brandy, Sandy Nelson, Randy Travis
// and Randy Newman. Six accidents scored exactly as high as a real one and filled the
// eight rows, which is how a playlist whose subject is Andy Shauf fell off a search for
// "andy" and only came back at "andy s".
//
// A hit inside a longer word is not nothing, so it still scores; it just ranks under
// every hit that starts a word.
const WORDC=/[a-z0-9]/;
function wordHit(blob,t){
  let i=blob.indexOf(t);
  while(i>=0){ if(i===0 || !WORDC.test(blob[i-1])) return true; i=blob.indexOf(t,i+1); }
  return false;
}
// the same match, ranked by whether it began a word: MID is what a hit inside one costs
const MID=0.9;
const rank=(blob,t,sc)=>wordHit(blob,t) ? sc : sc+MID;
// accents fold away on both sides, so "rai" finds Raï and "alte" finds Alté
const fold=v=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"");
function find(t){
  t=fold(t.trim().toLowerCase()); if(!t) return [];
  const out=[];
  // a title match is worth less than a name, a note or an artist, and is not tried at all
  // on a short query, where a word like "you" would match most of the playlists at once
  const score=n=>{ const nm=fold(n.name.toLowerCase()); if(nm.startsWith(t)) return 0;
    if(nm.includes(t)) return rank(nm,t,1);
    const sr=fold(n.search);
    if(sr.includes(t)) return rank(sr,t,2);
    if(t.length>=4 && n.songsearch.includes(t)) return rank(n.songsearch,t,3); return 9; };
  for(const n of nodes){ const sc=score(n); if(sc<9) out.push({k:"style",sc,n,ord:n.year}); }
  const tu=unq(t);
  for(const p of pageIndex()){
    const lb=unq(p.label.toLowerCase()), tm=unq(p.terms);
    // a keyword typed whole ("sad") is as good as the collection's name: it ranks with
    // the styles' own names, above a style that only has the word in an artist or a note
    const kw=p.words && tu.length>=3 && p.words.some(w=>unq(w)===tu);
    const sc = lb.startsWith(tu) ? 1.2 : kw ? 1.3 : lb.includes(tu) ? rank(lb,tu,2.5)
      : (tu.length>=3 && tm.includes(tu)) ? rank(tm,tu,4.5) : 9;
    if(sc<9) out.push({k:"page",sc,p,ord:0});
  }
  for(const x of xIndex()){
    // same ladder as a style: the name first, then what is in it. A track title needs
    // four letters before it counts, the way a style's songs do, or "you" lands here too.
    // An act on a crossing is the reason to open it, so it is worth about what a style's
    // own artist list is worth, not a rung below everything.
    // a word in its name is a name hit, the way a word in a style's name is: "holly" is
    // the name of A Holly Kind of Christmas, and at 2.2 it came in under five styles that
    // only list a Holly among their artists. Inside a word ("ween") it stays where it was.
    const sc = x.title.startsWith(t) ? 1.1 : x.title.includes(t) ? (wordHit(x.title,t) ? 1.15 : 2.2+MID)
      : x.who.includes(t) ? rank(x.who,t,2.4)
      // a whole title typed is as sure a sign as an act: "river" is a word in a dozen
      // places, but River the song is on one of these, and at 4.2 it fell off the list
      : (t.length>=4 && x.exact.has(t)) ? 2.4
      : (t.length>=4 && x.what.includes(t)) ? rank(x.what,t,4.2)
      : (t.length>=4 && x.note.includes(t)) ? 6.5 : 9;
    if(sc<9) out.push({k:"cross",sc,x,ord:0});
  }
  for(const x of srcIndex()){
    const sc = x.title.startsWith(t) ? 1.5 : x.title.includes(t) ? rank(x.title,t,4)
      : x.by.includes(t) ? rank(x.by,t,5)
      : (t.length>=3 && x.subj.includes(t)) ? rank(x.subj,t,5.5)
      : (t.length>=4 && (x.note.includes(t)||x.kind.includes(t))) ? 6 : 9;
    if(sc<9) out.push({k:"src",sc,x,ord:x.row[3]||9999});
  }
  // Eight rows, unless more than eight things are named for what was typed: "metal" names
  // 26 styles, and cutting that at eight hid most of them behind the first few. Every hit
  // in a name (a style, a collection, a crossing) stays, up to 60; the list scrolls. A weak
  // query like "the" still stops at eight, since nothing it matches is named for it.
  out.sort((a,b)=>a.sc-b.sc||a.ord-b.ord);
  // "named" means a word in the name starts with it: Heavy Metal and Metalcore, not
  // Southern Soul for "the"
  const named=out.filter(x=>x.k==="style"?x.sc<=1 : x.k==="page"?(x.sc<=1.3||x.sc===2.5)
    : x.k==="cross"?x.sc<=2.2 : false).length;
  return out.slice(0,Math.min(60,Math.max(8,named)));
}
function hitLine(n){ const t=q.value.trim().toLowerCase(), has=x=>x.toLowerCase().includes(t);
  // name the artist that matched, whether it is one of the three on the panel or
  // one of the deeper playlist names, so the row says why it is in the list
  const m=n.artists.find(has)||n.roster.find(has);
  if(m && !n.note.toLowerCase().includes(t)) return m+" \u00b7 "+n.note;
  // nothing else matched, so it was a track title: quote it, since a bare title reads as a note
  const sg = t.length>=4 && !n.note.toLowerCase().includes(t) && n.songs.find(has);
  return sg ? "\u201c"+sg+"\u201d \u00b7 "+n.note : n.note; }
// A crossing's second line names the act or the track that matched, the way a style's
// does, then how far the run reaches. Without the first part the row is a playlist name
// with no visible connection to what was typed.
function xLine(xi){
  const t=q.value.trim().toLowerCase(), has=v=>v.toLowerCase().includes(t);
  const bits=[];
  const who=xi.acts.find(has);
  const what=!who && t.length>=4 ? xi.songs.find(has) : "";
  if(who) bits.push(who);
  else if(what) bits.push("\u201c"+what+"\u201d");
  bits.push(xi.x.tracks.length+" tracks across "+xi.x.styles.length+" styles");
  return bits.join(" \u00b7 ");
}
// a source's second line says what it is, who made it, and where on the map it lives, in
// that order: the first two tell you whether you want it and the third tells you where
// tapping it would otherwise have taken you.
function srcLine(x){
  const r=x.row, bits=[];
  bits.push(r[4] ? r[4].charAt(0).toUpperCase()+r[4].slice(1) : r[7]);
  if(r[2]) bits.push(r[2]);
  if(r[3]) bits.push(String(r[3]));
  const on=x.styles.map(id=>byId[id] && byId[id].name).filter(Boolean);
  if(on.length) bits.push(on.length>2 ? on[0]+" and "+(on.length-1)+" more" : on.join(" and "));
  return bits.join(" \u00b7 ");
}
// what a result is, said in a mark rather than in a word. A style wears its family's
// colour, which is the map's own language for "this is a style". A page and a source
// wear the glyph their own rows already wear elsewhere, so a thing found by search looks
// like the same thing when you get there.
function hitMark(h){
  // a style wears its title-free art in a circle, the way the Connections rows show it;
  // a style with no art falls back to its family-colour tile
  if(h.k==="style") return `<i class="rico sart">${cover(h.n.id,h.n,true,true)}</i>`;
  // a crossing wears the playlist glyph the listen rows already wear
  if(h.k==="cross") return `<i class="rico rm-listen">${ROWICON.pl||""}</i>`;
  // a collection wears its own glyph, in the colour of how loud it is
  if(h.k==="page" && h.p.mode) return `<i class="rico rm-mode lv${h.p.lv}">${MODEICON[h.p.mode]||""}</i>`;
  if(h.k==="page" && (h.p.key==="modes"||h.p.key==="top"))
    return `<i class="rico rm-mode lv3">${ROWICON[h.p.key]||ROWICON.pl||""}</i>`;
  if(h.k==="page"){ const med=h.p.key.indexOf("med:")===0 ? h.p.key.slice(4) : "";
    return `<i class="rico ${med?"rm-"+med:"rm-picks"}">`
      + (med ? (MEDPAGEICON[med]||"") : (ROWICON.picks||"")) + `</i>`; }
  const t=h.x.row[7];
  return `<i class="rico rm-${esc(t)}">${MEDICON[t]||MEDICON.read}</i>`;
}
const hostOf = u => { try{ return new URL(u).hostname.replace(/^www\./,""); }catch(e){ return ""; } };
function renderHits(){
  if(!hits.length){ res.hidden=true; return; }
  res.innerHTML = hits.map((h,i)=>{
    const on=i===act?" act":"";
    const wrap=(cls,attr,name,line,tail,lbl)=>`<li><button class="${cls}${on}" ${attr} role="option"`
      + (lbl?` title="${esc(lbl)}" aria-label="${esc(lbl)}"`:"") + `>`
      + hitMark(h)
      + `<span class="rtx"><span class="rnm">${esc(name)}</span><small>${esc(line)}</small></span>`
      + (tail||"") + `</button></li>`;
    if(h.k==="style") return wrap("res-style",`data-go="${esc(h.n.id)}"`,
      h.n.name, (h.n.year<1950?h.n.disp:String(h.n.year))+" \u00b7 "+hitLine(h.n), "", "");
    if(h.k==="page") return wrap("res-page",`data-page-go="${esc(h.p.key)}"`,
      h.p.label, h.p.sub, "", "");
    if(h.k==="cross") return wrap("res-src rs-listen",`data-cross="${esc(h.x.x.id)}"`,
      h.x.x.title, xLine(h.x), `<i class="rext">${OPENGO}</i>`,
      h.x.x.title+", opens in "+svcName());
    // a source is somebody else's page and opens in a new tab. An arrow is the one mark
    // people already read as "this leaves", and the label names the host, because an
    // arrow alone does not say where it is about to send you.
    const host=hostOf(h.x.url);
    return wrap("res-src rs-"+esc(h.x.row[7]),`data-src="${esc(h.x.url)}"`,
      h.x.row[1], srcLine(h.x), `<i class="rext">${OPENGO}</i>`,
      h.x.row[1]+(host?", opens "+host:"")+" in a new tab");
  }).join("");
  res.hidden=false;
}
(function(){ const f=q.closest("form"); if(f) f.addEventListener("submit",e=>e.preventDefault()); })();
q.addEventListener("input",()=>{ hits=find(q.value); act=0; renderHits(); qsync(); });
q.addEventListener("keydown",e=>{
  if(e.key==="ArrowDown"){ act=Math.min(act+1,hits.length-1); renderHits(); e.preventDefault(); }
  else if(e.key==="ArrowUp"){ act=Math.max(act-1,0); renderHits(); e.preventDefault(); }
  else if(e.key==="Enter"&&hits[act]){ open_(hits[act]); q.blur(); }
  else if(e.key==="Escape"){ res.hidden=true; }
});
res.addEventListener("click",e=>{
  const b=e.target.closest("button"); if(!b) return;
  const h=hits[[...res.querySelectorAll("button")].indexOf(b)];
  if(h){ open_(h); q.blur(); }
});
document.addEventListener("click",e=>{ if(!e.target.closest(".search")) res.hidden=true; });
// one exit for all three kinds, so the keyboard and the mouse cannot drift apart
function open_(h){
  if(h.k==="style") return go(h.n.id);
  clearQ();
  if(h.k==="page"){ setOpen(true); setTimeout(()=>pushPage(h.p.key),120); return; }
  // a crossing opens on the chosen service, like the row it came from
  if(h.k==="cross"){ const x=h.x.x;
    const url = SVC==="spotify" ? (x.sp?"https://open.spotify.com/playlist/"+x.sp:"")
      : SVC==="qobuz" ? qbPlay(x.qb||"") : SVC==="youtube" ? ytPlay(x.yt||"")
      : SVC==="apple" ? (x.ap?"https://music.apple.com"+x.ap:"") : "";
    if(url) window.open(url,"_blank","noopener,noreferrer");
    return; }
  // a source is somebody else's page: new tab, and the map stays where it was
  window.open(h.x.url,"_blank","noopener,noreferrer");
}
function clearQ(){ res.hidden=true; q.value=""; qsync(); document.body.classList.remove("searching"); }
function go(id){ clearQ(); select(id);
  panelTop(); }
// a cover that isn't there just disappears; error doesn't bubble, so listen on the capture phase
// a cover that fails once is usually a hiccup; only a second failure means there is no file,
// and then a tile keeps the row the same shape instead of collapsing it
// on the document, so art in search results and the arrow-key menu, which live outside
// the panel, falls back the same way
document.addEventListener("error",e=>{
  const t=e.target; if(!t||t.tagName!=="IMG"||!t.classList.contains("pcov")) return;
  // a cover the image CDN would not serve: ask for the file itself before giving up
  if(t.dataset.raw){ const raw=t.dataset.raw; delete t.dataset.raw; t.src=raw; return; }
  if(!t.dataset.retried){
    t.dataset.retried="1";
    const src=(t.getAttribute("src")||"").split("?")[0];
    // A failed lazy image may be below the fold. Its retry must load there too,
    // otherwise it stays broken until scrolled into view and never reaches the tile.
    setTimeout(()=>{ if(t.isConnected){ t.loading="eager"; t.src=src+"?r=1"; } },500);
    return;
  }
  const ph=document.createElement("span");
  ph.className="pcov pcovph"; ph.setAttribute("aria-hidden","true");
  if(t.dataset.c) ph.style.setProperty("--c",t.dataset.c);
  ph.innerHTML="<b></b>"; ph.firstChild.textContent=t.dataset.ini||"";
  t.replaceWith(ph);
},true);

// ---------- a swipe that carries ----------
// A trackpad flings a scroller on its own and a touch screen has native momentum. A mouse
// has neither: press and drag moves the row exactly as far as the hand did and stops dead
// the moment you let go, which makes a row of circles a lot of small drags. So the row
// remembers how fast it was moving over the last few frames and keeps going on release,
// decaying the way a scroller does, until it is slower than a pixel a frame.
(function(){
  const body=$("panelBody"); if(!body) return;
  const SLOP=4, FRICTION=0.94, STOP=0.25, SAMPLE=90;
  let drag=null, glide=0;
  const stopGlide=()=>{ if(glide) cancelAnimationFrame(glide); glide=0; };
  body.addEventListener("pointerdown",e=>{
    if(e.pointerType!=="mouse"||e.button!==0) return;
    const row=e.target.closest&&e.target.closest(".mrow,.whorow"); if(!row) return;
    stopGlide();
    drag={row,id:e.pointerId,x:e.clientX,from:row.scrollLeft,on:false,
          marks:[[performance.now(),e.clientX]]};
  });
  body.addEventListener("pointermove",e=>{
    if(!drag||e.pointerId!==drag.id) return;
    const dx=e.clientX-drag.x;
    if(!drag.on){ if(Math.abs(dx)<SLOP) return;
      drag.on=true; drag.row.classList.add("dragging");
      try{ drag.row.setPointerCapture(drag.id); }catch(_){} }
    drag.row.scrollLeft=drag.from-dx;
    const now=performance.now();
    drag.marks.push([now,e.clientX]);
    while(drag.marks.length>2 && now-drag.marks[0][0]>SAMPLE) drag.marks.shift();
    e.preventDefault();
  });
  const release=e=>{
    if(!drag||(e&&e.pointerId!==drag.id)) return;
    const d=drag; drag=null;
    if(!d.on) return;
    try{ d.row.releasePointerCapture(d.id); }catch(_){}
    // a click fires on the circle the drag ended over, so swallow that one
    const eat=ev=>{ ev.stopPropagation(); ev.preventDefault(); };
    d.row.addEventListener("click",eat,{capture:true,once:true});
    setTimeout(()=>d.row.removeEventListener("click",eat,true),0);
    d.row.classList.remove("dragging");
    const a=d.marks[0], b=d.marks[d.marks.length-1];
    const dt=b[0]-a[0];
    let v = dt>0 ? -(b[1]-a[1])/dt*16 : 0;          // pixels per frame, the way it moved
    if(reduce||Math.abs(v)<STOP) return;
    const row=d.row;
    const step=()=>{
      row.scrollLeft+=v; v*=FRICTION;
      const end = row.scrollLeft<=0 || row.scrollLeft>=row.scrollWidth-row.clientWidth-0.5;
      glide = (Math.abs(v)>STOP && !end) ? requestAnimationFrame(step) : 0;
    };
    glide=requestAnimationFrame(step);
  };
  body.addEventListener("pointerup",release);
  body.addEventListener("pointercancel",release);
  // a new scroll of the panel, or a tap anywhere, should not fight a glide still running
  body.addEventListener("pointerdown",e=>{ if(!e.target.closest||!e.target.closest(".mrow,.whorow")) stopGlide(); });
})();

function panelTop(){ const pb=$("panelBody"); if(!pb) return; const cls=$("panel").classList;
  pb.scrollTop=0; cls.remove("pscrolled"); cls.remove("barttl");
  setTimeout(()=>{ pb.scrollTop=0; cls.remove("pscrolled"); cls.remove("barttl"); },60); }
function qsync(){ const b=$("qclear"); if(b) b.hidden = !q.value; }
function openSearch(){
  // iOS only raises the keyboard if focus happens inside the tap itself, so do it first and synchronously
  document.body.classList.add("searching");
  q.focus({preventScroll:true});
  // Make room for the field rather than lay it over the year axis: the map slides down by
  // the band the field sits in, measured now because the field's height and the safe
  // area differ by device.
  const sb=$("bottomSearch"), mb=document.querySelector(".mapbox"), fi=sb&&sb.querySelector("input");
  if(sb&&mb&&fi){ const band=Math.round(fi.getBoundingClientRect().bottom + 10 - mb.getBoundingClientRect().top);
    document.documentElement.style.setProperty("--sband",Math.max(0,band)+"px"); }

  qsync();
}
function closeSearch(){
  document.body.classList.remove("searching");
  q.value=""; hits=[]; act=0; res.hidden=true; qsync();
}
q.addEventListener("blur",()=>setTimeout(()=>{ if(!q.value && !res.matches(":hover")) closeSearch(); },180));
q.addEventListener("keydown",e=>{ if(e.key==="Escape"){ e.stopPropagation(); closeSearch(); } });
(function(){
  const b=$("qclear"); if(!b) return;
  b.addEventListener("click",()=>{ q.value=""; hits=[]; act=0; res.hidden=true; qsync(); q.focus(); });
})();

// ---------- zoom ----------
function updZoom(){ const pct=Math.round(Z*100)+"%"; $("zreset").textContent=pct; $("zin").disabled=Z>=ZMAX; $("zout").disabled=Z<=ZMIN; $("zreset2").hidden = Math.abs(Z-1)<.001; $("zpct").textContent=pct; }
function setZoom(z){
  z=Math.min(ZMAX,Math.max(ZMIN,Math.round(z*10)/10)); if(z===Z) return;
  const fx=(scroller.scrollLeft+scroller.clientWidth/2)/W, fy=(scroller.scrollTop+scroller.clientHeight/2)/(H+AXH+BAR());
  Z=z; render(); if(state.sel) select(state.sel,{scroll:false,repaint:false});
  scroller.scrollLeft=fx*W-scroller.clientWidth/2; scroller.scrollTop=fy*(H+AXH+BAR())-scroller.clientHeight/2;
  updZoom();
}
$("zin").onclick=()=>setZoom(Z+.1);
$("zout").onclick=()=>setZoom(Z-.1);
$("zreset").onclick=()=>setZoom(1);
$("zreset2").onclick=()=>setZoom(1);
scroller.addEventListener("keydown",e=>{ if(e.key==="+"||e.key==="="){setZoom(Z+.1);e.preventDefault();} else if(e.key==="-"){setZoom(Z-.1);e.preventDefault();} else if(e.key==="0"){setZoom(1);e.preventDefault();} });
scroller.addEventListener("wheel",e=>{ if(e.ctrlKey){ e.preventDefault(); setZoom(Z+(e.deltaY<0?.1:-.1)); } },{passive:false});
// pinch-to-zoom (touch): scale about the midpoint, snapping to 5% steps
let pinch=null;
const dist=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
// Drag the map with a mouse. A trackpad pans on its own and a phone has fingers;
// a mouse has a wheel and nothing else, so the map is grabbed from empty space and
// pushed. Anything that already answers a click is left alone, and the pan only
// starts after a few pixels, so clicking the background still clears the selection.
let pan=null;
const PANSLOP=3, PANSKIP=".n,a,button,input,select,textarea,[data-go],[data-menu]";
function endPan(){
  if(!pan) return;
  const moved=pan.on;
  try{ scroller.releasePointerCapture(pan.id); }catch(_){}
  pan=null; document.body.classList.remove("panning");
  // the drag ends over whatever it ends over, and that would read as a click on it
  if(moved){ const eat=ev=>{ ev.preventDefault(); ev.stopPropagation(); };
    addEventListener("click",eat,true); setTimeout(()=>removeEventListener("click",eat,true),0); }
}
scroller.addEventListener("pointerdown",e=>{
  if(e.pointerType!=="mouse"||e.button!==0) return;
  if(e.target.closest&&e.target.closest(PANSKIP)) return;
  pan={id:e.pointerId,x:e.clientX,y:e.clientY,l:scroller.scrollLeft,t:scroller.scrollTop,on:false};
});
scroller.addEventListener("pointermove",e=>{
  if(!pan||e.pointerId!==pan.id) return;
  const dx=e.clientX-pan.x, dy=e.clientY-pan.y;
  if(!pan.on){
    if(Math.abs(dx)<PANSLOP&&Math.abs(dy)<PANSLOP) return;
    pan.on=true; document.body.classList.add("panning");
    try{ scroller.setPointerCapture(pan.id); }catch(_){}
  }
  scroller.scrollLeft=pan.l-dx; scroller.scrollTop=pan.t-dy;
  e.preventDefault();
});
scroller.addEventListener("pointerup",endPan);
scroller.addEventListener("pointercancel",endPan);
addEventListener("blur",endPan);

scroller.addEventListener("touchstart",e=>{ if(e.touches.length===2){ const r=scroller.getBoundingClientRect(); const mx=(e.touches[0].clientX+e.touches[1].clientX)/2-r.left, my=(e.touches[0].clientY+e.touches[1].clientY)/2-r.top; pinch={d0:dist(e.touches),z0:Z,fx:(scroller.scrollLeft+mx)/W,fy:(scroller.scrollTop+my)/(H+AXH+BAR()),mx,my}; e.preventDefault(); } },{passive:false});
scroller.addEventListener("touchmove",e=>{ if(!pinch||e.touches.length!==2) return; e.preventDefault(); const z=Math.min(ZMAX,Math.max(ZMIN,Math.round(pinch.z0*dist(e.touches)/pinch.d0*10)/10)); if(z!==Z){ Z=z; render(); if(state.sel) select(state.sel,{scroll:false,repaint:false}); scroller.scrollLeft=pinch.fx*W-pinch.mx; scroller.scrollTop=pinch.fy*(H+AXH+BAR())-pinch.my; updZoom(); } },{passive:false});
scroller.addEventListener("touchend",e=>{ if(e.touches.length<2) pinch=null; });
scroller.addEventListener("touchcancel",()=>{ pinch=null; });
// iOS Safari fires gesture events for pinch; stop the page itself from zooming
["gesturestart","gesturechange","gestureend"].forEach(t=>document.addEventListener(t,e=>e.preventDefault(),{passive:false}));


// ---------- boot & resize ----------
let RENDERED=false;
// space the floating search bar covers at the bottom, so the last lanes can always be scrolled clear of it
// GLIDING guards the inline max-height the sheet animation needs: this runs on a zero
// timeout from setOpen and would otherwise restore the 46vh cap before the first frame,
// clamping the closing animation to its end state instantly.
function sizeCard(){ const el=$("panel"); if(el && !GLIDING) el.style.maxHeight=""; }
// Breathing room under the map, plus whatever the floating sheet covers, so the lowest
// styles can still be scrolled up into the open band. The room has to clear the sheet's
// shadow as well as the sheet: that shadow reaches 30px up, so 24px of clearance left the
// last lane sitting in it and reading as stuck underneath.
function SRES(){ return (OVERLAY?56:24) + sheetCover(); }
// the map used to be resized by the sheet, so its ResizeObserver kept this honest. Now
// that the sheet floats, nothing observes the change and the padding has to be told.
function syncMapPad(){ const i=$("inner"); if(i) i.style.paddingBottom=SRES()+"px"; }
// The map used to be resized by the sheet, so one ResizeObserver on the scroller kept
// everything in step. The sheet floats now and the scroller never changes, so watch the
// sheet itself: this covers the first paint, a drag to a height of its own, a rotation
// and a mobile toolbar sliding away.
if(window.ResizeObserver){
  const pel=$("panel");
  if(pel) new ResizeObserver(()=>{ syncMapPad(); }).observe(pel);
}
// A leaf drawn as a dot takes no width in the layout, so the rows pack tighter and the map
// gets shorter. That is the whole job: the labels never collide at any zoom, because a row
// is chosen from the measured width of what is going in it. Height is the thing zooming out
// is for.
//
// The threshold was 0.9, set when every label was pinned to one size whatever the zoom. The
// labels scale now, so at 80% they are smaller than they were and there is room that was not
// there before: keeping all 461 makes the map 3323px against 3408 at 90%, so zooming out
// still shrinks it. At 70% it does not. All 461 there comes out at 3438px, which is TALLER
// than 90%, and a zoom-out that grows the map is not a zoom-out. So the drop happens one
// step lower than it did, and 139 labels stop disappearing at 80%.
//
// 0.75 rather than 0.8 because 0.9 minus 0.1 is 0.8 exactly but 0.8 minus 0.1 is
// 0.7000000000000001, and a threshold should not depend on which way the float fell.
// the scroller's size at the last render, so the observer below can tell a resize from
// its own first notification
let RSW=-1, RSH=-1;
function render(){ RENDERED=true; dims(); LOD = ZE()<0.75; $("chart").classList.toggle("lod",LOD); fit();
  const res=SRES(); $("inner").style.paddingBottom=res+"px"; measureHead();
  RSW=scroller.clientWidth; RSH=scroller.clientHeight;
  layout(RSH-AXH-BAR()-res-HEADH); draw(); }
let lastW=0,lastH=0,rt;
// the panel is docked, so opening or closing it changes the map viewport: re-lay out when that happens
let ro;
// A ResizeObserver reports once on observe() whether or not anything changed, so this
// used to lay out and draw the whole map a second time 120ms after boot had just done it.
// Now it only renders when the scroller is a different size from the one last rendered.
if(window.ResizeObserver){ let rot; ro=new ResizeObserver(()=>{ clearTimeout(rot); rot=setTimeout(()=>{ if(!RENDERED||DRAGGING) return;
  if(scroller.clientWidth===RSW && scroller.clientHeight===RSH) return;
  render(); if(state.sel) select(state.sel,{scroll:false,repaint:false}); },120); }); ro.observe(scroller); }
addEventListener("resize",()=>{ clearTimeout(rt); rt=setTimeout(()=>{
  if(innerWidth===lastW && Math.abs(innerHeight-lastH)<120) return; // ignore mobile toolbar jitter
  lastW=innerWidth; lastH=innerHeight;
  const wasOverlay=OVERLAY; render(); if(state.sel) select(state.sel,{scroll:false});

},150); });
// ---------- the welcome ----------
// Three steps, because they are three different questions and stacking them on one card
// made the card a form. First what the thing is and where you listen. Then where to
// start, which is the question a map of 461 dots actually leaves you with. Then, once
// you are looking at something you chose, the offer to keep it.
//
// Shown once per browser, and never to somebody arriving on a shared link: they came for
// a particular style, not for an explanation of the map. A browser that refuses storage
// gets it once this session rather than on every reload.
const HELLO_KEY="musicatlas.seen", TIP_KEY="musicatlas.tip";
let helloShown=false, tipShown=false;
function helloSeen(){
  if(helloShown) return true;
  try{ return localStorage.getItem(HELLO_KEY)==="1"; }catch(e){ return false; }
}
function markHello(){
  helloShown=true;
  try{ localStorage.setItem(HELLO_KEY,"1"); }catch(e){}
}
function closeHello(then){
  const w=$("hello"); if(!w||w.hidden) return;
  w.hidden=true; markHello();
  document.body.classList.remove("hello-open");
  if(typeof then==="function") then();
}
function openHello(){
  const w=$("hello"); if(!w) return;
  // three collection tiles stand in for "Collections": the first three in the order,
  // which are the ones the row shows first too
  const arts=w.querySelectorAll(".hpart img");
  MODES.slice(0,arts.length).forEach((m,i)=>{ arts[i].src=moodSrc(m[0]); });
  w.hidden=false; document.body.classList.add("hello-open");
  // the card takes focus, not a button: a ring on a filled button reads as pressed, and
  // the dialog still announces itself and still hands Tab to the first path
  const c=$("hellocard"); if(c) setTimeout(()=>c.focus({preventScroll:true}),60);
}

// ---------- what the card asks ----------
// One question, two answers: Explore Collections (music for the moment, the panel's own
// Collections page) or Explore the Atlas (the map, with the sheet down). Earlier cards
// led with the size of the map and ended on the service picker. The counts asked people
// to admire the thing before they had used it, and the picker asked a question nobody
// could answer yet. The service stays on its default (Apple Music) until something
// actually opens, and the first time it does, the button says so and offers the switch.

// ---------- after the card: keeping it ----------
// Offered after the view you asked for is on screen, not before: an install prompt makes
// no sense until there is something worth installing, and one that interrupts the first
// thing you chose to look at is an advert. Never to a browser that already has it, and
// never twice.
function tipSeen(){
  if(tipShown) return true;
  try{ return localStorage.getItem(TIP_KEY)==="1"; }catch(e){ return false; }
}
function markTip(){
  tipShown=true;
  try{ localStorage.setItem(TIP_KEY,"1"); }catch(e){}
}
function closeTip(then){
  const t=$("tip"); if(!t||t.hidden) return;
  t.hidden=true; markTip();
  if(typeof then==="function") then();
}
function openTip(){
  if(installed() || tipSeen()) return;
  const t=$("tip"); if(!t) return;
  const ic=$("tipicon"); if(ic) ic.src=ICONSRC();
  t.hidden=false;
}

{ const w=$("hello");
  if(w){
    w.addEventListener("click",e=>{
      if(e.target.closest("[data-hclose]")) { closeHello(); return; }
      { const go=e.target.closest("[data-hgo]");
        if(go){
          const where=go.dataset.hgo;
          closeHello(()=>{
            if(where==="modes"){ setOpen(true); openAbout(true,"modes"); }
            else { setOpen(false); }   // the map, sheet down, nothing selected
          });
          return; } }
    });
    document.addEventListener("keydown",e=>{
      if(e.key!=="Escape" || w.hidden) return;
      e.stopPropagation();
      closeHello();
    },true);
  } }

{ const t=$("tip");
  if(t){
    t.addEventListener("click",e=>{
      if(e.target.closest("#tiphow")){
        closeTip(()=>{ setOpen(true); setTimeout(()=>pushPage("install"),120); });
        return; }
      if(e.target.closest("#tipno")) { closeTip(); return; }
    });
    // it takes no backdrop, so Escape is the keyboard way out and the only one needed
    document.addEventListener("keydown",e=>{
      if(e.key==="Escape" && !t.hidden){ e.stopPropagation(); closeTip(); }
    },true);
  } }

function boot(){
  lastW=innerWidth; lastH=innerHeight; render(); updZoom();
  // collections that were renamed keep their old links working, and the bar shows the new one
  const RENAMED={"mode:system":"mode:speakertest"};
  let h=decodeURIComponent((location.hash||"").slice(1));
  if(RENAMED[h]){ h=RENAMED[h]; try{ history.replaceState(null,"","#"+h); }catch(e){} }
  // the same order showAddress() uses: a style's id first, then a page whose key is the hash
  const arrive=addressOf(h);
  if(arrive==="style") select(h,{smooth:false});
  else if(arrive==="page"){
    emptyPanel(); scroller.scrollLeft=0; scroller.scrollTop=0; syncPeek();
    setOpen(true);                     // the sheet is closed on a phone by default
    setTimeout(()=>pushPage(h),420);   // after the sheet has finished opening
  }
  else {
    emptyPanel(); scroller.scrollLeft = 0; scroller.scrollTop = 0; syncPeek();
    // Opening the app lands on Explore rather than on a peek of it. The peek was right
    // when the panel was a blurb and two rows: it said the map is the thing and this is
    // a drawer. It is a shelf now, and a drawer you have to pull every time you open the
    // app is a tap charged for the same thing every session. The map still has a third of
    // the screen, and one pull down puts it back.
    // Only here: arriving on a link somebody sent is somebody else's arrival, and that
    // one still opens on the map, which is what the link was about.
    setOpen(true);
  }
  // a hash of any kind means somebody was sent here, so the map speaks for itself
  if(!h && !helloSeen()) setTimeout(openHello,260);
}
(document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve()).then(boot,boot);
function kb(){
  sizeCard();
  const vv = window.visualViewport;
  const vh = vv ? vv.height : innerHeight;
  res.style.maxHeight = Math.max(120, Math.round(vh - 150)) + "px";
}
if(window.visualViewport){ visualViewport.addEventListener("resize",()=>{ kb(); clearTimeout(rt); rt=setTimeout(()=>{ fit(); },150); }); visualViewport.addEventListener("scroll",kb); }
q.addEventListener("focus",()=>{ setTimeout(kb,50); setTimeout(kb,350); });
q.addEventListener("blur",()=>{ setTimeout(kb,100); });
})();
