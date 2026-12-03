/* Orbit Breaker — Phaser 4, responsive playfield and deterministic substep collisions. */
const $ = id => document.getElementById(id);
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
const STAGES = [
 {name:'Първа орбита', colors:[0xf2a7a1,0xe9b490,0xd3c79c,0x93b9b1,0x729ba5], rows:['1111111111','1111111111','1111111111','1111111111','1111111111']},
 {name:'Звездно поле',colors:[0xf2a7a1,0xebae91,0xdfc39d,0xa7beb0,0x88afba,0x7890ad],rows:['0012222100','0121111210','1212222121','1212222121','0121111210','0012222100']},
 {name:'Сърцето на космоса',colors:[0xef9f9e,0xe8a58d,0xdbbc91,0xbcc4a1,0x8db6b0,0x719eae],rows:['2222002222','2112222112','2111111112','0221111220','0022222200','0002200000']}
];
let best=0;try{best=Number(localStorage.getItem('orbit-breaker-best'))||0;}catch{}
$('best').textContent=String(best).padStart(4,'0');
let sceneRef;
let audioContext=null,sound=false;
function tone(freq=440,duration=.08,type='sine',volume=.035){
 if(!sound)return;
 try{audioContext??=new(window.AudioContext||window.webkitAudioContext)();audioContext.resume();const o=audioContext.createOscillator(),g=audioContext.createGain();o.type=type;o.frequency.value=freq;g.gain.setValueAtTime(volume,audioContext.currentTime);g.gain.exponentialRampToValueAtTime(.0001,audioContext.currentTime+duration);o.connect(g);g.connect(audioContext.destination);o.start();o.stop(audioContext.currentTime+duration);}catch{}
}
function showOverlay(label,title,description,primary,secondary,stats=''){
 $('overlay-label').textContent=label;$('overlay-title').innerHTML=title;$('overlay-description').innerHTML=description;
 $('primary').textContent=primary;$('secondary').textContent=secondary;$('result').innerHTML=stats;$('result').classList.toggle('hidden',!stats);$('overlay').classList.remove('hidden');$('launch-hint').classList.add('hidden');
}
function hideOverlay(){ $('overlay').classList.add('hidden');$('arena').focus({preventScroll:true}); }
class OrbitScene extends Phaser.Scene {
 constructor(){super('Orbit');}
 create(){
  sceneRef=this;this.mode='intro';this.level=0;this.score=0;this.lives=3;this.elapsed=0;this.effects=[];this.trail=[];this.shake=0;this.stageSerial=0;
  this.bg=this.add.graphics();this.field=this.add.graphics();this.fx=this.add.graphics();
  this.keys=this.input.keyboard.addKeys({left:'LEFT',right:'RIGHT',a:'A',d:'D',launch:'SPACE',pause:'ESC',p:'P',restart:'R'});
  this.input.keyboard.addCapture(['SPACE','LEFT','RIGHT']);
  this.input.on('pointermove',p=>{this.targetX=p.x;this.pointerActive=true;});
  this.input.on('pointerdown',p=>{this.targetX=p.x;this.pointerActive=true;if(this.mode==='ready')this.launch();});
  this.scale.on('resize',()=>this.layout(true));
  this.layout();this.loadStage();this.render();
  this.input.keyboard.on('keydown-SPACE',e=>{if(e.repeat)return;if(this.mode==='intro'){this.startRun();}else if(this.mode==='ready'){this.launch();}});
  this.input.keyboard.on('keydown-ESC',()=>this.togglePause());this.input.keyboard.on('keydown-P',()=>this.togglePause());
  this.input.keyboard.on('keydown-R',()=>{if(this.mode==='paused'||this.mode==='gameover'||this.mode==='won')this.startRun();});
  window.addEventListener('blur',()=>{if(this.mode==='playing'||this.mode==='ready')this.pauseGame();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&(this.mode==='playing'||this.mode==='ready'))this.pauseGame();});
  this.input.keyboard.on('keyup',()=>{});
 }
 layout(resize=false){
  const oldW=this.W||this.scale.width,oldH=this.H||this.scale.height;
  this.W=this.scale.width;this.H=this.scale.height;this.padW=clamp(this.W*.14,80,150);this.padH=12;this.padY=this.H-52;
  this.radius=clamp(this.W*.009,6,9);this.baseSpeed=clamp(this.H*.45+this.W*.16,330,590);
  this.padX=clamp((this.padX??oldW/2)/oldW*this.W,this.padW/2+12,this.W-this.padW/2-12);this.targetX=this.padX;
  if(this.ball){this.ball.x=this.ball.x/oldW*this.W;this.ball.y=this.ball.y/oldH*this.H;}
  if(resize&&this.bricks){this.positionBricks();if(this.mode==='playing')this.pauseGame();}
  this.drawBackground();
 }
 drawBackground(){
  const g=this.bg,W=this.W,H=this.H;g.clear();
  for(let i=0;i<80;i++){const t=i/80,r=Math.round(12+t*8),b=Math.round(29+t*13);g.fillStyle((r<<16)|(Math.round(22+t*6)<<8)|b,1);g.fillRect(0,i*H/80,W,H/80+1);}
  let seed=92;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<110;i++){const x=rand()*W,y=rand()*H;g.fillStyle(0xd0d8dd,.12+rand()*.28);g.fillCircle(x,y,.4+rand()*.7);}
  const cx=W*.68,cy=H*.55,r=Math.min(W*.25,H*.32);
  for(let i=6;i>=0;i--){g.fillStyle(0x9a716f,.012);g.fillCircle(cx,cy,r+i*9);}
  g.fillStyle(0x292d3a,.35);g.fillCircle(cx,cy,r);g.lineStyle(1,0xc1b0ab,.07);g.strokeCircle(cx,cy,r);g.strokeEllipse(cx,cy,r*2.7,r*.7);
  g.lineStyle(1,0xaabdc7,.025);for(let x=28;x<W;x+=48)g.lineBetween(x,0,x,H);for(let y=28;y<H;y+=48)g.lineBetween(0,y,W,y);
  g.lineStyle(1,0xd1d8da,.13);g.lineBetween(12,75,W-12,75);g.lineBetween(12,H-18,W-12,H-18);
  g.lineStyle(2,0xf3a5a0,.25);[[12,90,12,105],[W-12,90,W-12,105],[12,H-33,12,H-48],[W-12,H-33,W-12,H-48]].forEach(v=>g.lineBetween(...v));
 }
 positionBricks(){
  const cols=10,gap=this.W<520?5:8;this.gridW=Math.min(this.W-44,970);this.brickW=(this.gridW-gap*(cols-1))/cols;
  this.brickH=this.H<400?clamp((this.H-190)/6,7,15):clamp(this.H*.032,16,25);const startY=this.H<400?82:clamp(this.H*.16,100,132),startX=(this.W-this.gridW)/2;
  for(const b of this.bricks){b.x=startX+b.col*(this.brickW+gap);b.y=startY+b.row*(this.brickH+gap);b.w=this.brickW;b.h=this.brickH;}
 }
 loadStage(){
  this.stageSerial++;this.bricks=[];this.effects=[];this.trail=[];const level=STAGES[this.level];
  level.rows.forEach((row,ri)=>[...row].forEach((hp,ci)=>{if(hp!=='0')this.bricks.push({row:ri,col:ci,hp:Number(hp),maxHp:Number(hp),color:level.colors[ri%level.colors.length],alive:true});}));
  this.positionBricks();this.padX=this.W/2;this.targetX=this.padX;this.ball={x:this.padX,y:this.padY-this.radius-8,vx:0,vy:0};this.speed=this.baseSpeed+this.level*35;
  this.updateHUD();
 }
 updateHUD(){
  $('score').textContent=String(this.score).padStart(4,'0');$('best').textContent=String(Math.max(best,this.score)).padStart(4,'0');
  $('lives').textContent='● '.repeat(this.lives).trim()+' ○'.repeat(3-this.lives);$('lives').setAttribute('aria-label',`${this.lives} живота`);
  $('sector-number').textContent=`СЕКТОР 0${this.level+1} / 03`;$('sector-name').textContent=STAGES[this.level].name;
 }
 startRun(){
  this.level=0;this.score=0;this.lives=3;this.elapsed=0;this.loadStage();this.mode='ready';hideOverlay();$('launch-hint').classList.remove('hidden');tone(330,.12);
 }
 launch(){if(this.mode!=='ready')return;this.mode='playing';this.ball.vx=this.speed*.35;this.ball.vy=-Math.sqrt(this.speed*this.speed-this.ball.vx*this.ball.vx);$('launch-hint').classList.add('hidden');tone(520,.08);}
 togglePause(){if(this.mode==='paused'){this.resumeGame();}else if(this.mode==='playing'||this.mode==='ready'){this.pauseGame();}}
 pauseGame(){this.previousMode=this.mode;this.mode='paused';showOverlay('ПОЕМИ СИ ДЪХ','На твоята<br>честота.','Космосът ще те почака.','Продължи','Нова игра');$('primary').focus({preventScroll:true});}
 resumeGame(){this.mode=this.previousMode||'ready';this.pointerActive=false;this.targetX=this.padX;hideOverlay();$('launch-hint').classList.toggle('hidden',this.mode!=='ready');}
 saveBest(){if(this.score>best){best=this.score;try{localStorage.setItem('orbit-breaker-best',String(best));}catch{}}}
 finish(won){this.mode=won?'won':'gameover';this.saveBest();this.updateHUD();showOverlay(won?'МИСИЯТА Е ИЗПЪЛНЕНА':'ОПИТАЙ ОЩЕ ЕДНА ОРБИТА',won?'Космосът<br>е твой.':'Обратно<br>към звездите.',won?'Три сектора. Всички блокове. Един страхотен полет.':'Всяка нова игра е нов шанс за по-висок рекорд.','Играй отново','Всички игри',`<div><span>Твоите точки</span><strong>${this.score}</strong></div><div><span>Рекорд</span><strong>${best}</strong></div>`);tone(won?880:160,.3,'sine',.055);$('primary').focus({preventScroll:true});}
 nextStage(){
  if(this.mode!=='playing')return;
  this.score+=150;this.saveBest();this.updateHUD();if(this.level===STAGES.length-1){this.finish(true);return;}
  this.mode='stageclear';showOverlay('СЕКТОРЪТ Е ЧИСТ','Следващата<br>орбита.',`Бонус +150 точки. Следва „${STAGES[this.level+1].name}“.`,'Продължи полета','Нова игра',`<div><span>Точки</span><strong>${this.score}</strong></div>`);tone(740,.2);$('primary').focus({preventScroll:true});
 }
 loseBall(){
  this.lives--;this.trail=[];this.updateHUD();tone(140,.22,'sine',.05);
  if(this.lives<=0){this.finish(false);return;}
  this.mode='ready';this.ball.x=this.padX;this.ball.y=this.padY-this.radius-8;this.ball.vx=this.ball.vy=0;this.targetX=this.padX;$('launch-hint').classList.remove('hidden');
 }
 burst(x,y,color,n=9){for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,s=40+Math.random()*110;this.effects.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.45,maxLife:.45,color,size:1.5+Math.random()*2.5});}}
 brickCollision(b){
  const q=this.ball,r=this.radius,cx=clamp(q.x,b.x,b.x+b.w),cy=clamp(q.y,b.y,b.y+b.h),dx=q.x-cx,dy=q.y-cy;
  if(dx*dx+dy*dy>=r*r)return false;
  if(Math.abs(dx)>.001||Math.abs(dy)>.001){
   const d=Math.sqrt(dx*dx+dy*dy),nx=dx/d,ny=dy/d,dot=q.vx*nx+q.vy*ny;if(dot>=0)return false;
   q.x+=nx*(r-d+.3);q.y+=ny*(r-d+.3);q.vx-=2*dot*nx;q.vy-=2*dot*ny;
  }else{
   const dist=[q.x-b.x,b.x+b.w-q.x,q.y-b.y,b.y+b.h-q.y],side=dist.indexOf(Math.min(...dist));
   if(side===0){q.x=b.x-r-.1;q.vx=-Math.abs(q.vx);}else if(side===1){q.x=b.x+b.w+r+.1;q.vx=Math.abs(q.vx);}else if(side===2){q.y=b.y-r-.1;q.vy=-Math.abs(q.vy);}else{q.y=b.y+b.h+r+.1;q.vy=Math.abs(q.vy);}
  }
  b.hp--;this.score+=b.hp?5:10+(this.level*5);if(b.hp<=0){b.alive=false;this.burst(b.x+b.w/2,b.y+b.h/2,b.color);}else this.burst(q.x,q.y,0xffe6ce,4);
  const speed=Math.hypot(q.vx,q.vy);this.speed=Math.min(this.speed+1.6,this.baseSpeed+this.level*35+170);q.vx=q.vx/speed*this.speed;q.vy=q.vy/speed*this.speed;
  // Keep the ball out of near-horizontal loops after a corner collision.
  if(Math.abs(q.vy)<this.speed*.23){q.vy=(q.vy<0?-1:1)*this.speed*.23;q.vx=(q.vx<0?-1:1)*Math.sqrt(this.speed*this.speed-q.vy*q.vy);}
  this.saveBest();this.updateHUD();tone(390+b.row*75+this.level*35,.05,'triangle',.022);return true;
 }
 physicsStep(dt){
  const q=this.ball,r=this.radius;const previousY=q.y;q.x+=q.vx*dt;q.y+=q.vy*dt;
  if(q.x-r<12&&q.vx<0){q.x=12+r;q.vx=Math.abs(q.vx);tone(230,.025);}if(q.x+r>this.W-12&&q.vx>0){q.x=this.W-12-r;q.vx=-Math.abs(q.vx);tone(230,.025);}
  if(q.y-r<82&&q.vy<0){q.y=82+r;q.vy=Math.abs(q.vy);tone(230,.025);}
  const padTop=this.padY-this.padH/2;
  if(q.vy>0&&previousY+r<=padTop+4&&q.y+r>=padTop&&q.x>=this.padX-this.padW/2-r&&q.x<=this.padX+this.padW/2+r){
   const offset=clamp((q.x-this.padX)/(this.padW/2),-1,1),angle=offset*1.04;q.vx=Math.sin(angle)*this.speed;q.vy=-Math.cos(angle)*this.speed;q.y=padTop-r-.3;this.burst(q.x,padTop,0xf3a5a0,4);tone(285,.07,'sine',.035);
  }
  for(const b of this.bricks){if(b.alive&&this.brickCollision(b))break;}
  if(q.y-r>this.H){this.loseBall();return;}
  if(!this.bricks.some(b=>b.alive))this.nextStage();
 }
 update(time,delta){
  if(!this.ball)return;const dt=Math.min(delta/1000,.04);this.elapsed+=dt;
  if(this.mode==='ready'||this.mode==='playing'){
   let direction=0;if(this.keys.left.isDown||this.keys.a.isDown)direction--;if(this.keys.right.isDown||this.keys.d.isDown)direction++;
   if(direction){this.padX+=direction*clamp(this.W*.9,360,950)*dt;this.targetX=this.padX;this.pointerActive=false;}else if(this.pointerActive)this.padX+=(this.targetX-this.padX)*Math.min(1,dt*30);
   this.padX=clamp(this.padX,this.padW/2+13,this.W-this.padW/2-13);
   if(this.mode==='ready'){this.ball.x=this.padX;this.ball.y=this.padY-this.radius-8;}
   else{const steps=Math.max(1,Math.ceil(dt/(1/180))),step=dt/steps;for(let i=0;i<steps&&this.mode==='playing';i++)this.physicsStep(step);this.trail.unshift({x:this.ball.x,y:this.ball.y});if(this.trail.length>11)this.trail.pop();}
  }
  for(const p of this.effects){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=150*dt;p.life-=dt;}this.effects=this.effects.filter(p=>p.life>0);this.render();
 }
 render(){
  const g=this.field;g.clear();
  for(const b of this.bricks||[]){if(!b.alive)continue;g.fillStyle(0x050b12,.35);g.fillRoundedRect(b.x,b.y+3,b.w,b.h,4);g.fillStyle(b.color,b.hp<b.maxHp?.72:.94);g.fillRoundedRect(b.x,b.y,b.w,b.h,4);g.fillStyle(0xffffff,.16);g.fillRoundedRect(b.x+2,b.y+1,b.w-4,2,1);if(b.hp>1){g.fillStyle(0x132331,.42);g.fillRoundedRect(b.x+b.w/2-7,b.y+b.h/2-1,14,2,1);}}
  if(!this.ball)return;
  for(let i=this.trail.length-1;i>=0;i--){const t=this.trail[i];g.fillStyle(0xf1c6b0,.25*(1-i/this.trail.length));g.fillCircle(t.x,t.y,this.radius*(1-i/this.trail.length)*.8);}
  // Paddle glow, crisp top lip, small central notch.
  g.fillStyle(0xf3a5a0,.05);g.fillRoundedRect(this.padX-this.padW/2-8,this.padY-13,this.padW+16,27,13);
  g.fillStyle(0xe4c6bf,1);g.fillRoundedRect(this.padX-this.padW/2,this.padY-this.padH/2,this.padW,this.padH,6);
  g.fillStyle(0xf3a5a0,1);g.fillRoundedRect(this.padX-this.padW/2+2,this.padY-this.padH/2,this.padW-4,4,2);g.fillStyle(0x664a50,.5);g.fillRoundedRect(this.padX-10,this.padY+1,20,2,1);
  if(this.mode==='ready'){
   g.lineStyle(1,0xe9cebf,.2);const bx=this.ball.x,by=this.ball.y;for(let i=1;i<5;i++)g.lineBetween(bx+i*4-2,by-i*14,bx+i*4,by-i*14-5);
  }
  g.fillStyle(0xf5c1a8,.08);g.fillCircle(this.ball.x,this.ball.y,this.radius+8);g.fillStyle(0xffe6cf,1);g.fillCircle(this.ball.x,this.ball.y,this.radius);g.fillStyle(0xffffff,.7);g.fillCircle(this.ball.x-2,this.ball.y-2,this.radius*.35);
  const fx=this.fx;fx.clear();for(const p of this.effects){fx.fillStyle(p.color,p.life/p.maxLife);fx.fillCircle(p.x,p.y,p.size*p.life/p.maxLife);}
 }
}
$('primary').addEventListener('click',()=>{
 const s=sceneRef;if(!s)return;
 if(s.mode==='paused')s.resumeGame();else if(s.mode==='stageclear'){s.level++;s.loadStage();s.mode='ready';hideOverlay();$('launch-hint').classList.remove('hidden');}else if(s.mode==='guide'){s.mode='intro';showIntro();}else s.startRun();
});
function showIntro(){showOverlay('МАЛКО РЕТРО. МНОГО КОСМОС.','Разбий<br>орбитата.','Една топка. Три космически сектора.<br>Не я изпускай и разчисти пътя към звездите.','Да започваме','Как се играе');}
$('secondary').addEventListener('click',()=>{
 const s=sceneRef;if(!s)return;
 if(s.mode==='won'||s.mode==='gameover'){window.location.href='./index.html';return;}
 if(s.mode==='paused'||s.mode==='stageclear'){s.startRun();return;}
 if(s.mode==='guide'){s.startRun();return;}
 s.mode='guide';showOverlay('ТИ СИ ПИЛОТЪТ','Хвани<br>ритъма.','Движи платформата с мишка, пръст или A / D. Изстреляй топката със Space или докосване. Краищата на платформата променят посоката. Блоковете с черта искат два удара. Имаш 3 живота.','Разбрах','Да играем');
});
$('pause').addEventListener('click',()=>sceneRef?.togglePause());
$('sound').addEventListener('click',()=>{sound=!sound;$('sound').setAttribute('aria-pressed',String(sound));$('sound').setAttribute('aria-label',sound?'Изключи звука':'Включи звука');$('sound').innerHTML=sound?'<svg viewBox="0 0 24 24"><path d="M11 5 6 9H3v6h3l5 4V5ZM16 8c3 2 3 6 0 8m3-11c5 4 5 10 0 14"/></svg>':'<svg viewBox="0 0 24 24"><path d="M11 5 6 9H3v6h3l5 4V5ZM16 9l5 6m0-6-5 6"/></svg>';if(sound)tone(520,.1);});
if(typeof Phaser==='undefined'){
 document.body.insertAdjacentHTML('beforeend','<div class="error" role="alert">Играта не успя да се зареди. Презареди страницата и опитай отново.</div>');
}else{
 const game=new Phaser.Game({type:Phaser.AUTO,parent:'arena',backgroundColor:'#0d1722',antialias:true,scale:{mode:Phaser.Scale.RESIZE,width:$('arena').clientWidth,height:$('arena').clientHeight},scene:OrbitScene,input:{activePointers:2},render:{roundPixels:false}});
 // Read-only state makes gameplay verification possible without changing the game.
 window.orbitState=()=>sceneRef?{mode:sceneRef.mode,stage:sceneRef.level+1,score:sceneRef.score,lives:sceneRef.lives,bricks:sceneRef.bricks.filter(b=>b.alive).length,paddle:{x:sceneRef.padX,y:sceneRef.padY,width:sceneRef.padW},ball:{...sceneRef.ball},size:{width:sceneRef.W,height:sceneRef.H}}:null;
}
