const $ = id => document.getElementById(id);
const WIDTH = 760;
const HEIGHT = 560;
const RUN_SECONDS = 60;
const MARGIN = 34;
const PLAYER_SPEED = 250;
const SPILL_SLOW = .45;
const PICKUP_RADIUS = 30;
const STREAK_WINDOW = 3;
const MAX_TRASH = 14;
const MAX_SPILLS = 4;
const TRASH_POINTS = { bottle: 15, can: 10, paper: 5, leaf: 5 };
const TRASH_KINDS = Object.keys(TRASH_POINTS);

let best = 0;
try {
  best = Math.max(0, Number(localStorage.getItem('tidy-bot-best')) || 0);
} catch {}
$('best').textContent = String(best);

let sceneRef;

function showOverlay(title, description, primary, secondary = '') {
  $('overlay-title').textContent = title;
  $('overlay-description').textContent = description;
  $('primary').textContent = primary;
  $('secondary').textContent = secondary;
  $('secondary').classList.toggle('hidden', !secondary);
  $('overlay').classList.remove('hidden');
}

function hideOverlay() {
  $('overlay').classList.add('hidden');
  $('board').focus({ preventScroll: true });
}

function updateHud(scene) {
  $('score').textContent = String(scene.score);
  $('best').textContent = String(Math.max(best, scene.score));
  $('timer').textContent = String(Math.ceil(Math.max(0, scene.timeLeft)));
  $('streak-label').textContent = `Серия: ${scene.streak}`;
}

function saveBest(score) {
  if (score <= best) return;
  best = score;
  try {
    localStorage.setItem('tidy-bot-best', String(best));
  } catch {}
}

class TidyBotScene extends Phaser.Scene {
  constructor() {
    super('TidyBot');
  }

