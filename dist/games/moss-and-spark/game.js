import { LEVELS } from './levels.js';
import { createArt, addBackdrop, addPlatformArt, addDecoration, addPortal } from './art.js';

const $ = id => document.getElementById(id);
const touch = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0;
if (touch) document.body.classList.add('touch-device');
const state = { mode: 'intro', level: 0, total: 0, previous: 0, lives: 3, elapsed: 0, levelStart: 0, muted: true, deaths: 0 };
const input = { left: false, right: false, jump: false, dash: false, jumpPressed: false, dashPressed: false };
let scene, toastTimer, modalAction, modalSecondary;
const formatTime = seconds => `${String(Math.floor(seconds / 60)).padStart(2,'0')}:${String(Math.floor(seconds % 60)).padStart(2,'0')}`;
let best;
try { best = JSON.parse(localStorage.getItem('moss-spark-best')); } catch {}
if (best) $('best-intro').textContent = `Твоят рекорд: ${best.gems} кристала · ${formatTime(best.time)}`;

// Sound is synthesized locally. No audio files or network requests are needed.
class ForestAudio {
  init() { if (!this.ctx) { const Audio = window.AudioContext || window.webkitAudioContext; if (Audio) this.ctx = new Audio(); } if (this.ctx?.state === 'suspended') this.ctx.resume().catch(()=>{}); }
  note(freq, duration=.15, type='sine', gain=.07, delay=0, slide=0) {
    if (state.muted || !this.ctx) return;
    const t=this.ctx.currentTime+delay, osc=this.ctx.createOscillator(), vol=this.ctx.createGain();
    osc.type=type; osc.frequency.setValueAtTime(freq,t); if(slide) osc.frequency.exponentialRampToValueAtTime(slide,t+duration);
    vol.gain.setValueAtTime(.001,t); vol.gain.exponentialRampToValueAtTime(gain,t+.012); vol.gain.exponentialRampToValueAtTime(.001,t+duration);
    osc.connect(vol);vol.connect(this.ctx.destination);osc.start(t);osc.stop(t+duration+.01);
  }
  play(type) {
    if(type==='jump')this.note(300,.16,'sine',.06,0,600);
    if(type==='double') {this.note(520,.18,'sine',.055,0,920);this.note(780,.16,'sine',.035,.04);}
    if(type==='gem') {this.note(880,.2,'sine',.055);this.note(1320,.22,'sine',.035,.06);}
    if(type==='dash')this.note(170,.18,'triangle',.055,0,630);
    if(type==='hurt')this.note(180,.28,'triangle',.065,0,60);
    if(type==='stomp'){this.note(150,.12,'sine',.1,0,400);}
    if(type==='checkpoint')[440,554,660].forEach((n,i)=>this.note(n,.35,'sine',.055,i*.1));
    if(type==='win')[523,659,784,1047].forEach((n,i)=>this.note(n,.55,'sine',.06,i*.13));
  }
  ambient(time) {
    if (time < (this.nextAmbient || 0)) return;
    this.nextAmbient = time+2300+Math.random()*1800;
    this.note([261.63,329.63,392,523.25][Math.floor(Math.random()*4)],1.9,'sine',.014);
  }
}
const audio = new ForestAudio();
function notify(text) { clearTimeout(toastTimer); $('toast').textContent=text; $('toast').classList.add('show'); toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2900); }
function updateHUD() {
  $('gem-count').textContent=state.total;
  $('lives').textContent=Array.from({length:3},(_,i)=>i<state.lives?'♥':'♡').join(' ');
  $('lives').setAttribute('aria-label',`${state.lives} живота`);
  const l=LEVELS[state.level]; $('level-name').textContent=l.name; $('level-number').textContent=`НИВО 0${state.level+1} / 03`;
  $('chapter-title').textContent=l.name; $('chapter-label').textContent=['ПЪРВА ГЛАВА','ВТОРА ГЛАВА','ТРЕТА ГЛАВА'][state.level];
  document.querySelectorAll('.chapter-lines i').forEach((el,i)=>el.classList.toggle('active',i<=state.level));
}
function showModal({eyebrow,title,description,primary,action,secondary='Отначало',secondAction,guide=false,stats=false}) {
  $('modal-eyebrow').textContent=eyebrow; $('modal-title').textContent=title; $('modal-description').textContent=description;
  $('modal-primary').textContent=primary; $('modal-secondary').textContent=secondary;
  $('modal-secondary').classList.toggle('hidden',!secondary); $('controls-guide').classList.toggle('hidden',!guide);
  $('modal-stats').classList.toggle('hidden',!stats); $('modal').classList.remove('hidden');
  $('touch-controls').classList.add('hidden'); modalAction=action; modalSecondary=secondAction;
  requestAnimationFrame(()=>$('modal-primary').focus());
}
function hideModal(){ $('modal').classList.add('hidden'); $('controls-guide').classList.add('hidden'); if(touch&&state.mode==='playing')$('touch-controls').classList.remove('hidden'); }
function startGame(){
  audio.init(); state.mode='playing';state.level=0;state.total=0;state.previous=0;state.lives=3;state.elapsed=0;state.levelStart=0;state.deaths=0;
  document.body.classList.add('playing');$('intro').classList.add('hidden');$('level-top').classList.remove('hidden');$('score-pill').classList.remove('hidden');$('pause-button').classList.remove('hidden');$('run-time').classList.remove('hidden');document.querySelector('.bottom-note').classList.add('hidden');hideModal();
  if(touch)$('touch-controls').classList.remove('hidden'); scene.scene.restart({level:0});updateHUD();
}
function restartLevel(){state.total=state.previous;state.lives=3;state.mode='playing';hideModal();scene.scene.restart({level:state.level});updateHUD();}
function pause(){
  if(state.mode==='playing') {state.mode='paused';scene.physics.pause();clearInput();showModal({eyebrow:'ПОЕМИ СИ ДЪХ',title:'Малка почивка.',description:'Гората ще те почака.',primary:'Продължи',action:resume,secondAction:restartLevel});}
  else if(state.mode==='paused')resume();
}
function resume(){state.mode='playing';scene.physics.resume();hideModal();}
function clearInput(){Object.keys(input).forEach(k=>input[k]=false);document.querySelectorAll('[data-control]').forEach(b=>b.classList.remove('pressed'));}
function finishLevel(){
  if(state.mode!=='playing')return;state.mode='complete';scene.physics.pause();audio.play('win');clearInput();
  const final=state.level===LEVELS.length-1, levelGems=state.total-state.previous;
  $('modal-stats').innerHTML=`<div class="stat"><strong>${final?state.total:levelGems}<span style="display:inline;font-size:17px"> / ${final?LEVELS.reduce((a,l)=>a+l.gems.length,0):LEVELS[state.level].gems.length}</span></strong><span>кристала</span></div><div class="stat"><strong>${formatTime(final?state.elapsed:state.elapsed-state.levelStart)}</strong><span>време</span></div>`;
  if(final) {try {if(!best||state.total>best.gems||(state.total===best.gems&&state.elapsed<best.time)){best={gems:state.total,time:state.elapsed};localStorage.setItem('moss-spark-best',JSON.stringify(best));}}catch{}}
  setTimeout(()=>showModal({eyebrow:final?'СВЕТЛИНАТА СЕ ЗАВЪРНА':'ИСКРАТА СТАВА ПО-ЯРКА',title:final?'Гората отново диша.':'Чудесен скок напред.',description:final?'Малката искра намери своя дом. Благодарение на теб.':`Завърши „${LEVELS[state.level].name}“. Следва още малко магия.`,primary:final?'Играй отново':'Към следващия свят',action:final?startGame:nextLevel,secondary:final?'Разгледай гората':'Повтори нивото',secondAction:final?returnToIntro:restartLevel,stats:true}),550);
}
function nextLevel(){state.previous=state.total;state.level++;state.lives=3;state.levelStart=state.elapsed;state.mode='playing';hideModal();scene.scene.restart({level:state.level});updateHUD();}
function returnToIntro(){state.mode='intro';state.level=0;hideModal();$('intro').classList.remove('hidden');document.body.classList.remove('playing');['level-top','score-pill','pause-button','run-time','touch-controls'].forEach(id=>$(id).classList.add('hidden'));document.querySelector('.bottom-note').classList.remove('hidden');scene.scene.restart({level:0});updateHUD();}

