// WIKI_TEMPLATE_TAR=/absolute/wiki-release.tar.gz node scripts/verify-menu-handoff-browser.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const buildSite = require('../test-support/build-site');
const { getPathMd5Id } = require('../renderWikiMenu');
const exec = promisify(execFile);

function snapshot() {
  const pre = document.getElementById('root-pre');
  const mobile = innerWidth <= 740;
  const aside = document.querySelector(pre ? '.ssr-wiki-menu' : '.Blog-Aside');
  const scroller = pre && mobile ? aside.querySelector('nav') : aside;
  const visible = node => !!node && node.checkVisibility({checkVisibilityCSS:true});
  const rect = node => { const r=node.getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height}; };
  const items = [...aside.querySelectorAll(pre ? '.ssr-div-name,.ssr-a' : '.Ul-Name,.Blog-A')].filter(visible).map(node => {
    const s=getComputedStyle(node);
    return {key:node.tagName==='A' ? new URL(node.href).pathname : node.textContent.trim(),
      expanded:node.tagName==='A'?null:(pre?node.closest('details').open:node.classList.contains('Ul-Name-Active')),
      rect:rect(node), font:s.fontSize, line:s.lineHeight, weight:s.fontWeight, family:s.fontFamily};
  });
  const button=mobile?document.querySelector(pre?'.ssr-directory-label':'.AniBtn'):null;
  const toggle=button?{rect:rect(button),glyph:rect(button.querySelector('svg')),
    paths:[...button.querySelectorAll('path')].map(p=>p.getAttribute('d')),
    border:getComputedStyle(button).borderWidth,background:getComputedStyle(button).backgroundColor}:null;
  return {menuVisible:visible(scroller), scroll:scroller.scrollTop, items,toggle,
    body:['.ssr-content-title,.Blog-Main-Title','.ssr-content-main,.Blog-Main-Content'].map(sel => rect(document.querySelector(sel)))};
}