  create() {
    sceneRef = this;
    this.mode = 'ready';
    this.backdrop = this.add.graphics();
    this.art = this.add.graphics();
    this.drawBackdrop();
    this.resetState();
    this.keys = this.input.keyboard.addKeys({
      left: 'LEFT', right: 'RIGHT', up: 'UP', down: 'DOWN',
      a: 'A', d: 'D', w: 'W', s: 'S', pause: 'ESC', space: 'SPACE'
    });

    this.input.on('pointerdown', pointer => {
      this.pointerType = pointer.pointerType;
      this.pointerActive = true;
      this.setTarget(pointer);
    });
    this.input.on('pointermove', pointer => {
      if (pointer.pointerType === 'mouse' || pointer.isDown) {
        this.pointerType = pointer.pointerType;
        this.pointerActive = true;
        this.setTarget(pointer);
      }
    });
    this.input.on('pointerup', () => {
      if (this.pointerType !== 'mouse') this.pointerActive = false;
    });
    this.input.on('pointerupoutside', () => { this.pointerActive = false; });
    this.scale.on('resize', () => this.drawBackdrop());
    this.input.keyboard.on('keydown-ESC', () => this.togglePause());
    this.input.keyboard.on('keydown-SPACE', event => {
      if (event.repeat) return;
      if (this.mode === 'playing') this.pauseGame();
      else if (this.mode === 'paused') this.resumeGame();
      else if (this.mode === 'ready' || this.mode === 'over') this.startRun();
    });
    window.addEventListener('blur', () => {
      if (this.mode === 'playing') this.pauseGame();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.mode === 'playing') this.pauseGame();
    });
    updateHud(this);
  }

  resetState() {
    this.player = { x: WIDTH / 2, y: HEIGHT / 2 };
    this.target = { ...this.player };
    this.pointerType = 'mouse';
    this.pointerActive = false;
    this.trash = [];
    this.spills = [];
    this.particles = [];
    this.score = 0;
    this.picked = 0;
    this.streak = 0;
    this.lastPickupAt = -Infinity;
    this.timeLeft = RUN_SECONDS;
    this.elapsed = 0;
    this.trashClock = .6;
    this.spillClock = 4;
  }

  drawBackdrop() {
    const g = this.backdrop;
    g.clear();
    g.fillStyle(0x0d1620, 1).fillRect(0, 0, WIDTH, HEIGHT);
    for (let x = 0; x < WIDTH; x += 80) {
      for (let y = 0; y < HEIGHT; y += 80) g.lineStyle(1, 0x1d3540, .5).strokeRect(x, y, 80, 80);
    }
    g.fillStyle(0x1b3b45, .45).fillRoundedRect(260, 200, 240, 160, 18);
    g.lineStyle(2, 0x6fb3c7, .2).strokeRoundedRect(260, 200, 240, 160, 18);
  }

  setTarget(pointer) {
    this.target.x = Phaser.Math.Clamp(pointer.x, MARGIN, WIDTH - MARGIN);
    this.target.y = Phaser.Math.Clamp(pointer.y, MARGIN, HEIGHT - MARGIN);
  }

  startRun() {
    this.resetState();
    this.mode = 'playing';
    for (let i = 0; i < 6; i++) this.spawnTrash();
    $('pause').disabled = false;
    $('pause').textContent = 'Пауза';
    updateHud(this);
    hideOverlay();
  }

  pauseGame() {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.pointerActive = false;
    $('pause').textContent = 'Продължи';
    showOverlay('Почивка за метлата.', 'Залата ще те чака. Готов ли си да продължиш?', 'Продължи', 'Нова смяна');
  }

  resumeGame() {
    if (this.mode !== 'paused') return;
    this.mode = 'playing';
    $('pause').textContent = 'Пауза';
    hideOverlay();
  }

  togglePause() {
    if (this.mode === 'playing') this.pauseGame();
    else if (this.mode === 'paused') this.resumeGame();
  }

  showGuide() {
    this.mode = 'guide';
    showOverlay('Как се играе.', 'Управлявай робота с W A S D или стрелките. На телефон плъзгай пръст по полето. Събирай боклука — бутилките носят най-много точки. Бързите събирания правят серия и умножават точките. Разливите забавят движението, докато си в тях. Имаш 60 секунди.', 'Ясно, почистваме', 'Назад');
  }

  finish() {
    this.mode = 'over';
    this.pointerActive = false;
    saveBest(this.score);
    updateHud(this);
    $('pause').disabled = true;
    showOverlay('Залата блести!', `Събра ${this.picked} предмета и ${this.score} точки. Ново почистване?`, 'Нова смяна');
    $('primary').focus({ preventScroll: true });
  }

  spawnTrash() {
    if (this.trash.length >= MAX_TRASH) return;
    this.trash.push({
      x: MARGIN + Math.random() * (WIDTH - 2 * MARGIN),
      y: 60 + Math.random() * (HEIGHT - 110),
      kind: TRASH_KINDS[Math.floor(Math.random() * TRASH_KINDS.length)],
      scale: .9 + Math.random() * .4
    });
  }

  spawnSpill() {
    if (this.spills.length >= MAX_SPILLS) return;
    this.spills.push({
      x: 60 + Math.random() * (WIDTH - 120),
      y: 70 + Math.random() * (HEIGHT - 120),
      r: 34 + Math.random() * 14,
      life: 8
    });
  }

  burst(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 35 + Math.random() * 125;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color,
        life: .45,
        maxLife: .45
      });
    }
  }

  update(time, delta) {
    const dt = Math.min(delta / 1000, .05);
    if (this.mode === 'playing') this.updateRun(dt);
    this.updateParticles(dt);
    this.draw();
  }

  updateRun(dt) {
    this.elapsed += dt;
    this.timeLeft = Math.max(0, RUN_SECONDS - this.elapsed);
    if (this.timeLeft <= 0) {
      this.finish();
      return;
    }

    const horizontal = Number(this.keys.right.isDown || this.keys.d.isDown) - Number(this.keys.left.isDown || this.keys.a.isDown);
    const vertical = Number(this.keys.down.isDown || this.keys.s.isDown) - Number(this.keys.up.isDown || this.keys.w.isDown);
    const slowed = this.spills.some(spill => Math.hypot(spill.x - this.player.x, spill.y - this.player.y) < spill.r);
    const slowFactor = slowed ? SPILL_SLOW : 1;
    if (horizontal || vertical) {
      const length = Math.hypot(horizontal, vertical);
      this.player.x += horizontal / length * PLAYER_SPEED * slowFactor * dt;
      this.player.y += vertical / length * PLAYER_SPEED * slowFactor * dt;
    } else if (this.pointerActive) {
      const easing = Math.min(1, dt * 9) * slowFactor;
      this.player.x += (this.target.x - this.player.x) * easing;
      this.player.y += (this.target.y - this.player.y) * easing;
    }
    this.player.x = Phaser.Math.Clamp(this.player.x, MARGIN, WIDTH - MARGIN);
    this.player.y = Phaser.Math.Clamp(this.player.y, MARGIN, HEIGHT - MARGIN);

    this.trashClock += dt;
    const trashDelay = Math.max(.45, .9 - this.elapsed * .006);
    while (this.trashClock >= trashDelay) {
      this.trashClock -= trashDelay;
      this.spawnTrash();
    }
    this.spillClock += dt;
    if (this.spillClock >= 6) {
      this.spillClock = 0;
      this.spawnSpill();
    }

    for (let i = this.spills.length - 1; i >= 0; i--) {
      this.spills[i].life -= dt;
      if (this.spills[i].life <= 0) this.spills.splice(i, 1);
    }

    for (let i = this.trash.length - 1; i >= 0; i--) {
      const item = this.trash[i];
      if (Math.hypot(item.x - this.player.x, item.y - this.player.y) >= PICKUP_RADIUS) continue;
      this.trash.splice(i, 1);
      this.streak = this.elapsed - this.lastPickupAt <= STREAK_WINDOW ? this.streak + 1 : 1;
      this.lastPickupAt = this.elapsed;
      this.picked++;
      this.score += TRASH_POINTS[item.kind] * (1 + Math.floor(this.streak / 5));
      saveBest(this.score);
      this.burst(item.x, item.y, 0x9fd6e8, 9);
    }
    if (this.streak > 0 && this.elapsed - this.lastPickupAt > STREAK_WINDOW) this.streak = 0;
    updateHud(this);
  }

  updateParticles(dt) {
    for (const particle of this.particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.life -= dt;
    }
    this.particles = this.particles.filter(particle => particle.life > 0);
  }

  draw() {
    const g = this.art;
    g.clear();
    for (const spill of this.spills) {
      const fade = Math.min(1, spill.life / 1.5);
      g.fillStyle(0x3e8fb0, .32 * fade).fillEllipse(spill.x, spill.y, spill.r * 2, spill.r * 1.5);
      g.fillStyle(0x6cc4e2, .45 * fade).fillEllipse(spill.x - 4, spill.y - 3, spill.r * 1.2, spill.r * .8);
    }
    for (const item of this.trash) this.drawTrash(g, item);
    for (const particle of this.particles) {
      g.fillStyle(particle.color, particle.life / particle.maxLife).fillCircle(particle.x, particle.y, 2.2 * particle.life / particle.maxLife);
    }
    this.drawRobot(g);
  }

  drawTrash(g, { x, y, kind, scale }) {
    if (kind === 'bottle') {
      g.fillStyle(0x6fd0a4, .95).fillRoundedRect(x - 7 * scale, y - 12 * scale, 14 * scale, 24 * scale, 5);
      g.fillStyle(0xdbe9e2).fillRect(x - 4 * scale, y - 17 * scale, 8 * scale, 6 * scale);
    } else if (kind === 'can') {
      g.fillStyle(0xc0c8d2).fillRoundedRect(x - 9 * scale, y - 11 * scale, 18 * scale, 22 * scale, 3);
      g.fillStyle(0xe8edf3).fillEllipse(x, y - 11 * scale, 18 * scale, 5 * scale);
      g.fillStyle(0xd65a4e).fillRect(x - 9 * scale, y - 2 * scale, 18 * scale, 6 * scale);
    } else if (kind === 'paper') {
      g.fillStyle(0xf4f1e6).fillRect(x - 10 * scale, y - 8 * scale, 20 * scale, 16 * scale);
      g.lineStyle(1, 0xb9b3a0, .9).lineBetween(x - 6 * scale, y - 3 * scale, x + 6 * scale, y - 3 * scale);
      g.lineBetween(x - 6 * scale, y + 2 * scale, x + 4 * scale, y + 2 * scale);
    } else {
      g.fillStyle(0x7fbf6a).fillEllipse(x, y, 22 * scale, 12 * scale);
      g.lineStyle(1, 0x3f7a3b, .9).lineBetween(x - 9 * scale, y, x + 9 * scale, y);
    }
  }

  drawRobot(g) {
    const { x, y } = this.player;
    g.fillStyle(0x9fd6e8, .08).fillEllipse(x, y + 14, 60, 22);
    g.fillStyle(0x9fd6e8).fillRect(x - 2, y - 36, 4, 12);
    g.fillStyle(0xf6d994).fillCircle(x, y - 37, 4);
    g.fillStyle(0xd7f1f8).fillRoundedRect(x - 20, y - 14, 40, 30, 8);
    g.fillStyle(0x7fb9c9).fillRect(x - 14, y + 10, 28, 5);
    g.fillStyle(0x173e43).fillCircle(x - 7, y - 2, 3);
    g.fillStyle(0x173e43).fillCircle(x + 7, y - 2, 3);
  }
}

