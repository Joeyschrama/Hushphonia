import {chromium} from 'playwright-core';import https from 'https';import fs from 'fs';import {execSync} from 'child_process';import assert from 'assert';
execSync('rm -rf /tmp/xu /tmp/profu;cp -r ../extension /tmp/xu');
const page=(ch,name)=>`<!doctype html><title>Demo video ${name.replace(/</g,'')} - YouTube</title><div id=movie_player class=html5-video-player style="position:relative;width:640px;height:360px"><div class=html5-video-container style="position:relative"><video id=v loop class=html5-main-video style="position:absolute;width:640px;height:360px"></video></div><div class=ytp-right-controls style="position:absolute;bottom:0;right:0;display:flex;z-index:60"><div class=ytp-right-controls-left style="display:flex"><button class=ytp-button style="width:48px;height:40px">cc</button></div></div></div><style>.ytp-button{width:48px;height:40px;background:#444;border:0}</style><script nonce=a>const v=document.getElementById('v');let ch=${JSON.stringify(ch)},nm=${JSON.stringify(name).replace(/</g,'\\u003c')};movie_player.getPlayerResponse=()=>({videoDetails:{channelId:ch,author:nm}});fetch('/v.webm').then(r=>r.blob()).then(x=>{v.src=URL.createObjectURL(x)})</script>`;
const A='UC'+'a'.repeat(22),B='UC'+'b'.repeat(22);
https.createServer({key:fs.readFileSync('fixtures/k.pem'),cert:fs.readFileSync('fixtures/c.pem')},(q,r)=>{if(q.url=='/v.webm')return r.end(fs.readFileSync('fixtures/speech.webm'));r.setHeader('content-type','text/html');r.setHeader('content-security-policy',"require-trusted-types-for 'script'; script-src 'nonce-a' 'strict-dynamic'; object-src 'none'");r.end(q.url.includes('b')?page(B,'<img src=x onerror=alert(1)>'):page(A,'British Talks'))}).listen(8445);
const b=await chromium.launchPersistentContext('/tmp/profu',{executablePath:process.env.CHROME,headless:false,ignoreHTTPSErrors:true,args:['--headless=new','--no-sandbox','--disable-gpu','--no-proxy-server','--autoplay-policy=no-user-gesture-required','--disable-extensions-except=/tmp/xu','--load-extension=/tmp/xu','--host-resolver-rules=MAP www.youtube.com 127.0.0.1:8445']});
const sw=b.serviceWorkers()[0]||await b.waitForEvent('serviceworker');const id=sw.url().split('/')[2];
const wait=ms=>new Promise(r=>setTimeout(r,ms));const get=()=>sw.evaluate(()=>chrome.storage.local.get());
const p=await b.newPage();p.on('pageerror',e=>console.log('PAGE ERR',e.message));await p.goto('https://www.youtube.com/a');await wait(400);await p.evaluate(()=>v.play());await wait(900);
// popup in ANOTHER window
const [pop]=await Promise.all([b.waitForEvent('page'),sw.evaluate(u=>chrome.windows.create({url:u,width:380,height:700}),`chrome-extension://${id}/popup.html`)]);
pop.on('pageerror',e=>console.log('POP ERR',e.message));await pop.setViewportSize({width:350,height:600});await wait(1500);
const wins=await sw.evaluate(async()=>(await chrome.windows.getAll()).length);
const text=()=>pop.textContent('#status');
let moved=0;for(let i=0;i<25;i++){moved=Math.max(moved,...await pop.$$eval('.meter i',a=>a.map(x=>+x.style.transform.slice(7,-1))));await wait(60)}
console.log('windows',wins,'|',await text(),'| meter max',moved);assert(wins>1&&moved>0.05);
const h=()=>pop.evaluate(()=>document.body.scrollHeight);console.log('height',await h());
const set=(k,v)=>pop.$eval('#'+k,(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},v);
// own preset
await set('p',55);await pop.click('#saveAs');await pop.fill('#name','Soft <b>test</b>');await pop.press('#name','Enter');await wait(150);
let s=await get();assert.equal(s.presets.length,1);assert.equal(s.presets[0].values.p,55);assert.equal(s.profile.preset,s.presets[0].id);
// a different preset for channel A only
await pop.click('#channelOn');await pop.selectOption('#preset','strong');await wait(200);s=await get();
assert.equal(s.channels[A].profile.preset,'strong');assert.equal(s.profile.preset,s.presets[0].id);
const badge=url=>sw.evaluate(async u=>{const [t]=await chrome.tabs.query({url:u});return chrome.action.getBadgeText({tabId:t.id})},url);
assert.equal(await badge('https://www.youtube.com/a'),'STR');
console.log('height',await h());
// to channel B without reloading (as YouTube does) -> general preset
await p.evaluate(B=>{ch=B;nm='<img src=x onerror=alert(1)>'},B);await wait(1600);
assert.equal(await badge('https://www.youtube.com/a'),'SOF');assert.equal(await pop.isChecked('#channelOn'),false);assert.equal(await pop.$eval('#preset',e=>e.selectedOptions[0].textContent),'Soft <b>test</b>');console.log(await pop.textContent('#channelLabel'),'| img in popup:',await pop.$$eval('img',a=>a.length));
await p.evaluate(A=>{ch=A;nm='British Talks'},A);await wait(1600);assert.equal(await pop.$eval('#preset',e=>e.value),'strong');
// update and delete a preset
await pop.click('#channelOn');await set('t',20);assert(await pop.isVisible('#update'));await pop.click('#update');await wait(150);s=await get();assert.equal(s.presets[0].values.t,20);assert.deepEqual(s.channels,{});
await pop.click('#remove');await wait(150);s=await get();assert.equal(s.presets.length,0);assert.equal(s.profile.values.t,20);
// player button
assert.equal(await p.$$eval('.hushphonia-button',a=>a.length),1);await p.click('.hushphonia-button');await wait(200);s=await get();assert.equal(s.enabled,false);assert.equal(await badge('https://www.youtube.com/a'),'off');assert.equal(await p.evaluate(()=>v.paused),false);
console.log(await p.getAttribute('.hushphonia-button','title'),'| canvas stays when off:',await p.$$eval('canvas',a=>a.length));
await p.click('.hushphonia-button');await wait(300);
// sync checkbox
assert.equal(await pop.isChecked('#sync'),true);assert.equal(await p.$$eval('canvas',a=>a.length),1);await pop.click('#sync');await wait(300);assert.equal(await p.$$eval('canvas',a=>a.length),0);await pop.click('#sync');await wait(500);assert.equal(await p.$$eval('canvas',a=>a.length),1);
// settings from version 1
await sw.evaluate(async()=>{await chrome.storage.local.clear();await chrome.storage.local.set({p:40,t:70,s:65,lip:85,enabled:true})});await pop.reload();await wait(600);assert.equal(await pop.inputValue('#p'),'40');
console.log('ALL OK');process.exit();
