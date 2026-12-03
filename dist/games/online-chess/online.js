import { SUPABASE_ANON_KEY, SUPABASE_URL } from './online-config.js';

const $ = id => document.getElementById(id);
const configured = /^https:\/\//.test(SUPABASE_URL)
  && !SUPABASE_URL.includes('YOUR_')
  && Boolean(SUPABASE_ANON_KEY)
  && !SUPABASE_ANON_KEY.includes('YOUR_');
let supabase;
let Chess;
let currentUserId = null;
let profile = null;
let friends = [];
let currentChatFriend = null;
let currentGame = null;
let currentMoves = [];
let selectedSquare = null;
let socialChannel = null;
let gameChannel = null;

function setStatus(message = '', isError = false) {
  const status = $('connection-status');
  status.textContent = message;
  status.classList.toggle('error', isError);
}

function showError(context, error) {
  console.error(context, error);
  setStatus(`${context}: ${error?.message || 'Възникна неочаквана грешка.'}`, true);
}

function node(tag, className = '', text = '') {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (text) result.textContent = text;
  return result;
}

function actionButton(label, className, action) {
  const button = node('button', className, label);
  button.type = 'button';
  button.addEventListener('click', () => {
    void action().catch(error => showError('Действието не беше изпълнено', error));
  });
  return button;
}

function addEmptyMessage(container, message) {
  container.replaceChildren(node('p', 'empty-note', message));
}

function listen(id, eventName, context, handler) {
  $(id).addEventListener(eventName, event => {
    void Promise.resolve()
      .then(() => handler(event))
      .catch(error => showError(context, error));
  });
}

async function getProfiles(ids) {
  const uniqueIds = [...new Set(ids.filter(Boolean))];
  if (!uniqueIds.length) return [];
  const { data, error } = await supabase
    .from('profiles')
    .select('id, handle, display_name')
    .in('id', uniqueIds);
  if (error) throw error;
  return data;
}

function profileLabel(user) {
  return `${user.display_name} · @${user.handle}`;
}

function setFriendOptions(select, selectedValue = '') {
  const placeholder = select.id === 'chat-friend' ? 'Избери приятел за разговор' : 'Избери приятел';
  select.replaceChildren(new Option(placeholder, ''));
  for (const friend of friends) {
    select.add(new Option(profileLabel(friend), friend.id));
  }
  if (friends.some(friend => friend.id === selectedValue)) select.value = selectedValue;
}

async function loadProfile() {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, handle, display_name')
    .eq('id', currentUserId)
    .single();
  if (error) throw error;
  profile = data;
  $('welcome-name').textContent = profile.display_name;
  $('profile-title').textContent = profile.display_name;
  $('account-handle').textContent = `@${profile.handle}`;
  $('display-name').value = profile.display_name;
  $('handle').value = profile.handle;
}

async function loadFriendsAndRequests() {
  const [friendResult, requestResult] = await Promise.all([
    supabase.from('friendships').select('friend_id').eq('user_id', currentUserId),
    supabase.from('friend_requests').select('id, sender_id, receiver_id, status, created_at')
      .or(`sender_id.eq.${currentUserId},receiver_id.eq.${currentUserId}`)
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
  ]);
  if (friendResult.error) throw friendResult.error;
  if (requestResult.error) throw requestResult.error;

  const requestRows = requestResult.data;
  const users = await getProfiles([
    ...friendResult.data.map(item => item.friend_id),
    ...requestRows.map(item => item.sender_id),
    ...requestRows.map(item => item.receiver_id)
  ]);
  const byId = new Map(users.map(user => [user.id, user]));
  friends = friendResult.data.map(item => byId.get(item.friend_id)).filter(Boolean);
  setFriendOptions($('challenge-friend'), $('challenge-friend').value);
  setFriendOptions($('chat-friend'), currentChatFriend);

  const friendList = $('friend-list');
  friendList.replaceChildren();
  if (!friends.length) addEmptyMessage(friendList, 'Добави приятел по потребителско име.');
  for (const friend of friends) {
    const row = node('div', 'list-row');
    const label = node('div');
    label.append(node('strong', '', friend.display_name), node('small', '', `@${friend.handle}`));
    row.append(label, node('span', 'status-chip', 'Приятели'));
    friendList.append(row);
  }

  const incoming = requestRows.filter(item => item.receiver_id === currentUserId);
  const requestList = $('friend-requests');
  requestList.replaceChildren();
  if (!incoming.length) addEmptyMessage(requestList, 'Няма нови покани.');
  for (const request of incoming) {
    const sender = byId.get(request.sender_id);
    if (!sender) continue;
    const row = node('div', 'list-row');
    const label = node('div');
    label.append(node('strong', '', sender.display_name), node('small', '', `@${sender.handle}`));
    const actions = node('div', 'row-actions');
    actions.append(
      actionButton('Приеми', 'accept', async () => {
      const { error } = await supabase.rpc('respond_to_friend_request', {
        p_request_id: request.id,
        p_status: 'accepted'
      });
        if (error) throw error;
        setStatus(`Вече сте приятели с @${sender.handle}.`);
        await refreshSocial();
      }),
      actionButton('Откажи', '', async () => {
      const { error } = await supabase.rpc('respond_to_friend_request', {
        p_request_id: request.id,
        p_status: 'declined'
      });
        if (error) throw error;
        await refreshSocial();
      })
    );
    row.append(label, actions);
    requestList.append(row);
  }
}