if (typeof Phaser === 'undefined') {
  showOverlay('Няма връзка с хангара.', 'Играта не успя да се зареди. Презареди страницата, за да опиташ отново.', 'Презареди');
  $('primary').addEventListener('click', () => window.location.reload());
  $('secondary').classList.add('hidden');
} else {
  new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'board',
    width: WIDTH,
    height: HEIGHT,
    backgroundColor: '#0d1620',
    antialias: true,
    scene: [TidyBotScene],
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    render: { powerPreference: 'low-power' }
  });

  $('primary').addEventListener('click', () => {
    if (!sceneRef) return;
    if (sceneRef.mode === 'paused') sceneRef.resumeGame();
    else sceneRef.startRun();
  });
  $('secondary').addEventListener('click', () => {
    if (!sceneRef) return;
    if (sceneRef.mode === 'ready') sceneRef.showGuide();
    else if (sceneRef.mode === 'guide') {
      sceneRef.mode = 'ready';
      showOverlay('Време е за почистване.', 'Събери колкото можеш боклук за една минута. Пази серията — точките растат.', 'Да почистим', 'Как се играе');
    } else if (sceneRef.mode === 'paused') sceneRef.startRun();
  });
  $('pause').addEventListener('click', () => sceneRef?.togglePause());
  $('restart').addEventListener('click', () => sceneRef?.startRun());
  window.tidyBotState = () => sceneRef ? {
    mode: sceneRef.mode,
    score: sceneRef.score,
    picked: sceneRef.picked,
    streak: sceneRef.streak,
    timeLeft: sceneRef.timeLeft,
    player: { ...sceneRef.player },
    trash: sceneRef.trash.length,
    spills: sceneRef.spills.length
  } : null;
}