(async () => {
  assert.ok(process.env.WIKI_TEMPLATE_TAR);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wiki-handoff-'));
  const session = `menu-handoff-${process.pid}`, servers=[];
  const browser = async (...args) => {
    const {stdout}=await exec('agent-browser',['--session',session,'--json',...args]);
    const result=JSON.parse(stdout); assert.equal(result.success,true,stdout); return result.data.result;
  };
  const evaluate = source => browser('eval',source);
  const files = {'README.md':'首页正文。\n\n## 阅读\n\n普通文字段落。\n',
    '技术/子目录/当前.md':'---\ntitle: 中文文章标题与阅读内容\n---\n正文段落。\n\n## 标题\n\n后续文字。\n',
    '技术相似/文章.md':'其他目录。',
    '我的随笔/专题/随笔.md':'---\nnav: essays\nnavTitle: 我的随笔\n---\n随笔正文。',
    '我的随笔/其他/文章.md':'---\nnav: essays\n---\n其他随笔。'};
  for(let i=0;i<35;i++) files[`技术/条目${String(i).padStart(2,'0')}.md`]='普通文章。';
  const routes=['/', '/posts/'+getPathMd5Id('/blog/技术/子目录/当前.md')+'/',
    '/essays/'+getPathMd5Id('/blog/我的随笔/专题/随笔.md')+'/', '/404.html'];
  let cases=0;
  try {
    for(const all of [false,true]) {
      const site=path.join(root,all?'all':'normal'); process.env.WIKI_REVIEW_SITE=site;
      buildSite({after(){}},files,{basename:'/zh',lang:'zh',expandAllMenu:all?'on':''});
      for(const route of routes) {
        const file=path.join(site,route.endsWith('/')?route+'index.html':route);
        const scripts=[];
        let html=fs.readFileSync(file,'utf8').replace(/<script\b[^>]*src="([^"]+)"[^>]*><\/script>/g,(_,src)=>{if(src.startsWith('/zh/release/'))scripts.push(src);return '';});
        html=html.replace('</body>',`<script>window.snapshotMenu=${snapshot.toString()};window.startReact=()=>{
          window.handoffFrames=[];let captured=false;
          const observer=new MutationObserver(()=>{if(!document.getElementById('root-pre')&&!captured){
            captured=true;observer.disconnect();window.handoffFrames.push(snapshotMenu());
            requestAnimationFrame(()=>{window.handoffFrames.push(snapshotMenu());setTimeout(()=>window.handoffFrames.push(snapshotMenu()),150);});
          }});observer.observe(document.body,{childList:true,subtree:true});
          ${JSON.stringify(scripts)}.forEach(src=>{const s=document.createElement('script');s.src=src;s.async=false;document.body.append(s);});
        };</script></body>`);
        fs.writeFileSync(file,html);
      }
      const server=http.createServer((req,res)=>{
        const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\/zh(?=\/|$)/,'');
        let file=path.resolve(site,'.'+pathname);
        if(!file.startsWith(site+path.sep)&&file!==site){res.writeHead(403).end();return;}
        if(fs.existsSync(file)&&fs.statSync(file).isDirectory())file=path.join(file,'index.html');
        if(!fs.existsSync(file)){res.writeHead(404).end();return;}
        res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');fs.createReadStream(file).pipe(res);
      });servers.push(server);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
      const base=`http://127.0.0.1:${server.address().port}/zh`;
      const check = async description => {
        const before=await evaluate('snapshotMenu()');
        await evaluate('window.startReact()');
        await browser('wait','--fn','window.handoffFrames.length===3');
        const frames=await evaluate('window.handoffFrames');
        for(const [frame,after] of frames.entries()) {
          const label=description+` frame=${frame}`;
          assert.equal(after.menuVisible,before.menuVisible,label+' panel');
          assert.equal(after.items.length,before.items.length,label+' visible items');
          assert.ok(Math.abs(after.scroll-before.scroll)<1,label+' scroll');
          assert.equal(!!after.toggle,!!before.toggle,label+' toggle');
          if(before.toggle) {
            for(const part of ['rect','glyph'])for(const key of ['x','y','width','height'])assert.ok(Math.abs(after.toggle[part][key]-before.toggle[part][key])<0.75,label+' toggle '+part+' '+key);
            for(const key of ['paths','border','background'])assert.deepEqual(after.toggle[key],before.toggle[key],label+' toggle '+key);
          }
          for(let i=0;i<before.items.length;i++) {
            const a=before.items[i],b=after.items[i];
            assert.equal(b.key,a.key,label+' item '+i);
            for(const key of ['font','line','weight','family','expanded']) assert.equal(b[key],a[key],label+' '+a.key+' '+key);
            for(const key of ['x','y','width','height']) assert.ok(Math.abs(b.rect[key]-a.rect[key])<0.75,`${label} ${a.key} ${key}: ${a.rect[key]} -> ${b.rect[key]}`);
          }
          before.body.forEach((box,i)=>{for(const key of ['x','y','width','height'])assert.ok(Math.abs(after.body[i][key]-box[key])<0.75,`${label} body ${i} ${key}: ${box[key]} -> ${after.body[i][key]}`);});
        }
      };
      for(const [width,height] of [[1440,1000],[844,390],[741,900],[740,844],[390,844]]) for(const route of routes) for(const opened of (width<=740?[false,true]:[false])) {
        await browser('set','viewport',String(width),String(height));
        await browser('open',base+route+'?theme='+(opened?'dark':'light'));
        if(opened) await evaluate('document.getElementById("ssr-directory-toggle").checked=true');
        await check(`all=${all} ${width} ${route} opened=${opened}`);
        cases++;
      }
      for(const width of [1440,390]) {
        await browser('set','viewport',String(width),'844');
        await browser('open',base+'/?theme=dark');
        await evaluate(`(() => {
          document.getElementById('ssr-directory-toggle').checked=true;
          const dirs=[...document.querySelectorAll('details[data-wiki-path]')];
          dirs.forEach(d=>{d.open=false});
          dirs.find(d=>d.dataset.wikiPath==='/blog/技术').open=true;
          const aside=document.querySelector('.ssr-wiki-menu');
          (innerWidth<=740?aside.querySelector('nav'):aside).scrollTop=160;
        })()`);
        await check(`all=${all} ${width} native edits and scrolled panel`);
        cases++;
      }
    }
    console.log(`PASS: ${cases} static/React handoffs, first commit/next frame/settled geometry, menu typography/visibility, mobile open/closed, nested navs, 404 and expandAll`);
  } finally {
    await browser('close').catch(()=>{});
    await Promise.all(servers.map(s=>new Promise(resolve=>s.close(resolve))));
    fs.rmSync(root,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
