import fs from 'fs';
export function load(f){const b=fs.readFileSync(f);const at=b.indexOf('data',12,'latin1')+8;const n=(b.length-at)>>1;const x=new Float32Array(n);for(let i=0;i<n;i++)x[i]=b.readInt16LE(at+2*i)/32768;return x}
// windowed-sinc x3
const H=[];for(let i=-48;i<=48;i++){const s=i?Math.sin(Math.PI*i/3)/(Math.PI*i/3):1;H.push(s*(.5+.5*Math.cos(Math.PI*i/49)))}
export function up(x){const y=new Float32Array(x.length*3);for(let i=0;i<y.length;i++){let s=0;for(let k=-48;k<=48;k++){const j=i-k;if(j%3===0&&j>=0&&j/3<x.length)s+=x[j/3]*H[k+48]}y[i]=s}return y}
