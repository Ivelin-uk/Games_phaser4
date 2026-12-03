const cards = [...document.querySelectorAll('.game-card')];
const filters = [...document.querySelectorAll('[data-filter]')];
for (const button of filters) button.addEventListener('click', () => {
  for (const filter of filters) { const active = filter === button; filter.classList.toggle('active', active); filter.setAttribute('aria-pressed', String(active)); }
  let count = 0;
  for (const card of cards) { card.hidden = button.dataset.filter !== 'all' && button.dataset.filter !== card.dataset.category; if (!card.hidden) count++; }
  document.getElementById('game-count').textContent = count === 1 ? '1 игра' : `${count} игри`;
});
document.getElementById('random-button').addEventListener('click', () => {
  const available = cards.filter(card => !card.hidden);
  location.href = available[Math.floor(Math.random() * available.length)].href;
});
const guide = document.getElementById('guide');
document.getElementById('how-button').addEventListener('click', () => guide.showModal());
for (const id of ['close-guide', 'guide-done']) document.getElementById(id).addEventListener('click', () => guide.close());
guide.addEventListener('click', event => { if (event.target === guide) { const r = guide.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) guide.close(); } });
for (const label of document.querySelectorAll('[data-best]')) {
  try {
    const saved = JSON.parse(localStorage.getItem(label.dataset.best));
    const score = label.dataset.best === 'moss-spark-best' ? saved?.gems : saved;
    if (Number.isFinite(score) && score > 0) { label.textContent = `Твоят рекорд: ${score} ${label.dataset.best === 'moss-spark-best' ? 'кристала' : 'точки'}`; label.hidden = false; }
  } catch {}
}
