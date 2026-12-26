const out={};S=41;
const blob=(x,cx,cy,r,k,n=7)=>{x.fillStyle=k;x.beginPath();for(let i=0;i<=n;i++){const a=i/n*6.283,q=r*rr(.82,1.14);i?x.quadraticCurveTo(cx+Math.cos(a-3.14/n)*q*1.15,cy+Math.sin(a-3.14/n)*q*1.15,cx+Math.cos(a)*q,cy+Math.sin(a)*q):x.moveTo(cx+q,cy)}x.fill()};
{const W=1920,H=1080,[c,x]=mk(W,H),SX=1500,SY=300;
 let g=x.createLinearGradient(0,0,0,470);g.addColorStop(0,'#5f9fbd');g.addColorStop(.45,'#a9cdc9');g.addColorStop(.8,'#f6dfa6');g.addColorStop(1,'#fbd18a');x.fillStyle=g;x.fillRect(0,0,W,H);
 g=x.createRadialGradient(SX,SY,10,SX,SY,820);g.addColorStop(0,'rgba(255,248,214,1)');g.addColorStop(.09,'rgba(255,238,180,.85)');g.addColorStop(.4,'rgba(255,214,130,.35)');g.addColorStop(1,'rgba(255,200,120,0)');x.fillStyle=g;x.fillRect(0,0,W,700);
 // clouds: flat-based heaps lit from the sun side
 const cloud=(cx,cy,s)=>{for(let l=0;l<4;l++)for(let i=0;i<150;i++){const t=rr(-1,1),h=(1-t*t)*(.5+.5*Math.sin(t*5+cx)**2),u=Math.pow(R(),1.3)*h,px=cx+t*s*1.9+l*s*.05,py=cy-u*s*.62-l*s*.035,r=s*rr(.05,.16)*(1-l*.13);x.globalAlpha=[.22,.28,.32,.4][l];x.fillStyle=['#8fa9b4','#e2c9a8','#fbe6c2','#fffaf0'][l];x.beginPath();x.ellipse(px,py,r*1.7,r*.8,0,0,7);x.fill()}x.globalAlpha=1};
 cloud(330,170,120);cloud(820,110,86);cloud(1130,235,64);cloud(620,280,58);cloud(1790,150,95);cloud(60,300,60);
 // hills, far to near
 const ridge=(base,amp,f,ph,k0,k1)=>{const y=i=>base-amp*(.5+.5*Math.sin(i*f+ph))-amp*.35*Math.sin(i*f*2.7+ph*2)-amp*.1*Math.sin(i*f*7+ph);const q=x.createLinearGradient(0,base-amp*1.3,0,base+140);q.addColorStop(0,k0);q.addColorStop(1,k1);x.fillStyle=q;x.beginPath();x.moveTo(0,H);for(let i=0;i<=W;i+=6)x.lineTo(i,y(i));x.lineTo(W,H);x.fill();return y};
 const haze=(y,h,a)=>{const q=x.createLinearGradient(0,y-h,0,y+h);q.addColorStop(0,'rgba(255,224,160,0)');q.addColorStop(.5,`rgba(255,226,166,${a})`);q.addColorStop(1,'rgba(255,224,160,0)');x.fillStyle=q;x.fillRect(0,y-h,W,2*h)};
 ridge(430,110,.0034,.6,'#8fb0b4','#c9cda6');haze(430,50,.6);ridge(470,72,.0051,2.4,'#7f9f8c','#c6c587');haze(478,40,.5);
 const y3=ridge(520,44,.0043,4.1,'#7d9a5c','#b5b45a');
 // tree masses
 const tree=(cx,cy,s,far)=>{x.globalAlpha=1;x.fillStyle=far?'#6a6440':'#5a3d24';const w=s*.045;x.beginPath();x.moveTo(cx-w*1.9,cy);x.quadraticCurveTo(cx-w*.8,cy-s*.2,cx-w*.7,cy-s*.6);x.lineTo(cx+w*.7,cy-s*.6);x.quadraticCurveTo(cx+w*.9,cy-s*.2,cx+w*2.1,cy);x.fill();
  if(!far){x.fillStyle='rgba(240,180,100,.55)';x.beginPath();x.moveTo(cx+w*.2,cy-s*.05);x.lineTo(cx+w*.3,cy-s*.5);x.lineTo(cx+w*.7,cy-s*.5);x.quadraticCurveTo(cx+w*.9,cy-s*.2,cx+w*1.7,cy);x.fill()}
  const K=far?['#5d7f56','#7f9853','#b3b55e']:['#24483a','#35603a','#567c37','#86993a','#c0b548','#e8d06a'];const L=[];for(let i=0;i<9;i++)L.push([rr(-.3,.3)*s,-s*rr(.5,.98),s*rr(.13,.2)]);L.push([0,-s*.72,s*.26]);
  for(let l=0;l<K.length;l++)for(const[dx,dy,r]of L){const n=far?5:46;for(let i=0;i<n;i++){const a=rr(0,6.3),d=Math.sqrt(R())*r*(1-l*.09),off=l/(K.length)*r*.55;x.fillStyle=K[l];const px=cx+dx+Math.cos(a)*d+off,py=cy+dy+Math.sin(a)*d-off;if(far)blob(x,px,py,s*rr(.05,.1),K[l]);else{if(l>2&&R()<.35+l*.05)continue;x.beginPath();x.ellipse(px,py,s*rr(.018,.034),s*rr(.011,.02),rr(-.9,.5),0,7);x.fill()}}}};
 const fir=(cx,cy,s,K)=>{for(let k=0;k<2;k++){x.fillStyle=K[k];for(let j=0;j<6;j++){const w=s*(.07+.05*j)*(k?.6:1),t=cy-s+j*s*.155,o=k?s*.03:0;x.beginPath();x.moveTo(cx+o*.4,t);x.quadraticCurveTo(cx+w*.5+o,t+s*.16,cx+w+o,t+s*.23);x.quadraticCurveTo(cx,t+s*.19,cx-w+o*2.6,t+s*.23);x.quadraticCurveTo(cx-w*.5+o,t+s*.16,cx+o*.4,t);x.fill()}}};
 for(let i=0;i<70;i++){const px=rr(0,W);if(px>1000&&px<1330)continue;R()<.55?fir(px,y3(px)+6,rr(38,72),['#4e7258','#83985a']):tree(px,y3(px)+8,rr(34,58),1)}
 haze(530,46,.45);
 // village: turf and thatch longhouses with bowed roofs
 const house=(cx,cy,s,fl)=>{x.save();x.translate(cx,cy);x.scale(fl?-s:s,s);x.fillStyle='rgba(70,70,20,.35)';x.beginPath();x.ellipse(-20,4,120,9,0,0,7);x.fill();
  x.fillStyle='#7a5433';x.fillRect(-88,-36,150,38);x.fillStyle='#b98249';x.beginPath();x.moveTo(62,2);x.lineTo(62,-36);x.lineTo(82,-74);x.lineTo(102,-34);x.lineTo(102,2);x.fill();
  for(let i=0;i<15;i++){x.fillStyle=i%2?'rgba(50,28,12,.35)':'rgba(255,220,160,.12)';x.fillRect(-88+i*10,-36,3,38)}for(let i=0;i<4;i++){x.fillStyle='rgba(80,45,18,.3)';x.fillRect(68+i*9,-40,2,42)}
  x.fillStyle='#4a2c18';x.beginPath();x.roundRect(74,-26,16,28,[8,8,0,0]);x.fill();x.fillStyle='#ffd873';x.fillRect(-52,-24,12,10);x.fillRect(4,-24,12,10);
  x.fillStyle='#6d7a3a';x.beginPath();x.moveTo(-100,-28);x.quadraticCurveTo(-92,-62,-76,-84);x.quadraticCurveTo(0,-66,84,-86);x.quadraticCurveTo(66,-56,60,-28);x.quadraticCurveTo(-20,-24,-100,-28);x.fill();
  for(let i=0;i<150;i++){const u=R(),v=R(),X=-96+u*156+v*(10+u*8),Y=-30-v*46;x.strokeStyle=['#8d9a44','#b3ae52','#55652f','#d9c565'][i%4];x.lineWidth=1.6;x.beginPath();x.moveTo(X,Y);x.lineTo(X-3,Y+8);x.stroke()}
  x.strokeStyle='#5c3a1e';x.lineWidth=6;x.lineCap='round';x.beginPath();x.moveTo(-84,-88);x.quadraticCurveTo(0,-68,92,-92);x.stroke();x.strokeStyle='#f0c67c';x.lineWidth=1.6;x.beginPath();x.moveTo(-82,-90);x.quadraticCurveTo(0,-71,92,-94);x.stroke();x.restore()};
 house(1090,512,.62,1);house(1235,520,.72);house(1165,548,.95);
 for(let k=0;k<3;k++)for(let i=0;i<14;i++){x.fillStyle=`rgba(255,250,235,${.16-i*.011})`;blob(x,[1080,1240,1150][k]+i*4+Math.sin(i+k)*4,[455,455,460][k]-i*11,4+i*1.5,x.fillStyle)}
 // ploughed field strips
 for(let j=0;j<5;j++){x.strokeStyle=j%2?'#8b6b3a':'#a8894a';x.lineWidth=6;x.beginPath();x.moveTo(700,560+j*8);x.quadraticCurveTo(850,548+j*8,1010,552+j*9);x.stroke()}
 // meadow body with light bands, then blades front to back
 const y4=i=>590+26*Math.sin(i*.0028+1)+9*Math.sin(i*.009);g=x.createLinearGradient(0,560,0,H);g.addColorStop(0,'#cdbb4e');g.addColorStop(.35,'#d3a83a');g.addColorStop(1,'#7f7a2a');x.fillStyle=g;x.beginPath();x.moveTo(0,H);for(let i=0;i<=W;i+=8)x.lineTo(i,y4(i));x.lineTo(W,H);x.fill();
 const cols=[['#8b8b31','#b19a38','#d9b548','#f0d169','#ffeaa0'],['#5b6a2a','#8c8430','#c49a35','#e8bf52','#fbe08a']];
 for(let row=0;row<150;row++){const v=row/149,yy=600+Math.pow(v,1.45)*500,hh=9+v*v*105;const n=Math.round(520-v*330);for(let i=0;i<n;i++){const px=rr(-20,W+20),py=yy+rr(-4,4)-(1-v)*(600-y4(px));const wv=Math.sin(px*.006+yy*.021)+.6*Math.sin(px*.013-yy*.03),sun=Math.max(0,1-Math.abs(px-SX)/1300);let q=Math.max(0,Math.min(4,Math.round(1.5+wv*1.05+sun*1.2+rr(-1,1)-v*.9)));const h=hh*rr(.6,1.15),l=h*(.35+.18*wv);x.strokeStyle=cols[v>.5?1:0][q];x.globalAlpha=rr(.65,1);x.lineWidth=.8+v*2.6;x.beginPath();x.moveTo(px,py+6);x.quadraticCurveTo(px+l*.15,py-h*.6,px+l,py-h);x.stroke();if(v>.42&&R()<.09){x.fillStyle='#fff0b4';x.beginPath();x.ellipse(px+l,py-h,1.2+v*2,3+v*6,.5,0,7);x.fill()}}
  if(row==52){x.globalAlpha=1;tree(250,700,300);tree(70,690,230);fir(480,668,210,['#2f5140','#6f8440']);fir(560,656,150,['#34574a','#7b8d48']);tree(1840,668,240)}
  if(row==96){// nest with egg, the thing the prompt points at
   x.globalAlpha=1;const nx=1180,ny=800;x.fillStyle='rgba(50,45,10,.4)';x.beginPath();x.ellipse(nx-14,ny+30,120,26,0,0,7);x.fill();for(let i=0;i<230;i++){const a=rr(0,6.3),rx=rr(56,92);x.strokeStyle=['#6b4a22','#a67a38','#d6ab58','#43300f'][i%4];x.lineWidth=rr(2,4.5);x.beginPath();x.ellipse(nx+rr(-4,4),ny+rr(-6,14),rx,rx*.33,rr(-.1,.1),a,a+rr(.3,.8));x.stroke()}
   x.save();x.translate(nx,ny-34);x.rotate(.1);const e=x.createRadialGradient(20,-28,6,0,0,74);e.addColorStop(0,'#ffe9cf');e.addColorStop(.3,'#ef8b6a');e.addColorStop(1,'#9c3b34');x.fillStyle=e;x.beginPath();x.moveTo(0,-62);x.bezierCurveTo(34,-62,48,-6,46,14);x.bezierCurveTo(42,58,-42,58,-46,14);x.bezierCurveTo(-48,-6,-34,-62,0,-62);x.fill();x.save();x.clip();for(let i=0;i<9;i++){x.fillStyle='rgba(247,190,70,.9)';blob(x,rr(-38,36),rr(-46,38),rr(4,9),'rgba(247,196,84,.9)')}x.restore();x.restore();
   for(let i=0;i<80;i++){const a=rr(.15,3);x.strokeStyle=['#d6ab58','#8a6229','#f0cd7c'][i%3];x.lineWidth=rr(2,4);x.beginPath();x.ellipse(nx+rr(-4,4),ny+rr(2,14),rr(66,94),rr(20,32),0,a,a+rr(.2,.5));x.stroke()}}
 }x.globalAlpha=1;
 for(let i=0;i<150;i++){const v=R(),px=rr(0,W),py=720+v*v*340,s=2.5+v*5;if(Math.abs(px-1180)<110&&py<850)continue;x.fillStyle=['#fff6de','#d4553d','#6f8fb6'][i%3];for(let k=0;k<5;k++){x.beginPath();x.ellipse(px+Math.cos(k*1.257)*s,py+Math.sin(k*1.257)*s*.7,s*.75,s*.5,k*1.257,0,7);x.fill()}x.fillStyle='#f2bf45';x.beginPath();x.arc(px,py,s*.45,0,7);x.fill()}
 g=x.createRadialGradient(SX,SY+100,50,SX,SY+100,1000);g.addColorStop(0,'rgba(255,226,150,.3)');g.addColorStop(1,'rgba(255,220,140,0)');x.fillStyle=g;x.fillRect(0,0,W,H);
 out['bg-meadow']=c}
{const W=1920,H=1080,[c,x]=mk(W,H);S=99;x.fillStyle='#7d9440';x.fillRect(0,0,W,H);
 for(let i=0;i<260;i++)blob(x,rr(0,W),rr(0,H),rr(50,170),['rgba(180,170,70,.16)','rgba(74,110,50,.18)','rgba(212,184,80,.14)'][i%3],9);
 for(let i=0;i<30000;i++){const a=rr(0,W),b=rr(0,H),w=Math.sin(a*.005+b*.004)+Math.sin(b*.011);x.strokeStyle=w>.5?['#a5ac50','#c2b85a','#8fa045'][i%3]:['#6d8a3b','#5b7a37','#88993f'][i%3];x.globalAlpha=.6;x.lineWidth=2.2;x.beginPath();x.moveTo(a,b);x.quadraticCurveTo(a+4,b-7,a+10,b-12);x.stroke()}x.globalAlpha=1;
 // rocks, flowers and long evening shadow around the mat
 for(let i=0;i<46;i++){const e=R()<.5,px=e?rr(0,470):rr(1450,W),py=rr(90,1040),s=rr(10,34);x.fillStyle='rgba(38,54,20,.4)';x.beginPath();x.ellipse(px-s*.5,py+s*.45,s*1.35,s*.7,.3,0,7);x.fill();blob(x,px,py,s,'#7f8272',8);blob(x,px+s*.16,py-s*.18,s*.72,'#aaa88e',8);blob(x,px+s*.3,py-s*.32,s*.36,'#d6cda6',7)}
 for(let i=0;i<240;i++){const px=rr(0,W),py=rr(0,H),s=rr(3,5.5);x.fillStyle=['#fff6de','#e9b945','#d86a4e'][i%3];for(let k=0;k<5;k++){x.beginPath();x.arc(px+Math.cos(k*1.257)*s,py+Math.sin(k*1.257)*s,s*.62,0,7);x.fill()}x.fillStyle='#8a5a22';x.beginPath();x.arc(px,py,s*.4,0,7);x.fill()}
 let g=x.createLinearGradient(W,0,0,H);g.addColorStop(0,'rgba(255,220,130,.38)');g.addColorStop(.5,'rgba(255,220,130,0)');g.addColorStop(1,'rgba(16,40,44,.42)');x.fillStyle=g;x.fillRect(0,0,W,H);out['bg-field']=c}
