// Naturalness: mean |dB change| per band on sounds that should NOT be softened,
// and peak reduction on the sounds that should. Lower colouring is better.
import fs from 'fs';import {load,up} from './lib.mjs';
const mod=await import(process.env.DSP||'../extension/dsp.js');const {SpeechSoftener,LATENCY}=mod;
const cfg=process.argv[2]?JSON.parse(process.argv[2]):{};const R=process.env.TIMIT;
const files=[];for(const d of fs.readdirSync(R))if(fs.statSync(R+'/'+d).isDirectory())for(const f of fs.readdirSync(R+'/'+d))if(f.endsWith('.wav'))files.push(R+'/'+d+'/'+f);
const H=+(process.env.HALF||0);
const E=[100,200,300,400,510,630,770,920,1080,1270,1480,1720,2000,2320,2700,3150,3700,4400,5300,6400,7700];
const N=1024,win=Float64Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/N));
const cs=Float64Array.from({length:N},(_,i)=>Math.cos(2*Math.PI*i/N)),sn=Float64Array.from({length:N},(_,i)=>Math.sin(2*Math.PI*i/N));
function fft(re,im){for(let i=1,j=0;i<N;i++){let b=N>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}}for(let s=2;s<=N;s<<=1)for(let i=0;i<N;i+=s)for(let k=0;k<s/2;k++){const c=cs[k*N/s],d=-sn[k*N/s],a=i+k,b=a+s/2,tr=re[b]*c-im[b]*d,ti=re[b]*d+im[b]*c;re[b]=re[a]-tr;im[b]=im[a]-ti;re[a]+=tr;im[a]+=ti}}
function bands(x,y,p){const re=new Float64Array(N),im=new Float64Array(N);for(let i=0;i<N;i++){re[i]=(x[p+i]||0)*win[i];im[i]=(y[p+i]||0)*win[i]}fft(re,im);const X=[],Y=[];for(let b=0;b<E.length-1;b++){let ex=0,ey=0;for(let k=Math.ceil(E[b]*N/48000);k<E[b+1]*N/48000;k++){const m=N-k;ex+=((re[k]+re[m])**2+(im[k]-im[m])**2)/4;ey+=((im[k]+im[m])**2+(re[m]-re[k])**2)/4}X.push(10*Math.log10(ex+1e-9));Y.push(10*Math.log10(ey+1e-9))}return[X,Y]}
const cls=p=>'iy ih eh ey ae aa aw ay ah ao oy ow uh uw ux er ax ix axr'.split(' ').includes(p)?'vowels':'l r w y m n ng nx dx el en em'.split(' ').includes(p)?'l/r/m/n':'f th v dh hh hv'.split(' ').includes(p)?'f/th/v/h':'s z sh zh'.split(' ').includes(p)?'S':'ptkbdg'.includes(p)&&p.length==1?p.toUpperCase():null;
const L={},K={};
for(const f of files.filter((_,i)=>i%4===H)){const x=up(load(f));for(let i=0;i<x.length;i++)x[i]*=4;const n=x.length,a=new Float32Array(2*n+LATENCY+128),o=new Float32Array(a.length),q=new Float32Array(a.length);a.set(x);a.set(x,n);new SpeechSoftener(cfg).process(a,a,o,q);const y=o.subarray(n+LATENCY,2*n+LATENCY);
const ph=fs.readFileSync(f.replace('.wav','.phn'),'utf8').trim().split('\n').map(l=>l.split(' '));
let pk=-99;const fr=[];for(let p=0;p+N<n;p+=480){const [X,Y]=bands(x,y,p);const m=Math.max(...X);pk=Math.max(pk,m);const t=(p+N/2)/3;fr.push([t,X,Y,m])}
for(const [t,X,Y,m] of fr){const q=ph.find(([a,b])=>t>=+a&&t<+b);const c=q&&cls(q[2]);if(!c||m<pk-45)continue;let s=0,w=0;for(let b=0;b<X.length;b++)if(X[b]>m-35&&X[b]>pk-55){s+=Math.abs(Math.max(-40,Y[b]-X[b]));w++}if(w)(L[c]??=[]).push(s/w)}
for(const [a,b,p] of ph){const c=cls(p);if(!c||c.length>1)continue;let mx=0,my=0;for(let i=a*3;i+96<b*3;i+=96){let ex=0,ey=0,hx=0,hy=0;for(let k=i+1;k<i+96;k++){ex+=(x[k]-x[k-1])**2;ey+=(y[k]-y[k-1])**2}mx=Math.max(mx,ex);my=Math.max(my,ey)}if(mx>1e-7)(K[c]??=[]).push(10*Math.log10((my+1e-12)/mx))}}
const med=a=>a.sort((x,y)=>x-y)[a.length>>1].toFixed(1),mean=a=>(a.reduce((x,y)=>x+y)/a.length).toFixed(1);
console.log((process.env.TAG||'')+' colouring (mean dB):',Object.entries(L).filter(([k])=>k.length>1).map(([k,v])=>k+' '+mean(v)).join('  '),'| peak reduction:',Object.entries(K).map(([k,v])=>k+' '+med(v)).join('  '));
