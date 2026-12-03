const $ = id => document.getElementById(id);
const WIDTH = 760;
const HEIGHT = 560;
const RUN_SECONDS = 60;

let best = 0;
try {
  best = Math.max(0, Number(localStorage.getItem('ufo-patrol-best')) || 0);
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
  $('lives').textContent = `${'♥ '.repeat(scene.lives)}${'♡ '.repeat(3 - scene.lives)}`.trim();
  $('lives').setAttribute('aria-label', `${scene.lives} живота`);
}

function saveBest(score) {
  if (score <= best) return;
  best = score;
  try {
    localStorage.setItem('ufo-patrol-best', String(best));
  } catch {}
}

class UfoPatrolScene extends Phaser.Scene {
  constructor() {
    super('UfoPatrol');
  }

  create() {
    sceneRef = this;
    this.mode = 'ready';
    this.player = { x: WIDTH / 2, y: HEIGHT - 88 };
    this.rocks = [];
    this.sparks = [];
    this.particles = [];
    this.score = 0;
    this.lives = 3;
    this.timeLeft = RUN_SECONDS;
    this.elapsed = 0;
    this.rockClock = 0;
    this.sparkClock = 0;
    this.invulnerable = 0;
    this.pointerActive = false;
    this.target = { ...this.player };
    this.backdrop = this.add.graphics();
    this.art = this.add.graphics();
    this.drawBackdrop();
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
      else if (this.mode === 'ready' || this.mode === 'over' || this.mode === 'won') this.startRun();
    });
    window.addEventListener('blur', () => {
      if (this.mode === 'playing') this.pauseGame();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.mode === 'playing') this.pauseGame();
    });
    updateHud(this);
  }

  drawBackdrop() {
    const g = this.backdrop;
    g.clear();
    g.fillStyle(0x0d1420, 1).fillRect(0, 0, WIDTH, HEIGHT);
    for (let i = 0; i < 110; i++) {
      const x = (i * 197 + 31) % WIDTH;
      const y = (i * 313 + 17) % HEIGHT;
      const radius = i % 9 === 0 ? 1.7 : .8;
      g.fillStyle(i % 7 === 0 ? 0xe9c987 : 0xd7e3ed, i % 9 === 0 ? .7 : .35).fillCircle(x, y, radius);
    }
    g.fillStyle(0x6a5875, .08).fillCircle(597, 156, 92);
    g.fillStyle(0x9d7897, .14).fillCircle(597, 156, 57);
    g.fillStyle(0x302b42, .75).fillCircle(579, 143, 57);
    g.lineStyle(2, 0xe9c987, .14).strokeEllipse(597, 156, 176, 44);
    g.lineStyle(1, 0xa8bded, .08).lineBetween(22, HEIGHT - 23, WIDTH - 22, HEIGHT - 23);
  }

  setTarget(pointer) {
    this.target.x = Phaser.Math.Clamp(pointer.x, 34, WIDTH - 34);
    this.target.y = Phaser.Math.Clamp(pointer.y, 94, HEIGHT - 34);
  }

  startRun() {
    this.mode = 'playing';
    this.player = { x: WIDTH / 2, y: HEIGHT - 88 };
    this.target = { ...this.player };
    this.rocks = [];
    this.sparks = [];
    this.particles = [];
    this.score = 0;
    this.lives = 3;
    this.timeLeft = RUN_SECONDS;
    this.elapsed = 0;
    this.rockClock = .45;
    this.sparkClock = .7;
    this.invulnerable = 0;
    this.pointerActive = false;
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
    showOverlay('Поеми си дъх.', 'Астероидите могат да почакат. Готов ли си да продължиш патрула?', 'Продължи', 'Нова игра');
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
    showOverlay('Как се играе.', 'Пилотирай с W A S D или стрелките. На телефон плъзгай пръст по полето. Събирай златните искри за 10 точки и избягвай астероидите. Издържай 60 секунди с трите си живота.', 'Ясно, излитаме', 'Назад');
  }

  finish(won) {
    this.mode = won ? 'won' : 'over';
    this.pointerActive = false;
    saveBest(this.score);
    updateHud(this);
    $('pause').disabled = true;
    showOverlay(
      won ? 'Патрулът е спасен!' : 'Край на полета.',
      won ? `Издържа цялата смяна и събра ${this.score} точки. Земята е в безопасност.` : `Събра ${this.score} точки. Време е за нов полет.`,
      'Нов полет'
    );
    $('primary').focus({ preventScroll: true });
  }

  spawnRock() {
    const radius = 13 + Math.random() * 12;
    this.rocks.push({
      x: 28 + Math.random() * (WIDTH - 56),
      y: -radius,
      radius,
      vx: (Math.random() - .5) * 70,
      vy: 145 + this.elapsed * 2.8 + Math.random() * 50,
      turn: Math.random() * Math.PI,
      spin: (Math.random() - .5) * 2.2,
      crater: Math.random()
    });
  }

  spawnSpark() {
    this.sparks.push({
      x: 32 + Math.random() * (WIDTH - 64),
      y: -18,
      phase: Math.random() * Math.PI * 2,
      vy: 105 + Math.random() * 35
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
    this.draw(time);
  }

  updateRun(dt) {
    this.elapsed += dt;
    this.timeLeft = Math.max(0, RUN_SECONDS - this.elapsed);
    if (this.timeLeft <= 0) {
      this.finish(true);
      return;
    }

    const horizontal = Number(this.keys.right.isDown || this.keys.d.isDown) - Number(this.keys.left.isDown || this.keys.a.isDown);
    const vertical = Number(this.keys.down.isDown || this.keys.s.isDown) - Number(this.keys.up.isDown || this.keys.w.isDown);
    if (horizontal || vertical) {
      const length = Math.hypot(horizontal, vertical);
      this.player.x += horizontal / length * 300 * dt;
      this.player.y += vertical / length * 300 * dt;
    } else if (this.pointerActive) {
      const easing = Math.min(1, dt * 9);
      this.player.x += (this.target.x - this.player.x) * easing;
      this.player.y += (this.target.y - this.player.y) * easing;
    }
    this.player.x = Phaser.Math.Clamp(this.player.x, 34, WIDTH - 34);
    this.player.y = Phaser.Math.Clamp(this.player.y, 94, HEIGHT - 34);

    this.rockClock += dt;
    const rockDelay = Math.max(.38, .92 - this.elapsed * .007);
    while (this.rockClock >= rockDelay) {
      this.rockClock -= rockDelay;
      this.spawnRock();
    }
    this.sparkClock += dt;
    if (this.sparkClock >= 1.18) {
      this.sparkClock = 0;
      this.spawnSpark();
    }

    this.invulnerable = Math.max(0, this.invulnerable - dt);
    for (let i = this.rocks.length - 1; i >= 0; i--) {
      const rock = this.rocks[i];
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.turn += rock.spin * dt;
      if (rock.x < rock.radius || rock.x > WIDTH - rock.radius) rock.vx *= -1;
      if (rock.y - rock.radius > HEIGHT + 15) {
        this.rocks.splice(i, 1);
        continue;
      }
      if (this.invulnerable === 0 && Math.hypot(rock.x - this.player.x, rock.y - this.player.y) < rock.radius + 22) {
        this.rocks.splice(i, 1);
        this.lives--;
        this.invulnerable = 1.15;
        this.burst(this.player.x, this.player.y, 0xe9c987, 15);
        updateHud(this);
        if (this.lives <= 0) {
          this.finish(false);
          return;
        }
      }
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const spark = this.sparks[i];
      spark.y += spark.vy * dt;
      spark.phase += dt * 3.2;
      if (spark.y > HEIGHT + 20) {
        this.sparks.splice(i, 1);
        continue;
      }
      if (Math.hypot(spark.x - this.player.x, spark.y - this.player.y) < 30) {
        this.sparks.splice(i, 1);
        this.score += 10;
        saveBest(this.score);
        this.burst(spark.x, spark.y, 0xe9c987, 8);
      }
    }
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

  draw(time) {
    const g = this.art;
    g.clear();
    for (const spark of this.sparks) {
      const pulse = 1 + Math.sin(spark.phase) * .16;
      g.fillStyle(0xe9c987, .12).fillCircle(spark.x, spark.y, 20 * pulse);
      g.fillStyle(0xf6d994, .95).fillCircle(spark.x, spark.y, 6 * pulse);
      g.fillStyle(0xfff2c5, .9).fillCircle(spark.x - 1.5, spark.y - 2, 2);
      g.lineStyle(1.5, 0xffe6a3, .75);
      g.lineBetween(spark.x, spark.y - 12, spark.x, spark.y - 8);
      g.lineBetween(spark.x, spark.y + 8, spark.x, spark.y + 12);
      g.lineBetween(spark.x - 12, spark.y, spark.x - 8, spark.y);
      g.lineBetween(spark.x + 8, spark.y, spark.x + 12, spark.y);
    }
    for (const rock of this.rocks) {
      const { x, y, radius, turn, crater } = rock;
      g.fillStyle(0x777583, .14).fillCircle(x, y, radius + 8);
      g.fillStyle(0x625e68).fillCircle(x, y, radius);
      g.fillStyle(0x85818a).fillCircle(x - Math.cos(turn) * radius * .25, y - Math.sin(turn) * radius * .25, radius * .67);
      g.fillStyle(0x393844, .75).fillCircle(x + Math.cos(turn + crater) * radius * .35, y + Math.sin(turn + crater) * radius * .3, radius * .2);
      g.fillStyle(0x4c4955, .85).fillCircle(x - Math.cos(turn + 1.4) * radius * .38, y + Math.sin(turn + 1.4) * radius * .22, radius * .13);
      g.lineStyle(1, 0xb9a999, .32).strokeCircle(x, y, radius);
    }
    for (const particle of this.particles) {
      g.fillStyle(particle.color, particle.life / particle.maxLife).fillCircle(particle.x, particle.y, 2.2 * particle.life / particle.maxLife);
    }

    const { x, y } = this.player;
    const flashing = this.invulnerable > 0 && Math.floor(time / 90) % 2 === 0;
    if (flashing) return;
    g.fillStyle(0xe9c987, .08).fillEllipse(x, y + 14, 78, 28);
    g.fillStyle(0x9ba5a4).fillEllipse(x, y + 3, 54, 17);
    g.fillStyle(0xe9c987).fillEllipse(x, y, 44, 13);
    g.fillStyle(0x8db8ad).fillEllipse(x, y - 8, 29, 19);
    g.fillStyle(0xd1f3df).fillEllipse(x, y - 9, 17, 12);
    g.fillStyle(0xf7de9b).fillCircle(x - 15, y + 1, 2.7);
    g.fillStyle(0xf3a5a0).fillCircle(x, y + 3, 2.7);
    g.fillStyle(0xa8bded).fillCircle(x + 15, y + 1, 2.7);
    g.lineStyle(1, 0xffffff, .3).lineBetween(x - 17, y - 1, x + 17, y - 1);
  }
}

if (typeof Phaser === 'undefined') {
  showOverlay('Няма връзка с хангара.', 'Играта не успя да се зареди. Презареди страницата, за да опиташ отново.', 'Презареди');
  $('primary').addEventListener('click', () => window.location.reload());
  $('secondary').classList.add('hidden');
} else {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'board',
    width: WIDTH,
    height: HEIGHT,
    backgroundColor: '#0d1420',
    antialias: true,
    scene: [UfoPatrolScene],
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
      showOverlay('Патрулът започва.', 'Пилотирай чинията, събирай звездни искри и оцелей 60 секунди. Три удара — и се връщаш в хангара.', 'Да излитаме', 'Как се играе');
    } else if (sceneRef.mode === 'paused') sceneRef.startRun();
  });
  $('pause').addEventListener('click', () => sceneRef?.togglePause());
  $('restart').addEventListener('click', () => sceneRef?.startRun());
  window.ufoState = () => sceneRef ? {
    mode: sceneRef.mode,
    score: sceneRef.score,
    lives: sceneRef.lives,
    timeLeft: sceneRef.timeLeft,
    player: { ...sceneRef.player },
    rocks: sceneRef.rocks.length,
    sparks: sceneRef.sparks.length
  } : null;
}
