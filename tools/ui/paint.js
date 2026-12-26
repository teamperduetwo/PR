const out={};
/* ---------- woven bands: every cell is one slanted stitch ---------- */
const PAL={'.':'#efe3c6',r:'#b5402f',y:'#eab73d',b:'#2f6c86',d:'#1b2f3a',g:'#6d9440'};
const MOTIF={
 furrow:['rrrrrrrrrrrr','.rr..rr..rr.','..rr..rr..rr','r..rr..rr..r'.slice(0,12),'..rr..rr..rr','.rr..rr..rr.','rrrrrrrrrrrr'],
 wing:['dddddddddddddddd','byybbbbbbbbbbyyb','bbyybbbyybbbyybb','bbbyybyyyybyybbb','bbbbyyyrryyybbbb','bbbyybyyyybyybbb','bbyybbbyybbbyybb','byybbbbbbbbbbyyb','dddddddddddddddd'],
 barley:['rrrrrrrrrr','r....y...r'.replace(/r/g,'r'),'..y.yyy.y.','.yyy.y.yyy','..y.yyy.y.','r....y...r','rrrrrrrrrr']};
function band(m,cell,muted){const rows=MOTIF[m],W=rows[0].length*cell,H=rows.length*cell,[c,x]=mk(W,H);
 x.fillStyle=muted?'#14242d':'#5b2a20';if(m=='wing')x.fillStyle='#122530';x.fillRect(0,0,W,H);
 rows.forEach((r,j)=>[...r].forEach((k,i)=>{for(const o of[-W,0,W]){let col=PAL[k];if(muted)col=mix(col,'#1d333f',.86);
  const cx=(i+.5)*cell+o,cy=(j+.5)*cell,s=(j<rows.length/2)?1:-1;x.save();x.translate(cx,cy);x.rotate(s*.62);
  x.fillStyle=mix(col,'#1a1410',.34);x.beginPath();x.ellipse(0,cell*.07,cell*.62,cell*.37,0,0,7);x.fill();
  x.fillStyle=col;x.beginPath();x.ellipse(0,-cell*.03,cell*.58,cell*.31,0,0,7);x.fill();
  x.strokeStyle=mix(col,'#ffffff',muted?.06:.34);x.lineWidth=cell*.07;x.beginPath();x.moveTo(-cell*.38,-cell*.12);x.lineTo(cell*.34,-cell*.15);x.stroke();
  x.strokeStyle=mix(col,'#1a1410',.25);x.lineWidth=cell*.045;x.beginPath();x.moveTo(-cell*.4,cell*.05);x.lineTo(cell*.42,cell*.03);x.stroke();
  x.restore()}}));return c}
for(const m in MOTIF){out['band-'+m]=band(m,16);out['band-'+m+'-bare']=band(m,16,1)}
/* ---------- wound yarn, tileable; grey-scaled per dye ---------- */
function yarn(col){const W=48,H=64,[c,x]=mk(W,H);x.fillStyle=mix(col,'#120d0a',.42);x.fillRect(0,0,W,H);
 for(let i=-4;i<8;i++){const p=i*12;for(const[w,k,o]of[[10.6,mix(col,'#120d0a',.2),0],[8,col,-.6],[3,mix(col,'#fff3d0',.36),-2.2]]){x.strokeStyle=k;x.lineWidth=w;x.beginPath();x.moveTo(p+o,-4);x.bezierCurveTo(p+o+3,20,p+o+9,44,p+o+12,68);x.stroke()}
  x.lineWidth=1;x.strokeStyle=mix(col,'#120d0a',.35);for(let y=-2;y<66;y+=6.4){const t=(y+4)/72,b=p+12*t;x.globalAlpha=.55;x.beginPath();x.moveTo(b-4.5,y+4);x.lineTo(b+4,y);x.stroke()}x.globalAlpha=1}
 const g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,'rgba(255,245,215,.30)');g.addColorStop(.28,'rgba(255,245,215,.04)');g.addColorStop(.62,'rgba(20,10,5,0)');g.addColorStop(1,'rgba(20,10,5,.42)');x.fillStyle=g;x.fillRect(0,0,W,H);return c}
