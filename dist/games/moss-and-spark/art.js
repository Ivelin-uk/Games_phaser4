/* Moss & Spark — original procedural landscape and character art. */
let serial = 0;
const TAU = Math.PI * 2;
function canvas(w, h) {
  const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h);
  return [c, c.getContext('2d')];
}
function texture(scene, key, w, h, draw) {
  if (!scene.textures.exists(key)) { const [c, ctx] = canvas(w, h); draw(ctx, c.width, c.height); scene.textures.addCanvas(key, c); }
  return key;
}
function ellipse(ctx,x,y,rx,ry,color,rotation=0){ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,rx,ry,rotation,0,TAU);ctx.fill();}
function path(ctx, points, color) {ctx.fillStyle=color;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();}
function rounded(ctx,x,y,w,h,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();}
function rng(seed){return()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}
function glow(ctx,x,y,r,color){const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'rgba(239,215,143,0)');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);}
function sprig(ctx,x,y,s=1,color='#7fbf82'){
 ctx.strokeStyle=color;ctx.lineWidth=1.6*s;ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x-3*s,y-15*s,x+4*s,y-25*s);ctx.stroke();
 ellipse(ctx,x-4*s,y-10*s,6*s,2.4*s,color,.5);ellipse(ctx,x+3*s,y-17*s,6*s,2.4*s,color,-.65);
}
export function createArt(scene) {
 texture(scene,'hero',64,76,(c)=>{
  // Little woollen seed spirit: clear silhouette and readable face at game size.
  glow(c,33,40,31,'rgba(252,222,128,.10)');
  path(c,[[20,29],[12,7],[25,14],[30,30]],'#d5d9a8');path(c,[[38,28],[48,4],[49,24],[44,34]],'#e5e3b4');
  path(c,[[19,25],[16,12],[23,18]],'#74aa88');path(c,[[41,25],[46,12],[46,22]],'#a4be8b');
  ellipse(c,24,66,8,7,'#213d39',-.25);ellipse(c,43,66,8,7,'#213d39',.25);
  const coat=c.createLinearGradient(0,30,0,67);coat.addColorStop(0,'#f5edba');coat.addColorStop(1,'#c7ce9a');
  c.fillStyle=coat;c.beginPath();c.moveTo(20,37);c.bezierCurveTo(13,40,12,59,18,65);c.quadraticCurveTo(34,72,48,64);c.bezierCurveTo(54,56,48,36,43,35);c.closePath();c.fill();
  ellipse(c,17,49,5,10,'#e1dfac',.3);ellipse(c,49,49,5,10,'#e8e4b2',-.3);
  rounded(c,13,20,40,31,13,'#f3edc5');rounded(c,18,27,31,19,9,'#173c3b');
  ellipse(c,27,36,3.1,4.2,'#fff5b3');ellipse(c,41,36,3.1,4.2,'#fff5b3');
  ellipse(c,27,34.8,1,1,'#fffce7');ellipse(c,41,34.8,1,1,'#fffce7');
  c.strokeStyle='#e49a58';c.lineWidth=6;c.lineCap='round';c.beginPath();c.moveTo(19,49);c.quadraticCurveTo(33,54,49,48);c.stroke();
  path(c,[[21,49],[11,47],[2,51],[10,56],[3,61],[19,56],[26,51]],'#cd7645');
  ellipse(c,31,58,2,2,'#a9b687');
 });
 texture(scene,'gem',32,40,c=>{
  glow(c,16,20,20,'rgba(255,215,113,.35)');
  path(c,[[16,5],[25,17],[21,30],[15,35],[7,23],[8,14]],'#eeb35b');
  path(c,[[16,5],[15,21],[8,14]],'#fff0ac');path(c,[[16,5],[25,17],[15,21]],'#ffda82');
  path(c,[[15,21],[25,17],[21,30],[15,35]],'#dc954a');path(c,[[15,21],[15,35],[7,23],[8,14]],'#f7c76d');
  c.strokeStyle='#fff5bd';c.lineWidth=1;c.beginPath();c.moveTo(16,7);c.lineTo(15,21);c.lineTo(9,23);c.stroke();
 });
 texture(scene,'enemy',56,42,c=>{
  ellipse(c,28,36,24,5,'rgba(7,29,30,.25)');
  path(c,[[8,28],[10,11],[19,20],[25,7],[31,19],[40,9],[43,24],[50,29]],'#355c51');
  ellipse(c,28,28,23,12,'#284f48');ellipse(c,29,27,18,10,'#497363');
  rounded(c,31,24,18,11,5,'#153e39');ellipse(c,36,29,2.1,2.2,'#f0c484');ellipse(c,43,29,2.1,2.2,'#f0c484');
  ellipse(c,15,28,4,3,'#628b72');ellipse(c,24,22,3,2,'#719478');
 });
 texture(scene,'spark',16,16,c=>{glow(c,8,8,8,'rgba(255,230,161,.7)');ellipse(c,8,8,2,2,'#fff3c9');});
}

