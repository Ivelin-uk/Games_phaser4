export class SnakeState {
  constructor({ size = 20, random = Math.random } = {}) { this.size = size; this.random = random; this.reset(); }
  reset() {
    const y = Math.floor(this.size / 2), x = Math.min(7, this.size - 2);
    this.snake = Array.from({ length: Math.min(5, x + 1) }, (_, i) => ({ x: x - i, y }));
    this.direction = { x: 1, y: 0 }; this.queue = []; this.score = 0; this.mode = 'ready'; this.food = this.spawnFood();
  }
  start() { this.reset(); this.mode = 'playing'; }
  turn(x, y) {
    if (this.mode !== 'playing' || Math.abs(x) + Math.abs(y) !== 1 || this.queue.length >= 2) return false;
    const last = this.queue.at(-1) || this.direction;
    if ((last.x === x && last.y === y) || (last.x === -x && last.y === -y)) return false;
    this.queue.push({ x, y }); return true;
  }
  spawnFood() {
    const used = new Set(this.snake.map(p => `${p.x},${p.y}`));
    const free = [];
    for (let y = 0; y < this.size; y++) for (let x = 0; x < this.size; x++) if (!used.has(`${x},${y}`)) free.push({ x, y });
    return free.length ? free[Math.min(free.length - 1, Math.floor(this.random() * free.length))] : null;
  }
  step() {
    if (this.mode !== 'playing') return { ate: false, ended: false };
    if (this.queue.length) this.direction = this.queue.shift();
    const head = { x: this.snake[0].x + this.direction.x, y: this.snake[0].y + this.direction.y };
    const ate = head.x === this.food?.x && head.y === this.food?.y;
    const body = ate ? this.snake : this.snake.slice(0, -1);
    if (head.x < 0 || head.x >= this.size || head.y < 0 || head.y >= this.size || body.some(p => p.x === head.x && p.y === head.y)) {
      this.mode = 'over'; return { ate: false, ended: true };
    }
    this.snake.unshift(head);
    if (ate) { this.score += 10; this.food = this.spawnFood(); if (!this.food) this.mode = 'won'; }
    else this.snake.pop();
    return { ate, ended: this.mode === 'won' };
  }
}