for(const[n,k]of Object.entries({madder:'#cf4a35',weld:'#efbe45',woad:'#3f8bab',leaf:'#7fa83f',lichen:'#96619b'}))out['yarn-'+n]=yarn(k);
/* ---------- cloth tiles, transparent, laid over any dye ---------- */
function cloth(kind){const N=128,[c,x]=mk(N,N);
 if(kind=='twill')for(let j=0;j<N;j+=4)for(let i=0;i<N;i+=8){const o=(j*1)%8;x.fillStyle=`rgba(255,240,210,${.03+R()*.05})`;x.fillRect((i+o)%N,j,5,2);x.fillStyle=`rgba(0,0,0,${.05+R()*.08})`;x.fillRect((i+o+4)%N,j+2,5,2)}
 else for(let j=0;j<N;j+=4)for(let i=0;i<N;i+=4){const u=((i+j)/4)%2;x.fillStyle=u?`rgba(255,255,255,${.12+R()*.2})`:`rgba(122,84,38,${.03+R()*.075})`;x.fillRect(i,j,u?4:3,u?3:4)}
 for(let i=0;i<70;i++){x.strokeStyle=kind=='twill'?`rgba(255,240,215,${R()*.12})`:`rgba(110,75,30,${R()*.1})`;x.lineWidth=.8;const a=rr(8,120),b=rr(8,120);x.beginPath();x.moveTo(a,b);x.quadraticCurveTo(a+rr(-6,6),b+rr(-6,6),a+rr(-8,8),b+rr(-8,8));x.stroke()}
 return c}
out['cloth-wool']=cloth('twill');out['cloth-linen']=cloth('linen');
/* ---------- 9-slice panels, 192 px, slice 64 ---------- */
function rrect(x,a,b,w,h,r){x.beginPath();x.roundRect(a,b,w,h,r)}
function stitch(x,ax,ay,bx,by,col,w){const d=(dx,dy,k,l)=>{x.strokeStyle=k;x.lineWidth=l;x.lineCap='round';x.beginPath();x.moveTo(ax+dx,ay+dy);x.lineTo(bx+dx,by+dy);x.stroke()};d(1,2.4,'rgba(10,8,6,.5)',w);d(0,0,mix(col,'#2a1608',.28),w);d(-.5,-.8,col,w*.62);d(-.8,-1.3,mix(col,'#ffffff',.45),w*.2)}
function panel(o){const N=192,[c,x]=mk(N,N),m=14;
 x.save();x.shadowColor='rgba(12,14,12,.5)';x.shadowBlur=10;x.shadowOffsetY=5;x.fillStyle=o.lip;rrect(x,m,m,N-2*m,N-2*m,22);x.fill();x.restore();
 x.fillStyle=o.lip;rrect(x,m,m+3,N-2*m,N-2*m-1,22);x.fill();
 x.fillStyle=o.hem;rrect(x,m,m,N-2*m,N-2*m-4,22);x.fill();
 x.strokeStyle=o.hi;x.lineWidth=2;rrect(x,m+1.5,m+1.5,N-2*m-3,N-2*m-7,20.5);x.stroke();
 x.fillStyle=o.dent;rrect(x,m+9,m+9,N-2*m-18,N-2*m-22,14);x.fill();
 x.fillStyle=o.face;rrect(x,m+10.5,m+11.5,N-2*m-21,N-2*m-25,13);x.fill();
 for(const[sx,sy]of[[0,0],[1,0],[0,1],[1,1]]){x.save();x.translate(sx?N:0,sy?N-4:0);x.scale(sx?-1:1,sy?-1:1);
  for(const[a,b,e,f]of[[19,48,31,46],[21,33,33,37],[33,21,37,33],[48,19,46,31]])stitch(x,a,b,e,f,o.th,4.6);x.restore()}
 return c}
