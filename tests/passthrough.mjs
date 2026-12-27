import {SpeechSoftener,LATENCY} from '../extension/dsp.js';
const n=96000,l=new Float32Array(n),r=new Float32Array(n);for(let i=0;i<n;i++){l[i]=Math.random()-.5;r[i]=Math.sin(i*.05)*.3}
const d=new SpeechSoftener({enabled:false}),a=new Float32Array(n),b=new Float32Array(n);
for(let i=0;i<n;i+=128)d.process(l.subarray(i,i+128),r.subarray(i,i+128),a.subarray(i,i+128),b.subarray(i,i+128));
for(const L of [LATENCY-HOPt(),LATENCY,LATENCY+64,LATENCY-1]){let e=0;for(let i=9000;i<n-9000;i++)e=Math.max(e,Math.abs(a[i+L]-l[i]),Math.abs(b[i+L]-r[i]));console.log(L,e)}
function HOPt(){return 64}
