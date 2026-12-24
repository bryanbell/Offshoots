#!/usr/bin/env node
/*
  See the app on your own machine while you change it.

    npm run dev              ->  http://localhost:8080
    PORT=3000 npm run dev    ->  another port

  Builds index.html the way Netlify does (node src/build.js), serves the repo root the
  way Netlify publishes it, and watches src/: save head.html, data.js or app.js and it
  rebuilds and the open tab reloads itself. A build that fails says why here and leaves
  the last good page up.

  No dependencies, on purpose: the root package.json has none, so a deploy installs
  nothing. What it does not do is run netlify/functions, so the suggestion form's
  submit only works on the real site or a deploy preview.
*/
const http=require("http"), fs=require("fs"), path=require("path"), {spawnSync}=require("child_process");
const ROOT=path.join(__dirname,".."), SRC=path.join(ROOT,"src");
const PORT=+process.env.PORT||8080;
// the two pretty addresses netlify.toml rewrites
const REWRITE={"/suggest":"/suggest.html","/contribute":"/contribute.html"};
const TYPES={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",
  ".mjs":"text/javascript; charset=utf-8",".json":"application/json; charset=utf-8",
  ".css":"text/css; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",
  ".jpeg":"image/jpeg",".webp":"image/webp",".gif":"image/gif",".ico":"image/x-icon",
  ".webmanifest":"application/manifest+json",".txt":"text/plain; charset=utf-8",
  ".csv":"text/csv; charset=utf-8",".woff2":"font/woff2",".mp3":"audio/mpeg",".m4a":"audio/mp4"};

// ---- build ----
let version=0;
function build(why){
  const t=Date.now();
  const r=spawnSync(process.execPath,[path.join(SRC,"build.js")],{cwd:ROOT,encoding:"utf8"});
  if(r.status!==0){
    console.log(`\x1b[31m✗ build failed${why?" ("+why+")":""}\x1b[0m\n`+(r.stderr||r.stdout||"").trim());
    return false;
  }
  version++;
  console.log(`\x1b[32m✓ built\x1b[0m${why?" after "+why:""} in ${Date.now()-t} ms`);
  for(const res of clients) res.write(`data: ${version}\n\n`);
  return true;
}

// ---- reload ----
// The page is told over a held-open request when a build lands. The snippet goes into
// the page as it is served, never into index.html, so a dev build cannot reach a deploy.
const clients=new Set();
const RELOAD=`<script>(()=>{const s=new EventSource("/__dev");let v=null;`
  +`s.onmessage=e=>{if(v!==null&&e.data!==v)location.reload();v=e.data;};})();</script>`;

// ---- serve ----
http.createServer((req,res)=>{
  let p=decodeURIComponent(new URL(req.url,"http://x").pathname);
  if(p==="/__dev"){
    res.writeHead(200,{"Content-Type":"text/event-stream","Cache-Control":"no-store",Connection:"keep-alive"});
    res.write(`data: ${version}\n\n`); clients.add(res);
    req.on("close",()=>clients.delete(res)); return;
  }
  p=REWRITE[p]||p;
  if(p.endsWith("/")) p+="index.html";
  const file=path.join(ROOT,path.normalize(p));
  // nothing outside the repo, and nothing hidden (.git, .env)
  if(!file.startsWith(ROOT+path.sep) || path.relative(ROOT,file).split(path.sep).some(x=>x.startsWith("."))){
    res.writeHead(404); return res.end("Not found"); }
  fs.readFile(file,(err,buf)=>{
    if(err){ res.writeHead(404,{"Content-Type":"text/plain"}); return res.end("Not found: "+p); }
    const ext=path.extname(file).toLowerCase();
    res.writeHead(200,{"Content-Type":TYPES[ext]||"application/octet-stream","Cache-Control":"no-store"});
    if(ext===".html"){
      const s=buf.toString("utf8");
      const i=s.lastIndexOf("</body>");
      return res.end(i<0 ? s+RELOAD : s.slice(0,i)+RELOAD+s.slice(i));
    }
    res.end(buf);
  });
}).listen(PORT,()=>{
  console.log(`\nMusic Atlas  \x1b[1mhttp://localhost:${PORT}\x1b[0m\nwatching src/ — Ctrl-C to stop\n`);
});

// ---- watch ----
// Editors save in bursts (a temp file, a rename, a touch), so changes settle for a
// moment before one rebuild.
build();
let timer=null, changed=new Set();
fs.watch(SRC,(ev,name)=>{
  if(!name || name.startsWith(".") || name.endsWith("~")) return;
  changed.add(name); clearTimeout(timer);
  timer=setTimeout(()=>{ const w=[...changed].join(", "); changed.clear(); build(w); },150);
});