function boot() {
  const $ = id => document.getElementById(id);
  const model = new SnakeState();
  const speeds = { easy: { delay: 195, label: 'Спокойно темпо' }, normal: { delay: 145, label: 'Ритмично темпо' }, fast: { delay: 95, label: 'Светкавично темпо' } };
  let speed = 'normal', scene, primaryAction, best = 0, pointerStart;
  try { best = Math.max(0, Number(localStorage.getItem('neon-snake-best')) || 0); } catch {}
  $('best').textContent = best;
  const cell = 26, offset = 60;
  const directions = { up: [0, -1], left: [-1, 0], down: [0, 1], right: [1, 0] };
  function announce(text) { $('announcement').textContent = text; }
  function updateScore() {
    $('score').textContent = model.score;
    if (model.score > best) { best = model.score; $('best').textContent = best; try { localStorage.setItem('neon-snake-best', String(best)); } catch {} }
  }
  function showOverlay(title, description, label, action, { chooseSpeed = false, secondary = false, symbol = '⌁' } = {}) {
    $('overlay-title').textContent = title; $('overlay-description').textContent = description;
    $('primary').textContent = label; $('symbol').textContent = symbol;
    $('speed').classList.toggle('hidden', !chooseSpeed); $('secondary').classList.toggle('hidden', !secondary);
    $('overlay').classList.remove('hidden'); primaryAction = action;
    requestAnimationFrame(() => $('primary').focus({ preventScroll: true }));
  }
  function start() {
    model.start(); updateScore(); if (scene) scene.accumulator = 0;
    $('overlay').classList.add('hidden'); $('pause').disabled = false; $('pause').textContent = 'Пауза';
    $('board').focus({ preventScroll: true }); announce('Нов опит. Използвай стрелките или W A S D.');
  }
  function resume() {
    if (model.mode !== 'paused') return;
    model.mode = 'playing'; if (scene) scene.accumulator = 0;
    $('overlay').classList.add('hidden'); $('pause').textContent = 'Пауза'; $('board').focus({ preventScroll: true });
  }
  function pause() {
    if (model.mode === 'paused') return resume();
    if (model.mode !== 'playing') return;
    model.mode = 'paused'; model.queue = []; $('pause').textContent = 'Продължи';
    showOverlay('Поеми си дъх.', 'Искрите ще те почакат.', 'Продължи', resume, { secondary: true, symbol: 'Ⅱ' });
  }
  function end() {
    $('pause').disabled = true; updateScore();
    const won = model.mode === 'won';
    showOverlay(won ? 'Цялата светлина е твоя.' : 'Опашката има последната дума.', `Събра ${model.score} точки. ${model.score >= best && model.score > 0 ? 'Това е твоят най-добър резултат!' : 'Следващият рекорд е на една искра разстояние.'}`, 'Още един опит', start, { chooseSpeed: true, symbol: won ? '✦' : '⌁' });
    announce(`Край на играта. ${model.score} точки.`);
  }
  class SnakeScene extends Phaser.Scene {
    constructor() { super('NeonSnake'); }
    create() {
      scene = this; this.accumulator = 0; this.grid = this.add.graphics(); this.art = this.add.graphics();
      this.grid.fillStyle(0x0d1a21).fillRect(0, 0, 640, 640);
      this.grid.lineStyle(1, 0x284138, .42);
      for (let i = 0; i <= 20; i++) { const p = offset + i * cell; this.grid.lineBetween(p, offset, p, offset + 520); this.grid.lineBetween(offset, p, offset + 520, p); }
      this.grid.lineStyle(2, 0x4c7660, .6).strokeRoundedRect(offset - 5, offset - 5, 530, 530, 9);
      for (const [x, y] of [[32, 32], [608, 32], [32, 608], [608, 608]]) this.grid.fillStyle(0x537a65, .6).fillCircle(x, y, 2);
    }
    update(time, delta) {
      if (model.mode === 'playing') {
        this.accumulator += Math.min(delta, 100);
        while (this.accumulator >= speeds[speed].delay && model.mode === 'playing') {
          this.accumulator -= speeds[speed].delay;
          const result = model.step();
          if (result.ate) { updateScore(); this.spark(model.snake[0]); }
          if (result.ended) { if (model.mode === 'over') this.cameras.main.shake(120, .004); end(); }
        }
      }
      this.draw(time);
    }
    spark(pos) {
      const x = offset + pos.x * cell + cell / 2, y = offset + pos.y * cell + cell / 2;
      for (let i = 0; i < 7; i++) {
        const dot = this.add.circle(x, y, 2 + Math.random() * 2, 0xffb49b).setDepth(5), angle = i / 7 * Math.PI * 2;
        this.tweens.add({ targets: dot, x: x + Math.cos(angle) * 32, y: y + Math.sin(angle) * 32, alpha: 0, scale: .2, duration: 380, onComplete: () => dot.destroy() });
      }
    }
    draw(time) {
      const g = this.art; g.clear();
      if (model.food) {
        const x = offset + model.food.x * cell + cell / 2, y = offset + model.food.y * cell + cell / 2;
        const pulse = 1 + Math.sin(time * .004) * .1;
        g.fillStyle(0xff9d82, .045).fillCircle(x, y, 27 * pulse);
        g.fillStyle(0xff9d82, .12).fillCircle(x, y, 17 * pulse);
        g.fillStyle(0xf3927f).fillCircle(x, y, 7.5 * pulse);
        g.fillStyle(0xffd0ac).fillCircle(x - 2, y - 2, 2.5);
        g.lineStyle(1, 0xffb39a, .7).lineBetween(x, y - 13, x, y - 10);
      }
      for (let i = model.snake.length - 1; i >= 0; i--) {
        const p = model.snake[i], x = offset + p.x * cell, y = offset + p.y * cell;
        const head = i === 0, alpha = head ? 1 : .55 + .35 * (1 - i / model.snake.length);
        g.fillStyle(0xa8e7c7, .07).fillRoundedRect(x - 3, y - 3, cell + 6, cell + 6, 9);
        g.fillStyle(head ? 0xc3f3d3 : 0x89d7aa, alpha).fillRoundedRect(x + 1.5, y + 1.5, cell - 3, cell - 3, 5);
        if (head) {
          const d = model.direction, perp = { x: -d.y, y: d.x };
          for (const sign of [-1, 1]) {
            const eyeX = x + 13 + d.x * 5 + perp.x * sign * 5, eyeY = y + 13 + d.y * 5 + perp.y * sign * 5;
            g.fillStyle(0x173b2c).fillCircle(eyeX, eyeY, 2.7); g.fillStyle(0xeaffec).fillCircle(eyeX + d.x * .8, eyeY + d.y * .8, .8);
          }
        }
      }
    }
  }
  new Phaser.Game({ type: Phaser.AUTO, parent: 'board', width: 640, height: 640, backgroundColor: '#0d1a21', antialias: true, scene: [SnakeScene], scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH }, render: { powerPreference: 'low-power' } });
  primaryAction = start;
  $('primary').addEventListener('click', () => primaryAction?.());
  $('secondary').addEventListener('click', start);
  $('pause').addEventListener('click', pause);
  $('restart').addEventListener('click', start);
  for (const button of document.querySelectorAll('[data-speed]')) {
    button.setAttribute('aria-pressed', String(button.dataset.speed === speed));
    button.addEventListener('click', () => {
      speed = button.dataset.speed;
      for (const other of document.querySelectorAll('[data-speed]')) { const active = other === button; other.classList.toggle('active', active); other.setAttribute('aria-pressed', String(active)); }
      $('speed-label').textContent = speeds[speed].label;
    });
  }
  const keyDirection = { ArrowUp: 'up', KeyW: 'up', ArrowLeft: 'left', KeyA: 'left', ArrowDown: 'down', KeyS: 'down', ArrowRight: 'right', KeyD: 'right' };
  window.addEventListener('keydown', event => {
    if (keyDirection[event.code]) { event.preventDefault(); if (!event.repeat) model.turn(...directions[keyDirection[event.code]]); }
    else if (event.code === 'Space' || event.code === 'Escape') {
      event.preventDefault(); if (event.repeat) return;
      if (event.code === 'Space' && (model.mode === 'ready' || model.mode === 'over' || model.mode === 'won')) start(); else pause();
    }
  });
  for (const button of document.querySelectorAll('[data-turn]')) button.addEventListener('pointerdown', event => { event.preventDefault(); model.turn(...directions[button.dataset.turn]); });
  $('board').addEventListener('pointerdown', event => {
    if (event.target.closest('button')) return;
    pointerStart = { x: event.clientX, y: event.clientY, id: event.pointerId };
    $('board').setPointerCapture(event.pointerId);
  });
  $('board').addEventListener('pointerup', event => {
    if (!pointerStart || pointerStart.id !== event.pointerId) return;
    const dx = event.clientX - pointerStart.x, dy = event.clientY - pointerStart.y; pointerStart = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) return;
    model.turn(...directions[Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')]);
  });
  $('board').addEventListener('pointercancel', () => { pointerStart = null; });
  window.addEventListener('blur', () => { if (model.mode === 'playing') pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && model.mode === 'playing') pause(); });
  window.addEventListener('error', () => { if (!scene) { $('overlay-description').textContent = 'Играта не успя да зареди. Презареди страницата, за да опиташ отново.'; $('primary').disabled = true; } });
}

if (typeof window !== 'undefined') boot();
