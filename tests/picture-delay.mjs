// What is really on screen? The same video plain and through the delayed canvas,
// filmed side by side from the compositor; the difference must match the request.
import {chromium} from 'playwright-core';import https from 'https';import fs from 'fs';
const port=8500+Math.floor(Math.random()*400);const src=fs.readFileSync(process.argv[2]||'../extension/sync.js','utf8');
https.createServer({key:fs.readFileSync('fixtures/k.pem'),cert:fs.readFileSync('fixtures/c.pem')},(q,r)=>{if(q.url=='/v.webm')return r.end(fs.readFileSync('fixtures/flash.webm'));r.setHeader('content-type','text/html');r.end(`<style>body{margin:0;background:#000}video,canvas{position:absolute;left:0;width:160px;height:90px}canvas{top:100px!important}</style><video id=v src=/v.webm muted loop></video><script>${src}</script>`)}).listen(port);
const b=await chromium.launch({executablePath:process.env.CHROME,args:['--headless=new','--no-sandbox','--disable-gpu','--no-proxy-server']});
const p=await (await b.newContext({ignoreHTTPSErrors:true,viewport:{width:160,height:200}})).newPage();await p.goto(`https://localhost:${port}/`);
const cdp=await p.context().newCDPSession(p);const F=[];cdp.on('Page.screencastFrame',e=>{F.push([e.metadata.timestamp*1000,e.data]);cdp.send('Page.screencastFrameAck',{sessionId:e.sessionId})});
for(const D of [60,95,150]){F.length=0;
 await p.evaluate(D=>{globalThis.pd?.stop();v.currentTime=0;globalThis.L=[];const o=PictureDelay.prototype.onFrame;globalThis.pd=new PictureDelay(v,()=>D);const f=(n,m)=>{L.push(m.expectedDisplayTime-n);v.requestVideoFrameCallback(f)};v.requestVideoFrameCallback(f);return v.play()},D);
 await p.waitForTimeout(300);await cdp.send('Page.startScreencast',{format:'png',everyNthFrame:1});await p.waitForTimeout(6000);await cdp.send('Page.stopScreencast');
 const q=await b.newPage();const lum=await q.evaluate(async fr=>{const g=new OffscreenCanvas(160,200).getContext('2d',{willReadFrequently:true});const o=[];for(const [t,d] of fr){const i=await createImageBitmap(await(await fetch('data:image/png;base64,'+d)).blob());g.drawImage(i,0,0);o.push([t,g.getImageData(80,45,1,1).data[0],g.getImageData(80,145,1,1).data[0]])}return o},F.slice());await q.close();
 const edge=k=>lum.filter((x,i)=>i&&(x[k]>128)!==(lum[i-1][k]>128)).map(x=>x[0]);const V=edge(1),C=edge(2);
 const d=V.map(t=>C.find(c=>c>t)).map((c,i)=>c-V[i]).filter(x=>x<400);const L=await p.evaluate(()=>L.sort((a,b)=>a-b)[L.length>>1]);
 console.log('requested',D,'shown',d.map(Math.round).join(' '),'mean',(d.reduce((a,b)=>a+b,0)/d.length).toFixed(1),'| frames',lum.length,'| expectedDisplay-now',L.toFixed(1))}
process.exit();
