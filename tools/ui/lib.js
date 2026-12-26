// helpers shared by the asset painters (runs in the browser)
let S=7;const R=()=>{S=(S*16807)%2147483647;return S/2147483647},rr=(a,b)=>a+(b-a)*R();
const mk=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d')]};
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const mix=(a,b,t)=>{a=hex(a);b=hex(b);return'#'+a.map((v,i)=>Math.round(v+(b[i]-v)*t).toString(16).padStart(2,'0')).join('')};
