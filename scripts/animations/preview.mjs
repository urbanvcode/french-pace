// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Standalone comparison page and frame strips, no app server needed. Dev tool only.
//   node scripts/animations/preview.mjs <title> <name> [<name> ...]
// Writes gallery.html and <name> strip PNGs to ../animation-shots, measures frame timing.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { chromium } from '@playwright/test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const shots = path.resolve(root, '../animation-shots');
fs.mkdirSync(shots, { recursive: true });
const [title, ...names] = process.argv.slice(2);
const lottieVersion = JSON.parse(fs.readFileSync(path.join(root, 'node_modules/lottie-web/package.json'), 'utf8')).version;
const CDN = `https://cdn.jsdelivr.net/npm/lottie-web@${lottieVersion}/build/player/lottie_svg.min.js`;

const tokensCss = fs.readFileSync(path.join(root, 'src/styles/tokens.css'), 'utf8');
const read = block => Object.fromEntries([...block.matchAll(/(--(?:aura-[\w-]+|state-correct(?:-soft)?|surface-page|surface-card|ink|ink-muted|line)):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));
const lightStart = tokensCss.indexOf('\n:root {'), darkStart = tokensCss.indexOf('\nhtml[data-theme="dark"] {');
const lightTokens = read(tokensCss.slice(lightStart, darkStart));
const darkTokens = { ...lightTokens, ...read(tokensCss.slice(darkStart)) };

const palette = ts.transpileModule(fs.readFileSync(path.join(root, 'src/lib/lottie-palette.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.None, target: ts.ScriptTarget.ES2020 },
}).outputText.replace(/^.*exports.*$/gm, '').replace(/export /g, '');

const animations = names.map(name => {
  const raw = fs.readFileSync(path.join(root, 'public/animations', `${name}.json`), 'utf8');
  return { name, label: name.replace('-', ' · '), bytes: raw.length, seconds: JSON.parse(raw).op / 30, data: JSON.parse(raw) };
});

const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<style>
:root{--page:${lightTokens['--surface-page']};--text:${lightTokens['--ink']};--muted:${lightTokens['--ink-muted']};--line:${lightTokens['--line']}}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--page:${darkTokens['--surface-page']};--text:${darkTokens['--ink']};--muted:${darkTokens['--ink-muted']};--line:${darkTokens['--line']}}}
:root[data-theme="dark"]{--page:${darkTokens['--surface-page']};--text:${darkTokens['--ink']};--muted:${darkTokens['--ink-muted']};--line:${darkTokens['--line']}}
*{box-sizing:border-box}body{margin:0;background:var(--page);color:var(--text);font:15px/1.45 -apple-system,"Segoe UI",system-ui,sans-serif}
main{max-width:1000px;margin:0 auto;padding:28px 16px 48px}h1{font-size:22px;font-weight:600;margin:0 0 20px}
section{margin-bottom:28px}h2{font-size:16px;font-weight:600;margin:0;text-transform:capitalize;display:inline}.meta{color:var(--muted);font-size:13px;margin-left:8px}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:10px}
@media (max-width:640px){.pair{grid-template-columns:1fr}}
.panel{border-radius:20px;padding:24px 16px;display:flex;align-items:center;justify-content:center;gap:24px;border:1px solid var(--line);flex-wrap:wrap}
.panel[data-mode="light"]{background:${lightTokens['--surface-card']}}.panel[data-mode="dark"]{background:${darkTokens['--surface-card']}}
.a{display:block;flex:none}.s160{width:160px;height:160px}.s64{width:64px;height:64px}.s28{width:28px;height:28px}
.strip{display:grid;background:var(--page);padding:12px;gap:8px}
.strip .panel{padding:10px;border-radius:12px;flex-wrap:nowrap;justify-content:space-between}.strip .a{width:120px;height:120px}.strip .a.tiny{width:28px;height:28px}
</style></head><body>
<main id="root"></main>
<script src="${CDN}"></script>
<script>
${palette}
const animations=${JSON.stringify(animations)};
const themes={light:${JSON.stringify(lightTokens)},dark:${JSON.stringify(darkTokens)}};
const root=document.getElementById('root');
const paint=(a,mode)=>applyLottiePalette(a.data,n=>themes[mode][n.trim()]);
const mount=(host,a,mode,opts)=>lottie.loadAnimation({container:host,renderer:'svg',loop:true,autoplay:opts.autoplay,animationData:paint(a,mode)});
window.items=[];
if(location.hash==='#strip'){
  root.className='strip';root.style.maxWidth='none';root.style.padding='12px';
  for(const a of animations)for(const mode of ['light','dark']){
    const row=document.createElement('div');row.className='panel';row.dataset.mode=mode;row.dataset.anim=a.name;
    const total=a.data.op,custom=${JSON.stringify((process.env.STRIP || '').split(',').filter(Boolean).map(Number))},frames=custom.length?custom:[0,1,2,3,4,5].map(i=>Math.round(total*i/6));if(!custom.length)frames[2]=60;frames.sort((x,y)=>x-y);
    for(const f of frames){const h=document.createElement('div');h.className='a';row.append(h);const it=mount(h,a,mode,{autoplay:false});it.addEventListener('DOMLoaded',()=>it.goToAndStop(f,true));window.items.push(it)}
    const h=document.createElement('div');h.className='a tiny';row.append(h);const it=mount(h,a,mode,{autoplay:false});it.addEventListener('DOMLoaded',()=>it.goToAndStop(60,true));
    root.append(row)}
}else{
  const h=document.createElement('h1');h.textContent=document.title;root.append(h);
  for(const a of animations){
    const s=document.createElement('section');
    s.innerHTML='<h2>'+a.label+'</h2><span class="meta">'+(a.bytes/1024).toFixed(1)+' KB, '+a.seconds+' s loop</span><div class="pair"></div>';
    for(const mode of ['light','dark']){const p=document.createElement('div');p.className='panel';p.dataset.mode=mode;
      for(const size of ['s160','s64','s28']){const d=document.createElement('div');d.className='a '+size;p.append(d);window.items.push(mount(d,a,mode,{autoplay:true}))}
      s.querySelector('.pair').append(p)}
    root.append(s)}
}
</script></body></html>`;

const galleryPath = path.join(shots, 'gallery.html');
fs.writeFileSync(galleryPath, page);
console.log(galleryPath);

const browser = await chromium.launch();
const tab = await browser.newPage({ viewport: { width: 1090, height: 900 }, deviceScaleFactor: Number(process.env.SCALE || 1) });
await tab.route(CDN, route => route.fulfill({ path: path.join(root, 'node_modules/lottie-web/build/player/lottie_svg.min.js'), contentType: 'text/javascript' }));
const url = 'file:///' + galleryPath.replaceAll('\\', '/');
const errors = [];
tab.on('pageerror', e => errors.push(e.message));
await tab.goto(url + '#strip');
await tab.waitForTimeout(800);
for (const a of animations) {
  await tab.setViewportSize({ width: 1090, height: 330 });
  const clip = await tab.evaluate(n => {
    const rows = [...document.querySelectorAll(`[data-anim="${n}"]`)];
    const box = r => r.getBoundingClientRect();
    return { top: box(rows[0]).top + scrollY, bottom: box(rows[1]).bottom + scrollY };
  }, a.name);
  const stripPath = path.join(shots, `${a.name}-strip.png`);
  await tab.screenshot({ path: stripPath, fullPage: true, clip: { x: 0, y: clip.top - 4, width: 1090, height: clip.bottom - clip.top + 8 } });
  console.log(stripPath);
}

// Frame timing with every animation running at all sizes in both themes at once: a worst case.
await tab.goto('about:blank');
await tab.goto(url);
await tab.setViewportSize({ width: 1090, height: 900 });
await tab.waitForTimeout(800);
const timing = await tab.evaluate(() => new Promise(done => {
  const gaps = []; let last = performance.now(), start = last;
  const step = now => { gaps.push(now - last); last = now; if (now - start < 4000) requestAnimationFrame(step); else done(gaps); };
  requestAnimationFrame(step);
}));
timing.shift();
timing.sort((x, y) => x - y);
console.log(`All at once: ${timing.length} frames, median ${timing[timing.length >> 1].toFixed(1)} ms, p95 ${timing[Math.floor(timing.length * 0.95)].toFixed(1)} ms, over 33 ms: ${timing.filter(g => g > 33).length}`);
if (errors.length) console.log('Page errors:', errors);
await browser.close();
