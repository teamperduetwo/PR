/* Loom icons and felt dragon portraits. Original drawings for Project R.
   icon('egg') and portrait('marigale') return inline SVG strings.
   Icon colors come from CSS: --i (main), --i2 (accent), --is (shade). */
const A='fill="var(--i,#f6ecd6)"',B='fill="var(--i2,#eab73d)"',C='fill="var(--is,rgba(20,14,8,.32))"';
const st=(w,v='--i,#f6ecd6')=>`fill="none" stroke="var(${v})" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
const I={
 dragon:`<path ${B} d="M21 16C22 9 29 4 41 3c-1 8-5 13-11 17zM31 22c4-3 9-4 14-3-2 6-6 9-12 10z"/><path ${A} d="M5 27c3-7 9-12 17-13 9-1 14 5 14 13 0 7-2 13-6 18H17c3-4 3-7 0-9l-8 1c-5-1-6-6-4-10z"/><path ${C} d="M34 19c3 9 1 19-4 26H17c2-2 3-4 2-6 10-2 15-9 15-20z"/><circle fill="#1b2f3a" cx="21" cy="23" r="3.2"/><path ${st(2.4,'--is,#0006')} d="M7 32l10-1"/>`,
 egg:`<path ${A} d="M24 5c9 0 15 13 15 22 0 10-6 16-15 16S9 37 9 27C9 18 15 5 24 5z"/><path ${C} d="M37 19c1 3 2 6 2 8 0 10-6 16-15 16-6 0-10-2-13-7 14 5 26-3 26-17z"/><path ${B} d="M10 21l7 5 7-6 7 6 7-5 1 6-8 6-7-6-7 6-8-6z"/>`,
 satchel:`<path ${st(4)} d="M14 18C14 4 34 4 34 18"/><path ${A} d="M8 17h32l3 20c0 4-3 6-7 6H12c-4 0-7-2-7-6z"/><path ${C} d="M5 36l1-5c10 7 26 7 36 0l1 5c0 5-3 7-7 7H12c-4 0-7-2-7-7z"/><path ${B} d="M8 17h32c0 9-5 14-16 14S8 26 8 17z"/><path ${A} d="M20 26h8v9l-4 3-4-3z"/>`,
 map:`<path ${A} d="M5 11l12-5 14 5 12-5v31l-12 5-14-5-12 5z"/><path ${C} d="M17 6l14 5v31l-14-5z"/><path ${st(3.4,'--i2,#eab73d')} stroke-dasharray="1 6" d="M10 31c6-1 6-9 13-9 6 0 6-6 9-8"/><path ${st(3.6,'--i2,#eab73d')} d="M33 11l6 6M39 11l-6 6"/>`,
 board:`<rect ${A} x="5" y="5" width="38" height="38" rx="6"/><path ${C} d="M5 5h13v13H5zM30 5h13v13H30zM18 18h12v12H18zM5 30h13v13H5zM30 30h13v13H30z"/><circle ${B} cx="24" cy="24" r="7.5"/><circle ${B} cx="11.500" cy="24" r="4.500"/><circle ${B} cx="36.500" cy="11.500" r="4.500"/>`,
 heart:`<path ${A} d="M24 43C9 32 4 25 4 17 4 9 10 5 15 5c4 0 7 2 9 6 2-4 5-6 9-6 5 0 11 4 11 12 0 8-5 15-20 26z"/><path ${C} d="M43 12c4 12-4 21-19 31C15 36 9 31 6 26c16 8 32 2 37-14z"/>`,
 bond:`<path ${st(6)} d="M10 8c0 14 28 18 28 32"/><path ${st(6,'--i2,#eab73d')} d="M38 8c0 14-28 18-28 32"/><path ${st(6)} d="M10 8c0 6 5 10 10 13"/><path ${st(4,'--i2,#eab73d')} d="M16 40h-9M41 40h-9"/>`,
 bead:`<circle ${A} cx="24" cy="24" r="19"/><path ${C} d="M42 18a19 19 0 0 1-34 16c14 7 30 2 34-16z"/><path ${B} d="M9 15c5 5 10 0 15 5s10 0 17 5l-1 8c-6-4-11 1-16-4s-11 0-17-4c-1-4 0-7 2-10z"/><circle fill="#1b2f3a" cx="24" cy="24" r="5.500"/><path fill="#fff" opacity=".75" d="M12 14c3-5 7-7 11-7-3 2-6 4-8 8z"/>`,
 call:`<path ${A} d="M5 9l8-4c3 13 12 19 28 16l3 16C22 43 7 32 5 9z"/><path ${C} d="M5 9l3-1c4 19 17 27 34 21l2 8C22 43 7 32 5 9z"/><path ${B} d="M35 21l7-1 3 18-7 1zM4 8l10-4 1 5-10 5z"/><path ${st(3.4,'--i2,#eab73d')} d="M28 12l3-6M37 13l5-6"/>`,
 hay:`<path ${B} d="M24 28C14 25 8 15 10 5c5 3 8 7 10 12 0-6 1-10 4-14 3 4 4 8 4 14 2-5 5-9 10-12 2 10-4 20-14 23z"/><path ${A} d="M17 25h14l6 19H11z"/><path ${C} d="M24 25h7l6 19H26z"/><path ${st(4.400,'--i3,#b5402f')} d="M15 29c6 3 12 3 18 0"/>`,
 brush:`<path ${A} d="M7 17c0-7 34-7 34 0l-2 9H9z"/><path ${C} d="M8 21h32l-1 5H9z"/><path ${st(4,'--i2,#eab73d')} d="M12 30v8M18 30v11M24 30v12M30 30v11M36 30v8"/>`,
 lantern:`<path ${st(3.6)} d="M16 12c0-10 16-10 16 0"/><path ${A} d="M12 12h24l3 6H9zM9 38h30l-2 6H11z"/><path ${B} d="M13 18h22v20H13z"/><path fill="#fff6d8" d="M24 21c5 6 5 8 5 10a5 5 0 0 1-10 0c0-3 3-5 5-10z"/><path ${st(3)} d="M13 18v20M35 18v20"/>`,
 guard:`<path ${A} d="M24 4c6 4 12 5 18 5 0 17-4 28-18 35C10 37 6 26 6 9c6 0 12-1 18-5z"/><path ${C} d="M24 4c6 4 12 5 18 5 0 17-4 28-18 35z"/><path ${B} d="M24 13l9 10-9 12-9-12z"/>`,
 strike:`<path ${A} d="M8 5c12 5 18 15 17 35l-4 4C20 28 16 17 8 5z"/><path ${B} d="M20 4c11 6 16 15 14 32l-3 5c-1-16-4-27-11-37z"/><path ${A} d="M32 5c8 5 11 12 10 24l-3 5c0-12-2-21-7-29z"/>`,
 mend:`<path ${A} d="M40 6c3 20-5 32-20 32-9 0-13-6-12-13C10 13 22 6 40 6z"/><path ${C} d="M40 6c3 20-5 32-20 32-4 0-7-1-9-3C22 32 33 22 40 6z"/><path ${st(3.8,'--i2,#eab73d')} d="M6 44c4-10 11-18 23-26M17 29l-1-9M23 24l10-1"/>`,
 lock:`<path ${st(5)} d="M15 22v-7c0-12 18-12 18 0v7"/><rect ${A} x="8" y="20" width="32" height="24" rx="6"/><path ${C} d="M8 34h32v4c0 4-2 6-6 6H14c-4 0-6-2-6-6z"/><path fill="#1b2f3a" d="M24 26a4 4 0 0 1 2 7l1 5h-6l1-5a4 4 0 0 1 2-7z"/>`,
 check:`<path ${st(8)} d="M9 26l10 10L39 12"/>`,
 close:`<path ${st(8)} d="M12 12l24 24M36 12L12 36"/>`,
 gift:`<path ${A} d="M7 21c4 2 30 2 34 0l-3 18c-1 4-27 4-28 0z"/><path ${C} d="M24 22c8 0 15 0 17-1l-3 18c-1 2-7 3-14 3z"/><path ${B} d="M24 20C15 20 9 17 10 11c1-7 11-6 14 4 3-10 13-11 14-4 1 6-5 9-14 9z"/><path ${st(4.500,'--i2,#eab73d')} d="M24 20v21"/>`,
 gear:`<path fill="none" stroke="var(--i,#f6ecd6)" stroke-width="8" stroke-dasharray="7.6 6.54" d="M24 5.500a18.500 18.500 0 1 1-.01 0"/><circle ${st(9)} cx="24" cy="24" r="11"/><circle ${B} cx="24" cy="24" r="4"/>`,
 home:`<path ${B} d="M2 20C14 17 20 12 24 5c4 7 10 12 22 15l-3 6H5z"/><path ${A} d="M8 24h32v19H8z"/><path ${C} d="M8 24h32v5H8z"/><path fill="#1b2f3a" d="M19 43V33c0-6 10-6 10 0v10z"/>`,
 speech:`<path ${A} d="M6 10c0-3 2-5 5-5h26c3 0 5 2 5 5v18c0 3-2 5-5 5H23L12 43V33h-1c-3 0-5-2-5-5z"/><path ${B} d="M14 13h20v4H14zM14 21h13v4H14z"/>`,
 blanket:`<path ${A} d="M6 8h36v28H6z"/><path ${B} d="M6 14h36v5H6zM6 25h36v5H6z"/><path ${C} d="M27 8h15v28H27z"/><path ${st(3)} d="M9 38v5M16 38v5M23 38v5M30 38v5M37 38v5"/>`,
 hourglass:`<path ${A} d="M10 4h28v6H10zM10 38h28v6H10z"/><path ${B} d="M14 11h20c0 7-4 10-7 13 3 3 7 6 7 13H14c0-7 4-10 7-13-3-3-7-6-7-13z"/><path ${C} d="M24 11h10c0 7-4 10-7 13 3 3 7 6 7 13H24z"/>`
};
const icon=(n,label)=>`<svg class="lm-i" viewBox="0 0 48 48" ${label?`role="img" aria-label="${label}"`:'aria-hidden="true"'}>${I[n]||''}</svg>`;

/* Felt dragon portraits: stacked cloth shapes, each with a shadow and a lit edge. */
const mir=s=>`${s}<g transform="translate(240 0) scale(-1 1)">${s}</g>`;
const felt=(d,c,o={})=>`<path d="${d}" fill="#120a06" opacity=".34" transform="translate(-2 5)"/><path d="${d}" fill="${c}"${o.t?` transform="${o.t}"`:''}/><path d="${d}" fill="none" stroke="#fff3d6" stroke-opacity=".28" stroke-width="2" transform="translate(1 1.500)"/>`;
const sew=(d,c='#fff3d6',w=2.6)=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="6 6"/>`;
const HEAD='M120 62C160 60 184 84 184 114 184 140 168 150 162 168 156 192 142 206 120 206S84 192 78 168C72 150 56 140 56 114 56 84 80 60 120 62z';
const MUZ='M120 146C142 146 156 156 156 174 156 194 140 206 120 206S84 194 84 174C84 156 98 146 120 146z';
const EYE=(iris)=>mir(`<ellipse cx="86" cy="122" rx="19" ry="21" fill="#120a06" opacity=".35"/><ellipse cx="87" cy="121" rx="17" ry="19" fill="#fff8e6"/><ellipse cx="90" cy="123" rx="12.500" ry="15" fill="${iris}"/><ellipse cx="91" cy="124" rx="6" ry="11" fill="#1a120c"/>`)+`<circle cx="87" cy="115" r="4.500" fill="#fff"/><circle cx="146" cy="115" r="4.500" fill="#fff"/>`;
const FACE=(p)=>felt(HEAD,p.head)+`<path d="M184 114C184 140 168 150 162 168 156 192 142 206 120 206c26-20 44-60 40-128 16 8 24 20 24 36z" fill="#120a06" opacity=".13"/>`+(p.mark||'')+felt(MUZ,p.muz)+mir(`<path d="M104 164c-6-3-11 1-10 6 5 2 10 0 10-6z" fill="#2a1410"/>`)+`<path d="M98 187c12 9 32 9 44 0" fill="none" stroke="#2a1410" stroke-width="4" stroke-linecap="round"/>`+mir(`<path d="M100 188l5 13 6-10z" fill="#fff8e6"/>`)+felt('M120 140c6 6 8 14 7 21h-14c-1-7 1-15 7-21z',p.horn||'#f3e3c0')+EYE(p.iris)+mir(`<path d="M66 106c8-12 26-12 38 0-12-3-26-2-38 0z" fill="${p.lid}"/>`);
const ring=(n,r,d,f)=>Array.from({length:n},(_,i)=>`<g transform="rotate(${i*360/n+(r||0)} 120 130)">${f(d,i)}</g>`).join('');
const D={
 keeper:()=>felt('M34 236C36 190 70 172 120 172s84 18 86 64z','#b5402f')+sew('M52 226c10-26 34-38 68-38s58 12 68 38','#f3e3c0')+felt('M64 118C52 60 84 26 122 26c42 0 66 32 54 90 2 26-4 48-14 60H78c-10-12-16-34-14-58z','#4a2f22')+felt('M78 112c0-34 18-50 42-50s42 16 42 50c0 42-18 74-42 74s-42-32-42-74z','#e9b48c')
  +felt('M72 116C70 66 96 44 124 46c34 2 46 30 44 70-6-18-16-30-30-38-12 12-40 16-54 14-4 8-8 14-12 24z','#5d3a26')+sew('M92 78c18 0 34-4 44-12','#c8743a',3)+mir('<ellipse cx="101" cy="124" rx="8" ry="10" fill="#2a1a12"/><path d="M89 108c6-5 15-5 21-1" fill="none" stroke="#4a2f22" stroke-width="5" stroke-linecap="round"/><ellipse cx="91" cy="145" rx="8" ry="5" fill="#d0684a" opacity=".45"/>')+'<circle cx="98" cy="120" r="2.500" fill="#fff"/><circle cx="136" cy="120" r="2.500" fill="#fff"/><path d="M107 159c8 7 18 7 26 0" fill="none" stroke="#7a3323" stroke-width="4.500" stroke-linecap="round"/>',
 marigale:()=>ring(13,0,'M120 14C140 24 146 50 134 74H106C94 50 100 24 120 14z',(d,i)=>felt(d,i%2?'#e39a2c':'#f0b43c'))+ring(13,13.8,'M120 34c12 8 15 24 8 40h-16c-7-16-4-32 8-40z',d=>felt(d,'#f8cf62'))
  +FACE({head:'#e0694e',muz:'#f2a37f',iris:'#2f9c93',lid:'#a83f30',mark:mir('<path d="M62 146c8-6 18-2 20 8-8 4-16 2-20-8z" fill="#2f8d88"/>')+sew('M120 74v58')})
  +mir(felt('M92 72C66 78 34 66 34 40 34 20 56 12 68 24 76 34 68 46 58 42 62 54 84 52 102 60z','#f3e3c0')+sew('M44 44c4 14 24 20 46 18','#b48a55',2.4)),
 bracken:()=>mir(felt('M84 74C70 58 60 36 66 8c6 6 9 14 11 22 2-8 7-13 13-16-2 16 0 34 14 52z','#8a5f38')+[0,1,2,3].map(i=>felt(`M74 ${104+i*20}C52 ${84+i*20} 26 ${84+i*22} 10 ${98+i*24}c18 14 42 18 64 6z`,['#7f9c3c','#6c8d3a','#5a7d38','#4a6d35'][i])+sew(`M20 ${98+i*23}q24 2 48 6`,'#c8cf77',2.2)).join(''))
  +FACE({head:'#94ad4a',muz:'#d9d38c',iris:'#c9782c',lid:'#5a7332',mark:felt('M120 60c10 12 12 30 0 48-12-18-10-36 0-48z','#c8743a')}),
 skerry:()=>mir(felt('M86 80C62 70 36 44 26 12c24 6 56 26 78 50z','#dfe6df')+sew('M40 28c14 18 30 32 50 42','#7f9aa3',2.4)+felt('M70 112C44 96 24 96 6 106l18 14-16 12 20 10-10 16c24 2 42-6 56-20z','#3c87a3')+sew('M24 116l40 6M26 142l38-8','#bfe0e0',2.2))
  +FACE({head:'#5b8fa8',muz:'#bcd3d0',iris:'#e7a93a',lid:'#37647c',mark:[0,1,2].map(i=>felt(`M120 ${66+i*17}l13 9-13 9-13-9z`,'#e6eee2')).join('')}),
 thistle:()=>[...Array(11)].map((_,i)=>`<g transform="rotate(${(i-5)*13} 120 118)">${felt('M120 2c7 20 9 46 7 70h-14c-2-24 0-50 7-70z',i%2?'#b46cae':'#944f94')}</g>`).join('')+mir(felt('M66 128C46 118 26 120 12 134c14 14 36 18 56 10z','#73518f')+sew('M24 134q22 0 40 2','#d9b3df',2.2))
  +FACE({head:'#8c69a6',muz:'#d6bcd8',iris:'#8fae3c',lid:'#5e4378',mark:felt('M84 82c22-16 50-16 72 0-22 4-50 4-72 0z','#6f9148')}),
 barrow:()=>mir(felt('M70 96C44 92 22 72 24 42c20-2 42 10 58 30z','#6f6252')+felt('M66 140c-24 0-42 12-48 32 20 6 42 0 56-14z','#6f6252')+felt('M60 118C36 108 16 112 4 126c14 14 38 16 58 8z','#85765f'))+felt('M120 26c30 0 52 18 58 44-34-10-82-10-116 0 6-26 28-44 58-44z','#6f6252')
  +FACE({head:'#b08a5c',muz:'#e6cfa1',iris:'#4f7f9a',lid:'#72533a',mark:felt('M94 72l26-10 26 10-8 24-18 8-18-8z','#85765f')+sew('M120 70v26')})
};
const dragon=(n,label)=>`<svg class="lm-dragon" viewBox="0 0 240 240" ${label?`role="img" aria-label="${label}"`:'aria-hidden="true"'}>${(D[n]||D.marigale)()}</svg>`;
const icons=Object.keys(I),dragons=Object.keys(D).filter(k=>k!='keeper');
export{icon,dragon as portrait,dragon,icons,dragons};