function mountain(c,x,y,w,h,col,seed){
 const r=rng(seed);c.fillStyle=col;c.beginPath();c.moveTo(x-w/2,y+250);c.lineTo(x-w/2,y);
 c.bezierCurveTo(x-w*.4,y-h*.12,x-w*.4,y-h*.48,x-w*.28,y-h*.54);
 c.bezierCurveTo(x-w*.23,y-h*.92,x-w*.16,y-h*.81,x-w*.1,y-h);
 c.bezierCurveTo(x+w*.02,y-h*1.03,x+w*.07,y-h*.88,x+w*.12,y-h*.85);
 c.bezierCurveTo(x+w*.2,y-h*.92,x+w*.27,y-h*.62,x+w*.32,y-h*.57);
 c.bezierCurveTo(x+w*.42,y-h*.53,x+w*.36,y-h*.15,x+w*.5,y);c.lineTo(x+w*.5,y+250);c.closePath();c.fill();
 c.strokeStyle='rgba(174,217,180,.035)';c.lineWidth=3;
 for(let i=0;i<7;i++){const xx=x-w*.27+r()*w*.54;c.beginPath();c.moveTo(xx,y-h*(.1+r()*.55));c.lineTo(xx-12,y+30);c.stroke();}
}
function cloud(c,x,y,w,alpha){
 c.fillStyle=`rgba(181,222,194,${alpha})`;c.beginPath();c.ellipse(x,y,w,24,0,0,TAU);c.fill();
}
function floating(c,x,y,w,seed,alpha=1){
 c.save();c.globalAlpha=alpha;const r=rng(seed);
 path(c,[[x,y],[x+w,y],[x+w*.85,y+24],[x+w*.72,y+37],[x+w*.55,y+110],[x+w*.35,y+52],[x+w*.14,y+38]],'#32776b');
 path(c,[[x+2,y],[x+w-1,y],[x+w*.86,y+12],[x+w*.2,y+17]],'#68a88c');
 path(c,[[x+w*.35,y+18],[x+w*.55,y+110],[x+w*.62,y+42],[x+w*.7,y+18]],'#286d64');
 for(let i=0;i<9;i++){const xx=x+r()*w;sprig(c,xx,y,0.5+r()*.4,'#7db396');}
 c.restore();
}
export function addBackdrop(scene,levelIndex,width,height) {
 const palette=[['#102f33','#3b8275','#89b49a'],['#182f44','#416d7b','#9bb9a4'],['#192e33','#3d7164','#a2a885']][levelIndex%3];
 const W=2400,H=1040;
 const sky=texture(scene,`sky-${levelIndex}`,W,H,(c)=>{
  const g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,palette[0]);g.addColorStop(.52,palette[1]);g.addColorStop(1,palette[2]);c.fillStyle=g;c.fillRect(0,0,W,H);
  glow(c,1050,205,340,'rgba(222,232,177,.13)');
  for(let i=7;i>=1;i--) ellipse(c,1050,205,54+i*5,54+i*5,`rgba(232,237,196,${.011+i*.002})`);
  ellipse(c,1050,205,53,53,'#d7e4ba');ellipse(c,1033,192,9,10,'rgba(151,185,158,.13)');ellipse(c,1063,224,13,7,'rgba(151,185,158,.09)');
  const r=rng(14+levelIndex);for(let i=0;i<65;i++){const x=r()*W,y=r()*420;ellipse(c,x,y,.5+r()*.7,.5+r()*.7,`rgba(236,245,206,${.12+r()*.2})`);}
  c.fillStyle='rgba(230,232,184,.025)';c.beginPath();c.moveTo(750,0);c.lineTo(1100,0);c.lineTo(1520,H);c.lineTo(930,H);c.closePath();c.fill();
 });
 scene.add.image(0,-50,sky).setOrigin(0,0).setScrollFactor(0).setDepth(-100);
 const far=texture(scene,`far-${levelIndex}`,W,H,(c)=>{
  const r=rng(24);for(let i=-1;i<12;i++){mountain(c,80+i*260,950,220+r()*180,420+r()*320,'#367568',60+i);}
  cloud(c,500,680,600,.08);cloud(c,1660,750,640,.09);
 });
 scene.add.image(0,-40,far).setOrigin(0,0).setScrollFactor(.09,.1).setDepth(-90).setAlpha(.68);
 const middle=texture(scene,`mid-${levelIndex}`,W,H,(c)=>{
  mountain(c,100,1030,550,720,'#215951',3);mountain(c,830,1080,430,480,'#2f6d5f',4);mountain(c,1520,1060,530,600,'#286359',8);mountain(c,2200,1060,580,690,'#20574e',9);
  const waterfall=(x,y,w,len)=>{const gr=c.createLinearGradient(0,y,0,y+len);gr.addColorStop(0,'rgba(170,223,203,.39)');gr.addColorStop(.7,'rgba(149,211,197,.16)');gr.addColorStop(1,'rgba(141,204,186,0)');c.fillStyle=gr;c.fillRect(x,y,w,len);for(let j=0;j<w;j+=8){c.fillStyle='rgba(209,238,216,.10)';c.fillRect(x+j,y,2,len*.8);}};
  waterfall(542,415,19,500);waterfall(1740,350,28,620);waterfall(1778,352,7,500);
  floating(c,412,410,228,5,.9);floating(c,1635,346,230,9,.8);floating(c,1110,555,150,10,.5);
  // Lost columns and delicate silhouettes on the far islands.
  rounded(c,489,348,13,61,2,'#6e9e84');rounded(c,521,355,12,55,2,'#6e9e84');rounded(c,483,345,25,7,2,'#79a38a');
  c.strokeStyle='#729d84';c.lineWidth=11;c.beginPath();c.moveTo(1690,346);c.lineTo(1690,302);c.bezierCurveTo(1690,268,1746,268,1746,302);c.lineTo(1746,346);c.stroke();
  cloud(c,570,823,630,.085);cloud(c,1860,861,720,.09);
 });
 scene.add.image(0,-20,middle).setOrigin(0,0).setScrollFactor(.25,.25).setDepth(-80);
 const foreground=texture(scene,`forest-${levelIndex}`,W,H,(c)=>{
  const r=rng(42);for(let i=0;i<16;i++){
   const x=i*190+r()*55,y=1000,h=170+r()*240;
   c.strokeStyle='#1f564b';c.lineWidth=13+r()*18;c.beginPath();c.moveTo(x,y);c.bezierCurveTo(x+15,y-h*.4,x-12,y-h*.7,x+5,y-h);c.stroke();
   for(let j=0;j<4;j++)ellipse(c,x-40+r()*90,y-h+20+r()*90,35+r()*50,24+r()*30,'#285f50',r()-.5);
  }
  const fog=c.createLinearGradient(0,720,0,H);fog.addColorStop(0,'rgba(101,167,133,0)');fog.addColorStop(1,'rgba(139,192,153,.22)');c.fillStyle=fog;c.fillRect(0,720,W,320);
 });
 scene.add.image(0,0,foreground).setOrigin(0,0).setScrollFactor(.4,.4).setDepth(-60).setAlpha(.72);
 const r=rng(932+levelIndex);for(let i=0;i<27;i++){
  const p=scene.add.image(r()*width,150+r()*660,'spark').setDepth(4).setAlpha(.12+r()*.25).setScale(.25+r()*.55);
  scene.tweens.add({targets:p,x:p.x+24+r()*42,y:p.y-20-r()*35,alpha:.04,duration:2800+r()*4500,yoyo:true,repeat:-1,delay:r()*4000,ease:'Sine.easeInOut'});
 }
}