class ForestScene extends Phaser.Scene {
  constructor(){super('Forest');}
  init(data){this.levelIndex=data.level??0;}
  create(){
    scene=this; this.level=LEVELS[this.levelIndex];this.lastGround=-1000;this.jumps=0;this.jumpQueued=-1000;this.dashUntil=0;this.dashReady=true;this.facing=1;this.invulnerableUntil=0;this.respawning=false;this.checkpoint={...this.level.spawn};this.checkpointIndex=-1;this.lastTrail=0;this.lastHUD=0;this.jumpHeld=false;this.tutorials=new Set();
    this.physics.world.setBounds(0,-200,this.level.width,1450);
    createArt(this);addBackdrop(this,this.levelIndex,this.level.width,960);
    this.grounds=this.physics.add.staticGroup();this.movers=[];
    this.level.platforms.forEach((p,i)=>{
      const art=addPlatformArt(this,p,`${this.levelIndex}-${i}`);
      if(p.kind==='moving'){
        const body=this.add.rectangle(p.x+p.w/2,p.y+9,p.w,18,0xffffff,0);this.physics.add.existing(body);body.body.setAllowGravity(false).setImmovable(true).setVelocityX(p.speed);body.base=p.x+p.w/2;body.range=p.range;body.speed=p.speed;body.art=art;body.w=p.w;this.movers.push(body);
      } else {
        const b=this.add.rectangle(p.x+p.w/2,p.y+Math.min(p.h,30)/2,p.w,Math.min(p.h,30),0xffffff,0);this.grounds.add(b);
      }
    });
    this.level.decor.forEach(d=>addDecoration(this,d));
    this.gems=this.physics.add.staticGroup();
    this.level.gems.forEach((pos,i)=>{const gem=this.gems.create(pos.x,pos.y,'gem').setDepth(21).setScale(.8);gem.body.setCircle(17,0,2);this.tweens.add({targets:gem,y:pos.y-8,duration:1050,delay:i*73,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});});
    this.enemyGroup=this.physics.add.group({allowGravity:false,immovable:true});
    this.level.enemies.forEach(e=>{const enemy=this.enemyGroup.create(e.x,e.y-2,'enemy').setDepth(22);enemy.setSize(42,27).setOffset(7,15);enemy.setData('route',e);enemy.setVelocityX(e.speed);});
    this.spikeGroup=this.physics.add.staticGroup();
    this.level.spikes.forEach((p,i)=>{
      const g=this.add.graphics().setDepth(22);for(let n=0;n<p.w/14;n++){const x=p.x+n*14;g.fillStyle(0x102e36).fillTriangle(x,p.y,x+7,p.y-25,x+14,p.y);g.lineStyle(1.5,0x82968a,.8).beginPath().moveTo(x,p.y).lineTo(x+7,p.y-25).lineTo(x+14,p.y).strokePath();}
      const hit=this.add.rectangle(p.x+p.w/2,p.y-7,p.w-6,14,0xffffff,0);this.spikeGroup.add(hit);
    });
    this.lanterns=this.level.checkpoints.map((pos,i)=>{
      const g=this.add.graphics().setDepth(20);g.lineStyle(3,0x829e89).lineBetween(pos.x,pos.y+36,pos.x,pos.y-22);g.lineStyle(2,0xa0b49a).lineBetween(pos.x-10,pos.y-22,pos.x+14,pos.y-22);g.fillStyle(0x26494a).fillRoundedRect(pos.x+2,pos.y-18,18,25,5);g.lineStyle(1,0xc0ad76).strokeRoundedRect(pos.x+2,pos.y-18,18,25,5);
      const light=this.add.image(pos.x+11,pos.y-5,'spark').setScale(1.3).setAlpha(.28).setDepth(21);const flame=this.add.circle(pos.x+11,pos.y-5,4,0xb7c9a0).setDepth(22);
      return {x:pos.x,y:pos.y,light,flame,index:i};
    });
    addPortal(this,this.level.goal.x,this.level.goal.y);
    this.portalHit=this.add.rectangle(this.level.goal.x,this.level.goal.y-12,80,115,0xffffff,0);this.physics.add.existing(this.portalHit,true);
    this.player=this.physics.add.sprite(this.level.spawn.x,this.level.spawn.y,'hero').setDepth(30);
    this.lightSource=this.player;
    this.lightPoint={x:0,y:0};
    this.player.setSize(28,42).setOffset(18,30).setMaxVelocity(720,1000);this.player.body.setCollideWorldBounds(false);
    this.physics.add.collider(this.player,this.grounds);
    this.movers.forEach(p=>this.physics.add.collider(this.player,p));
    this.physics.add.overlap(this.player,this.gems,(_,g)=>this.collect(g));
    this.physics.add.overlap(this.player,this.enemyGroup,(_,e)=>this.hitEnemy(e));
    this.physics.add.overlap(this.player,this.spikeGroup,()=>this.hurt());
    this.physics.add.overlap(this.player,this.portalHit,()=>finishLevel());
    this.keys=this.input.keyboard.addKeys({left:'LEFT',right:'RIGHT',up:'UP',a:'A',d:'D',w:'W',jump:'SPACE',dash:'SHIFT',x:'X'});
    this.cameras.main.setBounds(0,90,this.level.width,870);
    this.cameras.main.startFollow(this.player,true,.075,.09,0,95);
    this.cameras.main.setDeadzone(100,110);
    this.cameras.main.fadeIn(650,16,47,51);
    this.input.on('pointerdown',()=>audio.init());
    this.events.once('shutdown',()=>clearInput());
    if(state.mode==='intro'){
      this.physics.pause();this.player.setVisible(false);this.cameras.main.stopFollow();this.cameras.main.setScroll(0,90);
      const compact=this.scale.width<900, heroX=compact?this.scale.width*.76:1000, heroY=compact?780:588;
      addPlatformArt(this,{x:heroX-100,y:heroY+36,w:275,h:75,kind:'ledge'},'intro');
      addDecoration(this,{x:heroX+100,y:heroY+36,type:'pillar'});
      const spirit=this.add.image(heroX,heroY,'hero').setDepth(30).setScale(1.2);
      this.lightSource=spirit;
      this.tweens.add({targets:spirit,y:heroY-6,angle:2,duration:1900,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});
      for(let i=0;i<5;i++){const f=this.add.image(heroX+80+i*50,heroY-88-Math.sin(i*.65)*80,'gem').setScale(.6).setAlpha(.8).setDepth(20);this.tweens.add({targets:f,y:f.y-15,duration:1400+i*170,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});}
    } else {this.physics.resume();notify(this.level.subtitle);}
    // Sample the final camera transform after rendering, including follow and shake.
    const syncLight=()=>this.syncLight();
    this.game.events.on('postrender',syncLight);
    this.events.once('shutdown',()=>this.game.events.off('postrender',syncLight));
    $('loading').classList.add('loaded');setTimeout(()=>$('loading').classList.add('hidden'),600);updateHUD();
  }
  syncLight(){
    const veil=$('night-veil');
    if(!veil||!this.lightSource)return;
    const canvasBounds=this.game.canvas.getBoundingClientRect();
    const appBounds=$('app').getBoundingClientRect();
    const scaleX=canvasBounds.width/this.scale.gameSize.width;
    const scaleY=canvasBounds.height/this.scale.gameSize.height;
    const point=this.cameras.main.matrixCombined.transformPoint(this.lightSource.x,this.lightSource.y,this.lightPoint);
    veil.style.setProperty('--light-x',`${canvasBounds.left-appBounds.left+point.x*scaleX}px`);
    veil.style.setProperty('--light-y',`${canvasBounds.top-appBounds.top+point.y*scaleY}px`);
    veil.style.setProperty('--light-radius',`${300*Math.min(scaleX,scaleY)}px`);
  }
  collect(gem){if(state.mode!=='playing'||!gem.active)return;const{x,y}=gem;gem.disableBody(true,true);state.total++;updateHUD();audio.play('gem');this.burst(x,y,0xedc77b,9);}
  burst(x,y,color=0xedc77b,count=10){
    for(let i=0;i<count;i++){const p=this.add.circle(x,y,Phaser.Math.Between(2,4),color,.9).setDepth(45);const a=Math.random()*Math.PI*2,d=25+Math.random()*50;this.tweens.add({targets:p,x:x+Math.cos(a)*d,y:y+Math.sin(a)*d-10,alpha:0,scale:.1,duration:350+Math.random()*250,onComplete:()=>p.destroy()});}
  }
  hitEnemy(enemy){
    if(state.mode!=='playing'||!enemy.active||this.respawning)return;
    if(this.player.body.velocity.y>100&&this.player.body.bottom<enemy.body.center.y+15){const{x,y}=enemy;enemy.disableBody(true,true);this.player.setVelocityY(-425);this.jumps=1;this.dashReady=true;this.burst(x,y,0xa5ccae,12);audio.play('stomp');}else if(this.dashUntil>this.time.now){const{x,y}=enemy;enemy.disableBody(true,true);this.burst(x,y);audio.play('stomp');}else this.hurt();
  }
  hurt(){
    if(state.mode!=='playing'||this.time.now<this.invulnerableUntil||this.respawning)return;
    state.lives--;state.deaths++;updateHUD();audio.play('hurt');this.cameras.main.shake(170,.006);this.respawning=true;this.player.setVelocity(0,0);this.player.body.setAllowGravity(false);this.burst(this.player.x,this.player.y,0xe3ae80,14);this.player.setVisible(false);clearInput();
    if(state.lives<=0){state.mode='gameover';this.physics.pause();showModal({eyebrow:'ВСЯКА ИСКРА МОЖЕ ДА ПЛАМНЕ ОТНОВО',title:'Още един опит?',description:'Приключението продължава. Вече познаваш пътя.',primary:'Опитай отново',action:restartLevel,secondary:'Към началото',secondAction:returnToIntro});}
    else this.time.delayedCall(500,()=>{
      this.player.setPosition(this.checkpoint.x,this.checkpoint.y);this.player.body.reset(this.checkpoint.x,this.checkpoint.y);this.player.setVisible(true).setAlpha(.6);this.player.body.setAllowGravity(true);this.player.setVelocity(0,0);this.respawning=false;this.invulnerableUntil=this.time.now+1600;this.dashUntil=0;this.jumps=0;this.dashReady=true;this.tweens.add({targets:this.player,alpha:1,duration:160,yoyo:true,repeat:4,onComplete:()=>this.player.setAlpha(1)});notify('Искрата ти още свети. Продължавай.');
    });
  }
  update(time,delta){
    if(state.mode!=='playing')return; const dt=Math.min(delta,50)/1000;state.elapsed+=dt;audio.ambient(time);
    if(time-this.lastHUD>200){$('run-time').textContent=formatTime(state.elapsed);this.lastHUD=time;}
    if(this.respawning)return;
    const body=this.player.body, grounded=body.blocked.down||body.touching.down;
    if(grounded){this.lastGround=time;this.jumps=0;this.dashReady=true;}
    const left=this.keys.left.isDown||this.keys.a.isDown||input.left,right=this.keys.right.isDown||this.keys.d.isDown||input.right;
    const jumpNow=Phaser.Input.Keyboard.JustDown(this.keys.jump)||Phaser.Input.Keyboard.JustDown(this.keys.up)||Phaser.Input.Keyboard.JustDown(this.keys.w)||input.jumpPressed;
    const dashNow=Phaser.Input.Keyboard.JustDown(this.keys.dash)||Phaser.Input.Keyboard.JustDown(this.keys.x)||input.dashPressed;
    input.jumpPressed=false;input.dashPressed=false;
    if(jumpNow)this.jumpQueued=time;
    if(time-this.jumpQueued<125 && this.jumps<2){
      const first=this.jumps===0&&(grounded||time-this.lastGround<115);this.jumps=first?1:2;this.jumpQueued=-1000;
      this.player.setVelocityY(first?-620:-570);this.dashUntil=0;body.setAllowGravity(true);audio.play(first?'jump':'double');this.burst(this.player.x,this.player.y+25,first?0xb5d0ba:0xedc77b,first?5:12);
    }
    const held=this.keys.jump.isDown||this.keys.up.isDown||this.keys.w.isDown||input.jump;
    if(this.jumpHeld&&!held&&body.velocity.y<-280&&this.dashUntil<time)this.player.setVelocityY(body.velocity.y*.58);
    this.jumpHeld=held;
    if(dashNow&&this.dashReady){this.dashReady=false;this.dashUntil=time+160;this.player.setVelocityY(0);body.setAllowGravity(false);audio.play('dash');this.burst(this.player.x,this.player.y,0xedc77b,8);}
    if(time<this.dashUntil){this.player.setVelocityX(this.facing*640);if(time-this.lastTrail>30){const ghost=this.add.image(this.player.x,this.player.y,'hero').setFlipX(this.facing<0).setAlpha(.35).setDepth(28);this.tweens.add({targets:ghost,alpha:0,duration:230,onComplete:()=>ghost.destroy()});this.lastTrail=time;}}
    else {body.setAllowGravity(true);const direction=(right?1:0)-(left?1:0);const speed=direction*285;this.player.setVelocityX(Phaser.Math.Linear(body.velocity.x,speed,grounded?.24:.13));if(direction)this.facing=direction;}
    this.player.setFlipX(this.facing<0).setAngle(grounded?Math.sin(time*.015)*Math.min(Math.abs(body.velocity.x)/150,1)*2:Phaser.Math.Clamp(body.velocity.x/130,-4,4));
    if(this.player.x<17)this.player.setX(17);if(this.player.x>this.level.width-20)this.player.setX(this.level.width-20);
    if(this.player.y>1040)this.hurt();
    this.enemyGroup.getChildren().forEach(enemy=>{if(!enemy.active)return;const r=enemy.getData('route');if(enemy.x>=r.max)enemy.setVelocityX(-r.speed);if(enemy.x<=r.min)enemy.setVelocityX(r.speed);enemy.setFlipX(enemy.body.velocity.x<0);});
    this.movers.forEach(p=>{if(p.x>p.base+p.range)p.body.setVelocityX(-p.speed);if(p.x<p.base)p.body.setVelocityX(p.speed);p.art.x=p.x-p.w/2-4;});
    this.lanterns.forEach(l=>{if(l.index<=this.checkpointIndex||Math.abs(this.player.x-l.x)>40||Math.abs(this.player.y-l.y)>80)return;this.checkpointIndex=l.index;this.checkpoint={x:l.x,y:l.y-7};l.flame.setFillStyle(0xf5d58c);l.light.setAlpha(1).setScale(2.2);this.burst(l.x+11,l.y-5);audio.play('checkpoint');notify('Фенерът е запален · контролна точка');});
    if(this.levelIndex===0){
      if(this.player.x>450&&!this.tutorials.has('jump')){this.tutorials.add('jump');notify(touch?'Натисни „Скок“ два пъти за двоен скок':'Натисни Space два пъти за двоен скок');}
      if(this.player.x>920&&!this.tutorials.has('dash')){this.tutorials.add('dash');notify(touch?'Бутонът ✦ ти дава въздушен тласък':'Shift дава тласък · възстановява се при приземяване');}
    }
  }
}