out['panel-wool']=panel({lip:'#0d1a21',hem:'#2c4a58',hi:'rgba(190,220,225,.28)',dent:'#13242d',face:'#203743',th:'#eab73d'});
out['panel-linen']=panel({lip:'#8d6f45',hem:'#e2cfa6',hi:'rgba(255,255,255,.75)',dent:'#bfa577',face:'#f6ecd6',th:'#b5402f'});
out['panel-madder']=panel({lip:'#4c1610',hem:'#c1503b',hi:'rgba(255,220,200,.35)',dent:'#6d2419',face:'#9c3526',th:'#efe3c6'});
/* ---------- toggle buttons: blunt carved ends, 9-slice horizontally ---------- */
function toggle(col,st){const W=200,H=88,[c,x]=mk(W,H),down=st=='down'?6:0,up=st=='hover'?2:0;
 const sh=(dy,ins)=>{const a=5+ins,b=W-5-ins,t=6+ins+dy,q=74-ins+dy,mid=(t+q)/2,k=22-ins*.4;x.beginPath();x.moveTo(a+k,t);x.lineTo(b-k,t);x.quadraticCurveTo(b-k*.55,t,b-k*.4,t+6);x.lineTo(b-1,mid-6);x.quadraticCurveTo(b+1.5,mid,b-1,mid+6);x.lineTo(b-k*.4,q-6);x.quadraticCurveTo(b-k*.55,q,b-k,q);x.lineTo(a+k,q);x.quadraticCurveTo(a+k*.55,q,a+k*.4,q-6);x.lineTo(a+1,mid+6);x.quadraticCurveTo(a-1.5,mid,a+1,mid-6);x.lineTo(a+k*.4,t+6);x.quadraticCurveTo(a+k*.55,t,a+k,t);x.closePath()};
 if(st=='focus'){x.lineJoin='round';sh(2,-1);x.lineWidth=7;x.strokeStyle='#10202a';x.stroke();x.lineWidth=3.6;x.strokeStyle='#fff6dc';x.stroke();return c}
 const dk='#1a0f08';x.save();x.shadowColor='rgba(10,8,5,.5)';x.shadowBlur=5;x.shadowOffsetY=3;x.fillStyle=mix(col,dk,.62);sh(7,0);x.fill();x.restore();
 x.fillStyle=mix(col,dk,.46);sh(6,.8);x.fill();
 const f=st=='hover'?mix(col,'#fff4d2',.2):st=='down'?mix(col,dk,.1):col,y=down-up;
 x.fillStyle=mix(f,dk,.3);sh(y,0);x.fill();
 const g=x.createLinearGradient(0,6+y,0,74+y);g.addColorStop(0,mix(f,'#fff6dc',.42));g.addColorStop(.16,mix(f,'#fff6dc',.14));g.addColorStop(.6,f);g.addColorStop(1,mix(f,dk,.16));x.fillStyle=g;sh(y,1.8);x.fill();
 x.save();sh(y,1.8);x.clip();x.strokeStyle='rgba(255,250,230,.55)';x.lineWidth=2.4;sh(y+1.4,2.6);x.stroke();x.restore();
 return c}
for(const[n,k]of Object.entries({weld:'#edb93c',woad:'#3a7a96',madder:'#bd4632',linen:'#e6d6b2'}))for(const s of['up','hover','down'])out[`btn-${n}-${s}`]=toggle(k,s);
out['btn-off']=toggle('#8b8b80','down');out['btn-focus']=toggle('#fff','focus');
/* ---------- ash-wood ring for portraits ---------- */
{const N=320,[c,x]=mk(N,N),C=N/2;const ring=(r,w,k)=>{x.strokeStyle=k;x.lineWidth=w;x.beginPath();x.arc(C,C,r,0,7);x.stroke()};
 x.save();x.shadowColor='rgba(0,0,0,.5)';x.shadowBlur=9;x.shadowOffsetY=5;ring(138,24,'#6b4526');x.restore();ring(138,24,'#6b4526');ring(139,18,'#a87545');
 for(let i=0;i<90;i++){const a=rr(0,6.3),l=rr(.12,.7);x.strokeStyle=R()<.5?'rgba(70,40,16,.35)':'rgba(250,215,160,.3)';x.lineWidth=rr(.7,1.7);x.beginPath();x.arc(C,C,rr(131,147),a,a+l);x.stroke()}
 const g=x.createLinearGradient(60,20,240,310);g.addColorStop(0,'rgba(255,236,196,.6)');g.addColorStop(.45,'rgba(255,236,196,0)');g.addColorStop(1,'rgba(40,18,5,.5)');ring(138,23,g);ring(127,2,'#4a2c14');out.ring=c}