async function loadChallenges() {
  const { data: challenges, error } = await supabase
    .from('chess_challenges')
    .select('id, challenger_id, challenged_id, game_id, status, created_at')
    .or(`challenger_id.eq.${currentUserId},challenged_id.eq.${currentUserId}`)
    .order('created_at', { ascending: false })
    .limit(30);
  if (error) throw error;
  const users = await getProfiles(challenges.flatMap(item => [item.challenger_id, item.challenged_id]));
  const byId = new Map(users.map(user => [user.id, user]));
  const list = $('challenge-list');
  list.replaceChildren();
  if (!challenges.length) addEmptyMessage(list, 'Предизвикай приятел, за да започнете.');

  for (const challenge of challenges) {
    const incoming = challenge.challenged_id === currentUserId;
    const otherPlayer = byId.get(incoming ? challenge.challenger_id : challenge.challenged_id);
    const row = node('div', 'list-row');
    const label = node('div');
    label.append(
      node('strong', '', otherPlayer ? profileLabel(otherPlayer) : 'Играч'),
      node('small', '', incoming ? 'Покана към теб' : 'Изпратена покана')
    );
    const actions = node('div', 'row-actions');
    if (challenge.status === 'pending' && incoming) {
      actions.append(
        actionButton('Играй', 'accept', async () => {
          const { data, error: acceptError } = await supabase.rpc('accept_chess_challenge', {
            p_challenge_id: challenge.id
          });
          if (acceptError) throw acceptError;
          await refreshSocial();
          await openGame(data);
        }),
        actionButton('Откажи', '', async () => {
          const { error: declineError } = await supabase.rpc('decline_chess_challenge', {
            p_challenge_id: challenge.id
          });
          if (declineError) throw declineError;
          await refreshSocial();
        })
      );
    } else if (challenge.status === 'accepted' && challenge.game_id) {
      actions.append(actionButton('Отвори партията', 'accept', async () => openGame(challenge.game_id)));
    } else {
      const state = challenge.status === 'pending' ? 'Чака отговор' : 'Отказана';
      actions.append(node('span', 'status-chip', state));
    }
    row.append(label, actions);
    list.append(row);
  }
}

async function loadActivities() {
  const { data: activities, error } = await supabase
    .from('activities')
    .select('id, actor_id, kind, details, created_at')
    .order('created_at', { ascending: false })
    .limit(25);
  if (error) throw error;
  const users = await getProfiles(activities.map(item => item.actor_id));
  const byId = new Map(users.map(user => [user.id, user]));
  const list = $('activity-list');
  list.replaceChildren();
  if (!activities.length) addEmptyMessage(list, 'Активността на приятелите ти ще се показва тук.');
  for (const activity of activities) {
    const actor = byId.get(activity.actor_id);
    const row = node('div', 'activity-row');
    row.append(node('span', 'activity-dot', '✦'));
    const content = node('div');
    content.append(node('p', '', `${actor?.display_name || 'Играч'}: ${activity.details}`));
    const time = node('time', '', new Date(activity.created_at).toLocaleString('bg-BG', {
      dateStyle: 'medium',
      timeStyle: 'short'
    }));
    content.append(time);
    row.append(content);
    list.append(row);
  }
}

async function refreshSocial() {
  await Promise.all([loadFriendsAndRequests(), loadChallenges(), loadActivities()]);
}

function renderMessages(messages) {
  const container = $('chat-messages');
  container.replaceChildren();
  if (!currentChatFriend) {
    addEmptyMessage(container, 'Личният чат е достъпен между приети приятели.');
    return;
  }
  if (!messages.length) {
    addEmptyMessage(container, 'Започни разговора с кратко съобщение.');
    return;
  }
  for (const message of messages) {
    const bubble = node('div', `chat-bubble${message.sender_id === currentUserId ? ' mine' : ''}`);
    bubble.append(node('span', '', message.body));
    bubble.append(node('time', '', new Date(message.created_at).toLocaleTimeString('bg-BG', {
      hour: '2-digit',
      minute: '2-digit'
    })));
    container.append(bubble);
  }
  container.scrollTop = container.scrollHeight;
}