const viewportWidth = () => Math.round(innerWidth / innerHeight * 900);
const game = new Phaser.Game({type:Phaser.AUTO,parent:'game',width:viewportWidth(),height:900,backgroundColor:'#173e43',antialias:true,roundPixels:false,audio:{noAudio:true},physics:{default:'arcade',arcade:{gravity:{y:1500},debug:false}},scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},scene:[ForestScene],input:{activePointers:4},render:{powerPreference:'high-performance'}});
window.addEventListener('resize',()=>game.scale.setGameSize(viewportWidth(),900));
window.addEventListener('error',event=>{if(state.mode==='intro'&&!$('loading').classList.contains('loaded')){$('loading').innerHTML='<span>Играта не успя да зареди. Презареди страницата, за да опиташ отново.</span>';}});
$('start-button').addEventListener('click',startGame);
$('modal-primary').addEventListener('click',()=>modalAction?.());$('modal-secondary').addEventListener('click',()=>modalSecondary?.());
$('how-button').addEventListener('click',()=>showModal({eyebrow:'МАЛКО ЛЮБОПИТСТВО. ГОЛЯМО ПРИКЛЮЧЕНИЕ.',title:'Намери своя ритъм.',description:touch?'Ползвай бутоните в долната част на екрана. Два пъти „Скок“ те отвежда по-високо.':'Лесно е да започнеш. Останалото е в скоковете.',primary:'Готов съм',action:()=>{hideModal();$('start-button').focus();},secondary:null,guide:true}));
$('pause-button').addEventListener('click',pause);
function toggleSound(){audio.init();state.muted=!state.muted;$('sound-button').setAttribute('aria-pressed',String(!state.muted));$('sound-button').setAttribute('aria-label',state.muted?'Включи звука':'Изключи звука');$('sound-button').title=state.muted?'Включи звука (M)':'Изключи звука (M)';$('sound-button').innerHTML=state.muted?'<svg viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4V5ZM16 9l5 6m0-6-5 6"/></svg>':'<svg viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4V5Zm4 3c3 2 3 6 0 8m3-11c5 4 5 10 0 14"/></svg>';if(!state.muted)audio.play('gem');}
$('sound-button').addEventListener('click',toggleSound);
async function toggleFullscreen(){try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else notify('Целият екран не е достъпен в този браузър.');}catch{notify('Целият екран не е достъпен в този изглед.');}}
$('fullscreen-button').addEventListener('click',toggleFullscreen);
window.addEventListener('keydown',e=>{if(e.repeat)return;if(e.code==='Escape'){if(!$('controls-guide').classList.contains('hidden')){hideModal();return;}pause();}if(e.code==='KeyM')toggleSound();if(e.code==='KeyF')toggleFullscreen();});
window.addEventListener('blur',()=>{clearInput();if(state.mode==='playing')pause();});document.addEventListener('visibilitychange',()=>{if(document.hidden&&state.mode==='playing')pause();});
for(const button of document.querySelectorAll('[data-control]')){
  const control=button.dataset.control;
  button.addEventListener('pointerdown',e=>{e.preventDefault();button.setPointerCapture(e.pointerId);audio.init();input[control]=true;if(control==='jump')input.jumpPressed=true;if(control==='dash')input.dashPressed=true;button.classList.add('pressed');});
  const release=e=>{e.preventDefault();input[control]=false;button.classList.remove('pressed');};button.addEventListener('pointerup',release);button.addEventListener('pointercancel',release);button.addEventListener('lostpointercapture',release);
}