export function addPlatformArt(scene,p,id) {
 const visualH=p.kind==='ground'?Math.max(180,Math.min(350,960-p.y+45)):Math.max(90,Math.min(150,p.h+65));
 const w=Math.ceil(p.w),h=Math.ceil(visualH),seed=(String(id).split('').reduce((n,k)=>n+k.charCodeAt(0),11)+w);
 const key=texture(scene,`terrain-${id}-${w}-${h}`,w+8,h+24,(c)=>{
  const r=rng(seed),top=7;
  c.save();c.translate(4,0);
  const pts=[[0,top],[w,top],[w-5,top+29],[w*.94,top+h*.42],[w*.84,top+h*.68],[w*.71,top+h*.75],[w*.60,top+h*.93],[w*.49,top+h*.78],[w*.36,top+h*.90],[w*.22,top+h*.62],[w*.09,top+h*.53],[5,top+40]];
  const g=c.createLinearGradient(0,top,0,h);g.addColorStop(0,'#3b6953');g.addColorStop(.2,'#2d5849');g.addColorStop(1,'#183b36');c.fillStyle=g;c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill();
  path(c,[[w*.18,top+37],[w*.36,top+h*.9],[w*.29,top+66]],'rgba(130,159,111,.10)');
  path(c,[[w*.64,top+32],[w*.60,top+h*.93],[w*.71,top+h*.75],[w*.76,top+45]],'rgba(4,34,32,.20)');
  path(c,[[0,top+21],[w*.14,top+42],[w*.46,top+33],[w*.66,top+45],[w*.87,top+31],[w,top+18],[w,top],[0,top]],'#497d57');
  // Moss lip is the exact platform surface.
  c.fillStyle='#78aa6c';c.beginPath();c.moveTo(0,top+1);for(let x=0;x<w;x+=12)c.lineTo(x,top+1+Math.sin(x*.13)*2);c.lineTo(w,top);c.lineTo(w,top+10);for(let x=w;x>0;x-=15)c.lineTo(x,top+11+Math.sin(x*.09)*3);c.lineTo(0,top+9);c.closePath();c.fill();
  c.strokeStyle='#aac582';c.lineWidth=2;c.beginPath();c.moveTo(3,top);c.lineTo(w-3,top);c.stroke();
  for(let x=12;x<w-5;x+=22+r()*32){
   c.strokeStyle='#3c794d';c.lineWidth=2;c.beginPath();c.moveTo(x,top+5);c.quadraticCurveTo(x-2,top+22,x+5,top+27+r()*20);c.stroke();
   if(r()>.55){sprig(c,x,top+7,.35+r()*.35,'#9cc17d');}
  }
  for(let i=0;i<w/75;i++){const x=10+r()*(w-20),y=top+35+r()*(h*.35);rounded(c,x,y,5+r()*13,2+r()*4,2,'rgba(126,149,102,.22)');}
  for(let i=0;i<w/110;i++){
   const x=14+r()*(w-28),len=25+r()*60;c.strokeStyle='#59845a';c.lineWidth=2;c.beginPath();c.moveTo(x,top+10);c.bezierCurveTo(x-5,top+len*.5,x+6,top+len*.8,x-4,top+len);c.stroke();
   for(let j=15;j<len;j+=14){ellipse(c,x-3,top+j,4,2,'#628e60',.4);ellipse(c,x+3,top+j+6,4,2,'#527c55',-.4);}
  }
  c.restore();
 });
 return scene.add.image(p.x-4,p.y-7,key).setOrigin(0,0).setDepth(10);
}