async function loadMessages() {
  if (!currentChatFriend) {
    renderMessages([]);
    return;
  }
  const friendId = currentChatFriend;
  const { data, error } = await supabase
    .from('messages')
    .select('id, sender_id, recipient_id, body, created_at')
    .or(`and(sender_id.eq.${currentUserId},recipient_id.eq.${friendId}),and(sender_id.eq.${friendId},recipient_id.eq.${currentUserId})`)
    .order('created_at', { ascending: true })
    .limit(100);
  if (error) throw error;
  if (friendId === currentChatFriend) renderMessages(data);
}

async function loadGameMoves(gameId) {
  const { data, error } = await supabase.from('chess_moves')
    .select('ply, player_id, from_square, to_square, san, created_at')
    .eq('game_id', gameId)
    .order('ply', { ascending: true });
  if (error) throw error;
  if (!currentGame || currentGame.id !== gameId) return;
  currentMoves = data;
  renderMoves();
}

function renderMoves() {
  const list = $('move-list');
  list.replaceChildren();
  if (!currentMoves.length) {
    list.append(node('li', '', 'Първият ход започва партията.'));
    return;
  }
  for (const move of currentMoves) {
    const player = move.ply % 2 === 1 ? 'Бели' : 'Черни';
    list.append(node('li', '', `${player}: ${move.san}`));
  }
}

function renderChessStatus(chess) {
  const status = $('chess-status');
  status.classList.remove('error');
  if (currentGame.status === 'completed') {
    status.textContent = currentGame.result === 'draw'
      ? 'Партията завърши реми.'
      : currentGame.winner_id === currentUserId ? 'Победа! Добра партия.' : 'Партията приключи. Опитай отново!';
  } else {
    const myColor = currentGame.white_player === currentUserId ? 'w' : 'b';
    status.textContent = chess.turn() === myColor ? 'Твой ход.' : 'Чакаме хода на противника.';
  }
}

function renderBoard() {
  if (!currentGame || !Chess) return;
  const chess = new Chess(currentGame.fen);
  renderChessStatus(chess);
  const board = $('chess-board');
  board.replaceChildren();
  const myColor = currentGame.white_player === currentUserId ? 'w' : 'b';
  const files = myColor === 'w' ? 'abcdefgh' : 'hgfedcba';
  const ranks = myColor === 'w' ? '87654321' : '12345678';
  const legalMoves = selectedSquare ? chess.moves({ square: selectedSquare, verbose: true }) : [];
  const targets = new Set(legalMoves.map(move => move.to));
  const lastMove = currentMoves.at(-1);
  const symbols = {
    wk: '♔', wq: '♕', wr: '♖', wb: '♗', wn: '♘', wp: '♙',
    bk: '♚', bq: '♛', br: '♜', bb: '♝', bn: '♞', bp: '♟'
  };
  const names = { k: 'цар', q: 'ферзь', r: 'топ', b: 'офицер', n: 'кон', p: 'пешка' };
  for (const rankChar of ranks) {
    for (const file of files) {
      const square = `${file}${rankChar}`;
      const piece = chess.get(square);
      const row = 8 - Number(rankChar);
      const column = 'abcdefgh'.indexOf(file);
      const color = (row + column) % 2 === 0 ? 'dark' : 'light';
      const classes = ['square', color];
      if (piece) classes.push(piece.color === 'w' ? 'white-piece' : 'black-piece');
      if (selectedSquare === square) classes.push('selected');
      if (targets.has(square)) classes.push('target');
      if (lastMove && (lastMove.from_square === square || lastMove.to_square === square)) classes.push('last-move');
      if (piece) {
        const gameCopy = new Chess(currentGame.fen);
        if (piece.type === 'k' && gameCopy.isCheck() && gameCopy.turn() === piece.color) classes.push('in-check');
      }
      const button = node('button', classes.join(' '), piece ? symbols[`${piece.color}${piece.type}`] : '');
      button.type = 'button';
      button.dataset.square = square;
      button.setAttribute('role', 'gridcell');
      button.setAttribute('aria-label', piece ? `${square}, ${piece.color === 'w' ? 'бял' : 'черен'} ${names[piece.type]}` : square);
      button.classList.toggle('has-piece', Boolean(piece));
      button.addEventListener('click', () => { void selectSquare(square).catch(error => showError('Ходът не беше изпратен', error)); });
      board.append(button);
    }
  }
}

