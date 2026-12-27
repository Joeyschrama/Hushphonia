import {chromium} from 'playwright-core';import https from 'https';import fs from 'fs';import {execSync} from 'child_process';
execSync('rm -rf /tmp/xs /tmp/profs;cp -r ../extension /tmp/xs');
let c=fs.readFileSync('/tmp/xs/content.js','utf8');
c=c.replace("attached.set(video, entry);","attached.set(video, entry); { const an=ctx.createAnalyser(); an.fftSize=8192; node.connect(an); globalThis.__t={ctx,an,entry,pictureDelay}; }");fs.writeFileSync('/tmp/xs/content.js',c);
// DOM like YouTube's: player > container > video with inline sizes
const html=`<!doctype html><style>#movie_player{position:relative;width:800px;height:500px;background:#000;overflow:hidden}.html5-video-container{position:relative;z-index:10}video{position:absolute;display:block}.chrome{position:absolute;bottom:0;z-index:59;color:red}</style><div id=movie_player><div class=html5-video-container><video id=v class="video-stream html5-main-video" style="width:800px;height:450px;left:0px;top:25px"></video></div><div class=chrome>BAR</div></div><script nonce=a>const v=document.getElementById('v');fetch('/v.webm').then(r=>r.blob()).then(x=>{v.src=URL.createObjectURL(x)});v.onclick=()=>v.paused?v.play():v.pause()</script>`;
https.createServer({key:fs.readFileSync('fixtures/k.pem'),cert:fs.readFileSync('fixtures/c.pem')},(q,r)=>{if(q.url=='/v.webm')return r.end(fs.readFileSync('fixtures/flash.webm'));r.setHeader('content-type','text/html');r.setHeader('content-security-policy',"require-trusted-types-for 'script'; script-src 'nonce-a' 'strict-dynamic'; object-src 'none'");r.end(html)}).listen(8444);
const b=await chromium.launchPersistentContext('/tmp/profs',{executablePath:process.env.CHROME,headless:false,ignoreHTTPSErrors:true,ignoreDefaultArgs:['--mute-audio'],args:['--headless=new','--no-sandbox','--disable-gpu','--no-proxy-server','--disable-extensions-except=/tmp/xs','--load-extension=/tmp/xs','--host-resolver-rules=MAP www.youtube.com 127.0.0.1:8444']});
const sw=b.serviceWorkers()[0]||await b.waitForEvent('serviceworker');
const p=await b.newPage();p.on('pageerror',e=>console.log('ERR',e.message));
const cdp=await b.newCDPSession(p);let iso;cdp.on('Runtime.executionContextCreated',e=>{if(e.context.name.includes('Hushphonia'))iso=e.context.id});await cdp.send('Runtime.enable');
const ev=async x=>{const r=await cdp.send('Runtime.evaluate',{contextId:iso,expression:x,awaitPromise:true,returnByValue:true});return r.result.value??r.exceptionDetails?.exception?.description};
await p.goto('https://www.youtube.com/watch');await p.waitForTimeout(500);await p.click('#v');await p.waitForTimeout(1200);
// each second: audible start of the beep versus visible start of the flash (video and canvas)
const measure=`(async()=>{const t=__t,v=document.querySelector('video');const g=new OffscreenCanvas(4,4).getContext('2d',{willReadFrequently:true});
const lum=s=>{g.drawImage(s,0,0,4,4);return g.getImageData(1,1,1,1).data[0]};const buf=new Float32Array(8192);let pv=1,pc=1;const A=[],V=[],C=[];const lat=t.ctx.baseLatency+t.ctx.outputLatency;const end=performance.now()+4200;let n=0;
while(performance.now()<end){const now=await new Promise(requestAnimationFrame);n++;const a=lum(v)>128;if(a&&!pv)V.push(now);pv=a;const cv=document.querySelector('canvas[data-hushphonia]');if(cv){const c=lum(cv)>128;if(c&&!pc)C.push(now);pc=c}
 const ct=t.ctx.currentTime,pn=performance.now();t.an.getFloatTimeDomainData(buf);for(let i=2000;i<8192;i++){let q=1;if(Math.abs(buf[i])>.08){for(let k=i-1500;k<i-24;k++)if(Math.abs(buf[k])>.04){q=0;break}if(q){const at=pn-(8192-i)/48+lat*1000;if(!A.length||at-A.at(-1)>500)A.push(at)}break}}}
const near=(L)=>L.map(x=>{const a=A.reduce((m,y)=>Math.abs(y-x)<Math.abs(m-x)?y:m,1e9);return Math.round(a-x)}).filter(x=>Math.abs(x)<400);
return {A:A.length,V:V.length,C:C.length,requested:Math.round(t.pictureDelay()),device:Math.round(lat*1000),fps:Math.round(n/4.2),'sound after original picture':near(V),'sound after shown picture':near(C)}})()`;
console.log('ON',JSON.stringify(await ev(measure)));
const box=()=>p.evaluate(()=>{const c=document.querySelector('canvas'),r=x=>{const b=x.getBoundingClientRect();return [b.x,b.y,b.width,b.height].join()};return [r(v),c?r(c):null,document.elementFromPoint(300,200).id]});
console.log('position',await box());
await p.evaluate(()=>{movie_player.style.width='1200px';movie_player.style.height='675px';v.style.width='1200px';v.style.height='675px';v.style.top='0px'});await p.waitForTimeout(200);console.log('large',await box());
await sw.evaluate(()=>chrome.storage.local.set({enabled:false}));await p.waitForTimeout(200);
await p.evaluate(()=>{v.currentTime=0.5});console.log('OFF',JSON.stringify(await ev(measure)));
await sw.evaluate(()=>chrome.storage.local.set({enabled:true}));await p.waitForTimeout(300);console.log('on again',await box());
await p.evaluate(()=>{v.pause()});await p.waitForTimeout(400);
console.log('paused: canvas equals video',await ev(`(()=>{const g=new OffscreenCanvas(4,4).getContext('2d');return ['video','canvas'].map(s=>{g.drawImage(document.querySelector(s),0,0,4,4);return g.getImageData(1,1,1,1).data[0]})})()`));
process.exit();