export function addDecoration(scene,decor) {
 const {x,y,type}=decor;
 const key=texture(scene,`decor-${type}`,320,380,(c)=>{
  if(type==='arch'){
   c.strokeStyle='#7fa78a';c.lineWidth=26;c.beginPath();c.moveTo(83,380);c.lineTo(83,249);c.bezierCurveTo(83,156,237,156,237,249);c.lineTo(237,380);c.stroke();
   c.strokeStyle='#a5b99b';c.lineWidth=2;c.beginPath();c.moveTo(75,380);c.lineTo(75,248);c.bezierCurveTo(75,147,245,147,245,248);c.lineTo(245,380);c.stroke();
   rounded(c,61,353,43,27,3,'#668c70');rounded(c,217,350,41,30,3,'#668c70');
   c.strokeStyle='#567b66';c.lineWidth=2;for(let i=0;i<4;i++){c.beginPath();c.moveTo(71,285+i*25);c.lineTo(94,285+i*25);c.stroke();}
   for(let i=0;i<4;i++)ellipse(c,86,309+i*18,16,5,'#5d975f',-.5);
   c.strokeStyle='#d5bc78';c.lineWidth=2;c.beginPath();c.moveTo(152,210);c.lineTo(160,198);c.lineTo(168,210);c.lineTo(160,222);c.closePath();c.stroke();
   sprig(c,224,353,1.3,'#739b6d');
  } else if(type==='tree'){
   c.strokeStyle='#2e5042';c.lineWidth=25;c.lineCap='round';c.beginPath();c.moveTo(165,380);c.bezierCurveTo(159,290,149,214,177,150);c.stroke();
   c.lineWidth=11;c.beginPath();c.moveTo(164,287);c.quadraticCurveTo(118,235,81,228);c.moveTo(161,247);c.quadraticCurveTo(211,216,240,175);c.stroke();
   const r=rng(5);for(let j=0;j<16;j++){const xx=70+r()*186,yy=105+r()*120;ellipse(c,xx,yy,37+r()*29,26+r()*16,['#3d7958','#4b8860','#5b9766','#417e59'][j%4],r()-.5);}
   for(let j=0;j<8;j++)ellipse(c,70+r()*180,117+r()*108,3,2,'#bed090');
   c.strokeStyle='#6b9b66';c.lineWidth=2;c.beginPath();c.moveTo(105,222);c.bezierCurveTo(102,290,88,293,96,324);c.stroke();
  } else if(type==='pillar'){
   rounded(c,129,237,53,143,3,'#6c9477');rounded(c,119,228,74,16,3,'#87a68a');rounded(c,122,362,70,18,3,'#638a6c');
   rounded(c,137,251,5,100,2,'#8baa8c');c.strokeStyle='#456b56';c.lineWidth=3;c.beginPath();c.moveTo(180,281);c.lineTo(160,292);c.lineTo(165,314);c.lineTo(150,330);c.stroke();
   for(let i=0;i<5;i++)ellipse(c,150+i*6,232,15,4,'#6a9c62');
  } else {
   const r=rng(45);for(let i=0;i<14;i++){const xx=80+r()*160,yy=361+r()*17;ellipse(c,xx,yy,15+r()*19,7+r()*12,['#4f8d55','#6ba366','#82b574'][i%3],r()-.5);}
   for(let i=0;i<9;i++){const xx=80+r()*160,yy=357+r()*15;sprig(c,xx,yy,.5+r()*.4,'#92bb77');if(i%3===0)ellipse(c,xx,yy-18,2,2,'#e4ce88');}
  }
 });
 return scene.add.image(x,y,key).setOrigin(.5,1).setDepth(5).setAlpha(type==='tree'?.87:1);
}