async function openGame(gameId) {
  const { data, error } = await supabase.from('chess_games').select('*').eq('id', gameId).single();
  if (error) throw error;
  currentGame = data;
  selectedSquare = null;
  currentMoves = [];
  $('chess-area').classList.remove('hidden');
  if (gameChannel) {
    await supabase.removeChannel(gameChannel);
    gameChannel = null;
  }
  await loadGameMoves(gameId);
  renderBoard();
  gameChannel = supabase.channel(`chess-game-${gameId}`)
    .on('postgres_changes', {
      event: 'UPDATE', schema: 'public', table: 'chess_games', filter: `id=eq.${gameId}`
    }, payload => {
      currentGame = payload.new;
      selectedSquare = null;
      renderBoard();
      void loadGameMoves(gameId).catch(error => showError('Ходовете не се заредиха', error));
    })
    .on('postgres_changes', {
      event: 'INSERT', schema: 'public', table: 'chess_moves', filter: `game_id=eq.${gameId}`
    }, () => {
      void loadGameMoves(gameId).catch(error => showError('Ходовете не се заредиха', error));
    })
    .subscribe();
  $('chess-area').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function selectSquare(square) {
  if (!currentGame || currentGame.status !== 'active') return;
  const chess = new Chess(currentGame.fen);
  const myColor = currentGame.white_player === currentUserId ? 'w' : 'b';
  if (chess.turn() !== myColor) {
    setStatus('Изчакай хода на противника.');
    return;
  }
  const piece = chess.get(square);
  if (selectedSquare) {
    const move = chess.moves({ square: selectedSquare, verbose: true })
      .find(candidate => candidate.to === square);
    if (move) {
      await submitMove(selectedSquare, square, move.promotion || 'q');
      return;
    }
  }
  if (piece?.color === myColor) {
    selectedSquare = square;
    renderBoard();
  } else {
    selectedSquare = null;
    renderBoard();
  }
}

async function submitMove(from, to, promotion) {
  $('chess-board').setAttribute('aria-busy', 'true');
  setStatus('Изпращане на хода…');
  try {
    const { error } = await supabase.functions.invoke('play-chess-move', {
      body: { game_id: currentGame.id, from, to, promotion, expected_version: currentGame.version }
    });
    if (error) throw error;
    selectedSquare = null;
    await openGame(currentGame.id);
    setStatus('');
  } catch (error) {
    $('chess-status').textContent = error.message || 'Ходът не беше приет.';
    $('chess-status').classList.add('error');
    if (error.context?.status === 409) await openGame(currentGame.id);
    else showError('Ходът не беше приет', error);
  } finally {
    $('chess-board').removeAttribute('aria-busy');
  }
}

function subscribeToSocial() {
  if (socialChannel) void supabase.removeChannel(socialChannel);
  socialChannel = supabase.channel(`social-${currentUserId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'friend_requests' }, () => {
      void refreshSocial().catch(error => showError('Поканите не се обновиха', error));
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, () => {
      void refreshSocial().catch(error => showError('Списъкът с приятели не се обнови', error));
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chess_challenges' }, () => {
      void loadChallenges().catch(error => showError('Предизвикателствата не се обновиха', error));
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activities' }, () => {
      void loadActivities().catch(error => showError('Активността не се обнови', error));
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, payload => {
      const other = payload.new.sender_id === currentUserId ? payload.new.recipient_id : payload.new.sender_id;
      if (other === currentChatFriend) void loadMessages().catch(error => showError('Съобщенията не се заредиха', error));
    })
    .subscribe();
}

async function applySession(session) {
  const nextId = session?.user?.id ?? null;
  if (nextId === currentUserId) return;
  currentUserId = nextId;
  currentChatFriend = null;
  currentGame = null;
  $('chess-area').classList.add('hidden');
  if (gameChannel) {
    await supabase.removeChannel(gameChannel);
    gameChannel = null;
  }
  if (socialChannel) {
    await supabase.removeChannel(socialChannel);
    socialChannel = null;
  }
  if (!currentUserId) {
    profile = null;
    friends = [];
    $('signed-in').classList.add('hidden');
    $('signed-out').classList.remove('hidden');
    $('account-controls').classList.add('hidden');
    return;
  }
  $('signed-out').classList.add('hidden');
  $('signed-in').classList.remove('hidden');
  $('account-controls').classList.remove('hidden');
  await loadProfile();
  await refreshSocial();
  subscribeToSocial();
  setStatus('Свързан си. Избери приятел и започни партия.');
}

async function initialize() {
  if (!configured) {
    $('setup-notice').classList.remove('hidden');
    $('google-login').disabled = true;
    setStatus('Онлайн режимът чака настройка на Supabase.');
    return;
  }
  try {
    const [{ createClient }, chessModule] = await Promise.all([
      import('https://esm.sh/@supabase/supabase-js@2'),
      import('https://esm.sh/chess.js@1.4.0')
    ]);
    Chess = chessModule.Chess;
    supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    supabase.auth.onAuthStateChange((_event, session) => {
      queueMicrotask(() => {
        void applySession(session).catch(error => showError('Профилът не се зареди', error));
      });
    });
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    await applySession(data.session);
    listen('google-login', 'click', 'Входът не беше започнат', async () => {
      const redirectTo = new URL('./index.html', window.location.href).href;
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo }
      });
      if (authError) throw authError;
    });
    listen('signout-button', 'click', 'Излизането не беше изпълнено', async () => {
      const { error: signoutError } = await supabase.auth.signOut();
      if (signoutError) throw signoutError;
      setStatus('Излезе от профила си.');
    });
    listen('profile-form', 'submit', 'Профилът не беше запазен', async event => {
      event.preventDefault();
      const handle = $('handle').value.trim().toLowerCase();
      const displayName = $('display-name').value.trim();
      if (!/^[a-z0-9_]{3,24}$/.test(handle)) {
        setStatus('Потребителското име трябва да е 3–24 малки латински букви, цифри или _.', true);
        return;
      }
      const { error: profileError } = await supabase.from('profiles')
        .update({ handle, display_name: displayName })
        .eq('id', currentUserId);
      if (profileError) throw profileError;
      await loadProfile();
      setStatus('Профилът е запазен.');
    });
    listen('friend-form', 'submit', 'Поканата не беше изпратена', async event => {
      event.preventDefault();
      const handle = $('friend-handle').value.trim().toLowerCase();
      const { data: friend, error: lookupError } = await supabase.from('profiles')
        .select('id, handle, display_name').eq('handle', handle).maybeSingle();
      if (lookupError) throw lookupError;
      if (!friend) {
        setStatus('Не открих играч с това потребителско име.', true);
        return;
      }
      if (friend.id === currentUserId) {
        setStatus('Не можеш да изпратиш покана на себе си.', true);
        return;
      }
      const { error: requestError } = await supabase.from('friend_requests')
        .insert({ sender_id: currentUserId, receiver_id: friend.id });
      if (requestError) throw requestError;
      $('friend-handle').value = '';
      setStatus(`Поканата е изпратена на @${friend.handle}.`);
      await refreshSocial();
    });
    listen('challenge-form', 'submit', 'Предизвикателството не беше изпратено', async event => {
      event.preventDefault();
      const friendId = $('challenge-friend').value;
      if (!friendId) {
        setStatus('Избери приятел от списъка.', true);
        return;
      }
      const { error: challengeError } = await supabase.from('chess_challenges')
        .insert({ challenger_id: currentUserId, challenged_id: friendId });
      if (challengeError) throw challengeError;
      setStatus('Предизвикателството е изпратено.');
      await refreshSocial();
    });
    listen('chat-friend', 'change', 'Разговорът не се зареди', async event => {
      currentChatFriend = event.target.value || null;
      await loadMessages();
    });
    listen('chat-form', 'submit', 'Съобщението не беше изпратено', async event => {
      event.preventDefault();
      if (!currentChatFriend) {
        setStatus('Избери приятел, преди да изпратиш съобщение.', true);
        return;
      }
      const body = $('chat-message').value.trim();
      if (!body) return;
      const { error: messageError } = await supabase.from('messages').insert({
        sender_id: currentUserId,
        recipient_id: currentChatFriend,
        body
      });
      if (messageError) throw messageError;
      $('chat-message').value = '';
      await loadMessages();
    });
    listen('find-chess-friend', 'click', 'Не успях да отворя поканите', () => {
      $('challenge-panel').scrollIntoView({ behavior: 'smooth', block: 'center' });
      $('challenge-friend').focus({ preventScroll: true });
    });
    listen('close-game', 'click', 'Дъската не беше затворена', async () => {
      if (gameChannel) {
        await supabase.removeChannel(gameChannel);
        gameChannel = null;
      }
      currentGame = null;
      $('chess-area').classList.add('hidden');
    });
  } catch (error) {
    showError('Неуспешна връзка с онлайн услугата', error);
  }
}

if (!configured) {
  $('setup-notice').classList.remove('hidden');
  $('google-login').disabled = true;
  setStatus('Онлайн режимът чака настройка на Supabase.');
} else {
  void initialize();
}
