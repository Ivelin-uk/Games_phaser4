import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import forestPreview from '../../dist/previews/forest.svg';
import snakePreview from '../../dist/previews/snake.svg';
import breakoutPreview from '../../dist/previews/breakout.svg';
import ufoPreview from '../../dist/previews/ufo.svg';
import chessPreview from '../../dist/previews/chess.svg';
import tidyPreview from '../../dist/previews/tidy.svg';
import './styles.css';

type Account = { username: string } | null;

type Game = {
  title: string;
  category: string;
  categoryKey: string;
  description: string;
  meta: string;
  href: string;
  accent: string;
  preview: string;
};

const games: Game[] = [
  { title: 'Moss & Spark', category: 'Платформена', categoryKey: 'platform', description: 'Една малка искра в тъмната гора.', meta: '3 нива', href: '/games/moss-and-spark/', accent: '#a8e7c7', preview: forestPreview },
  { title: 'Neon Snake', category: 'Змия', categoryKey: 'snake', description: 'Събирай искри и надминвай рекорда си.', meta: 'Безкрайна', href: '/games/neon-snake/', accent: '#b3d4f1', preview: snakePreview },
  { title: 'Orbit Breaker', category: 'Разбиване', categoryKey: 'breaker', description: 'Разбий орбиталните блокове.', meta: '3 сектора', href: '/games/orbit-breaker/', accent: '#f3b4a3', preview: breakoutPreview },
  { title: 'UFO Patrol', category: 'Патрул', categoryKey: 'patrol', description: 'Избягвай астероиди и събирай искри.', meta: '60 секунди', href: '/games/ufo-patrol/', accent: '#e9c987', preview: ufoPreview },
  { title: 'Playroom Chess', category: 'Стратегия', categoryKey: 'strategy', description: 'Онлайн шах с профил и приятели.', meta: '1 срещу 1', href: '/games/online-chess/', accent: '#d7c49a', preview: chessPreview },
  { title: 'Night Shift', category: 'Почистване', categoryKey: 'cleanup', description: 'Почисти супермаркета с професионална машина.', meta: '60 секунди', href: '/games/tidy-bot/', accent: '#9fd6e8', preview: tidyPreview }
];

function App() {
  const [account, setAccount] = useState<Account>(null);
  const [filter, setFilter] = useState('all');
  const [authOpen, setAuthOpen] = useState(false);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/auth/me', { credentials: 'include' })
      .then(async response => response.ok ? response.json() : null)
      .then(data => setAccount(data?.username ? data : null))
      .finally(() => setLoading(false));
  }, []);

  async function submitAuth(event: React.FormEvent) {
    event.preventDefault();
    setMessage('');
    const response = await fetch(`/api/auth/${mode}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await response.json();
    if (!response.ok) {
      setMessage(data.error || 'Неуспешно входно действие.');
      return;
    }
    setAccount({ username: data.username });
    setPassword('');
    setAuthOpen(false);
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    setAccount(null);
  }

  const visibleGames = filter === 'all' ? games : games.filter(game => game.categoryKey === filter);

  return (
    <div className="shell">
      <header className="header">
        <a className="brand" href="/" aria-label="Playroom"><span className="brand-mark">◆</span> playroom<span>.</span></a>
        <nav aria-label="Основна навигация">
          <a className="nav-active" href="#collection">Колекцията</a>
          {account ? (
            <button className="account-button" type="button" onClick={logout}>{account.username} · Изход</button>
          ) : (
            <button className="account-button" type="button" onClick={() => setAuthOpen(true)}>Вход</button>
          )}
        </nav>
      </header>

      <main>
        <section className="hero">
          <div>
            <span className="eyebrow">◆ ТВОЯТА МАЛКА АРКАДА</span>
            <h1>На какво ти<br />се <em>играе днес?</em></h1>
            <p>Избери малко приключение или нов рекорд.</p>
          </div>
          <div className="hero-status">
            {loading ? 'Проверяваме профила…' : account ? `Добре дошъл, ${account.username}` : 'Влез, за да запазиш своя профил'}
          </div>
        </section>

        <section className="collection" id="collection">
          <div className="collection-toolbar">
            <div className="collection-heading">
              <h2>Твоята колекция</h2>
              <span>{visibleGames.length} {visibleGames.length === 1 ? 'игра' : 'игри'}</span>
            </div>
            <div className="filters" role="group" aria-label="Филтър по категория">
              <span className="filters-label">Категория:</span>
              {[
                ['all', 'Всички'], ['platform', 'Платформена'], ['snake', 'Змия'],
                ['breaker', 'Разбиване'], ['patrol', 'Патрул'], ['strategy', 'Стратегия'], ['cleanup', 'Почистване']
              ].map(([key, label]) => (
                <button key={key} className={filter === key ? 'active' : ''} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>
              ))}
            </div>
          </div>

          <div className="games-grid">
            {visibleGames.map(game => (
              <a className="game-card" href={game.href} key={game.title} data-category={game.categoryKey}>
                <div className="game-art">
                  <img src={game.preview} alt="" />
                  <span className="art-tag">{game.category}</span>
                </div>
                <div className="card-content">
                  <div className="card-meta"><span>{game.category}</span><span>·</span><span>{game.meta}</span></div>
                  <h3>{game.title}</h3>
                  <p>{game.description}</p>
                  <span className="play-button" style={{ background: game.accent }}>Играй ▶</span>
                </div>
              </a>
            ))}
          </div>
        </section>
      </main>

      <footer className="footer">
        <div><strong>playroom<span>.</span></strong><p>Твоята малка аркада в браузъра.</p></div>
        <a href="#collection">Към игрите ↑</a>
      </footer>

      {authOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={event => {
          if (event.target === event.currentTarget) setAuthOpen(false);
        }}>
          <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
            <button className="modal-close" type="button" aria-label="Затвори" onClick={() => setAuthOpen(false)}>×</button>
            <span className="eyebrow">PLAYROOM ПРОФИЛ</span>
            <h2 id="auth-title">{mode === 'login' ? 'Вход' : 'Регистрация'}</h2>
            <div className="auth-tabs">
              <button className={mode === 'login' ? 'active' : ''} type="button" onClick={() => { setMode('login'); setMessage(''); }}>Вход</button>
              <button className={mode === 'register' ? 'active' : ''} type="button" onClick={() => { setMode('register'); setMessage(''); }}>Регистрация</button>
            </div>
            <form onSubmit={submitAuth}>
              <label>Потребителско име
                <input value={username} onChange={event => setUsername(event.target.value)} minLength={3} maxLength={24} autoComplete="username" required />
              </label>
              <label>Парола
                <input type="password" value={password} onChange={event => setPassword(event.target.value)} minLength={8} maxLength={128} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required />
              </label>
              {message && <p className="auth-message" role="alert">{message}</p>}
              <button className="auth-submit" type="submit">{mode === 'login' ? 'Влез' : 'Създай профил'}</button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode><App /></React.StrictMode>
);