export function addPortal(scene,x,y) {
 const key=texture(scene,'portal-frame',180,220,(c)=>{
  glow(c,90,121,85,'rgba(236,201,109,.15)');
  const g=c.createRadialGradient(90,127,7,90,127,64);g.addColorStop(0,'rgba(255,238,171,.6)');g.addColorStop(.5,'rgba(220,192,100,.19)');g.addColorStop(1,'rgba(166,198,135,0)');c.fillStyle=g;c.beginPath();c.ellipse(90,127,54,69,0,0,TAU);c.fill();
  c.strokeStyle='#799d79';c.lineWidth=16;c.beginPath();c.ellipse(90,127,58,75,0,0,TAU);c.stroke();
  c.strokeStyle='#b8c291';c.lineWidth=3;c.beginPath();c.ellipse(90,127,51,69,0,0,TAU);c.stroke();
  c.strokeStyle='#4d795c';c.lineWidth=2;for(let i=0;i<9;i++){const a=i/9*TAU;c.beginPath();c.moveTo(90+52*Math.cos(a),127+68*Math.sin(a));c.lineTo(90+65*Math.cos(a),127+82*Math.sin(a));c.stroke();}
  rounded(c,32,194,116,17,5,'#648765');rounded(c,22,207,136,10,3,'#50745b');
  path(c,[[90,35],[101,49],[90,64],[79,49]],'#d3bb7a');path(c,[[90,41],[95,49],[90,56],[85,49]],'#fff0ad');
  sprig(c,38,195,.8,'#92ae6d');sprig(c,145,204,.9,'#7fa361');
 });
 const ringKey=texture(scene,'portal-ring',100,126,(c)=>{
  c.strokeStyle='rgba(255,229,148,.66)';c.lineWidth=1;c.beginPath();c.ellipse(50,63,38,55,0,0,TAU);c.stroke();
  for(let i=0;i<8;i++){const a=i/8*TAU;ellipse(c,50+38*Math.cos(a),63+55*Math.sin(a),1.6,1.6,'#ffe7a4');}
  path(c,[[50,43],[60,63],[50,83],[40,63]],'rgba(255,229,148,.42)');
 });
 const frame=scene.add.image(0,0,key).setOrigin(.5,1);
 const ring=scene.add.image(0,-92,ringKey).setAlpha(.6);
 const portal=scene.add.container(x,y+47,[frame,ring]).setDepth(12);
 scene.tweens.add({targets:ring,alpha:1,scaleX:.89,scaleY:1.04,duration:1800,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});
 return portal;
}
