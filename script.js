// ── STATE ──────────────────────────────────────────────────────────────────
let balance           = 100.00;
let betAmount         = 0;
let currentCardData   = null;
let streak            = 0;
let currentMultiplier = 1.0;
let gameActive        = false;
let history           = [];

const SUITS      = ['♠','♣','♥','♦'];
const RANKS      = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const RANK_VALUES = { A:1,2:2,3:3,4:4,5:5,6:6,7:7,8:8,9:9,10:10,J:11,Q:12,K:13 };
const RED_SUITS  = ['♥','♦'];

// ── CARD UTILS ──────────────────────────────────────────────────────────────
function randomCard() {
  return {
    rank: RANKS[Math.floor(Math.random() * RANKS.length)],
    suit: SUITS[Math.floor(Math.random() * SUITS.length)]
  };
}

function cardValue(card) { return RANK_VALUES[card.rank]; }

function isRed(card) { return RED_SUITS.includes(card.suit); }

function renderCard(el, card) {
  el.className = 'playing-card animate-in' + (isRed(card) ? ' red-suit' : ' black-suit');
  el.innerHTML = `
    <div class="card-corner top-left"><div>${card.rank}</div><div>${card.suit}</div></div>
    <div class="card-center-suit">${card.suit}</div>
    <div class="card-corner bottom-right"><div>${card.rank}</div><div>${card.suit}</div></div>
  `;
}

function showFaceDown(el) {
  el.className = 'playing-card face-down';
  el.innerHTML = '';
}

// ── BET CONTROLS ────────────────────────────────────────────────────────────
function halveBet() {
  const el = document.getElementById('betInput');
  el.value = Math.max(0.50, parseFloat(el.value) / 2).toFixed(2);
}

function doubleBet() {
  const el = document.getElementById('betInput');
  el.value = Math.min(balance, parseFloat(el.value) * 2).toFixed(2);
}

function maxBet() {
  document.getElementById('betInput').value = balance.toFixed(2);
}

// ── GAME FLOW ────────────────────────────────────────────────────────────────
function startGame() {
  const raw = parseFloat(document.getElementById('betInput').value);
  if (isNaN(raw) || raw < 0.50) {
    document.getElementById('betError').textContent = 'Minimum bet is $0.50';
    return;
  }
  if (raw > balance) {
    document.getElementById('betError').textContent = 'Insufficient balance';
    return;
  }
  document.getElementById('betError').textContent = '';

  betAmount         = raw;
  balance          -= betAmount;
  streak            = 0;
  currentMultiplier = 1.0;
  gameActive        = true;

  currentCardData = randomCard();
  renderCard(document.getElementById('currentCard'), currentCardData);
  document.getElementById('currentCard').classList.add('current-card');
  showFaceDown(document.getElementById('deckCard'));

  setButtonsEnabled(true);
  setCashoutEnabled(false);
  switchToInGame();
  closeMobileSidebar();
  updateOdds();
  updateUI();
  document.getElementById('choiceHint').textContent = 'Will the next card be...';
}

function guess(dir) {
  if (!gameActive) return;
  setButtonsEnabled(false);
  setCashoutEnabled(false);
  document.getElementById('choiceHint').textContent = 'Drawing...';

  setTimeout(() => {
    const newCard  = randomCard();
    const prevVal  = cardValue(currentCardData);
    const newVal   = cardValue(newCard);
    const actualDir = newVal > prevVal ? 'higher' : newVal < prevVal ? 'lower' : 'equal';
    const correct   = actualDir === dir;
    const tie       = actualDir === 'equal';

    // Reveal drawn card
    renderCard(document.getElementById('deckCard'), newCard);
    setTimeout(() => {
      document.getElementById('deckCard').classList.add(correct ? 'win-glow' : 'lose-glow');
    }, 50);

    // Highlight chosen button
    const btnMap = { higher: 'btnHigher', equal: 'btnEqual', lower: 'btnLower' };
    const btn = document.getElementById(btnMap[dir]);
    btn.classList.add(correct ? 'selected-correct' : 'selected-wrong');

    if (correct) {
      const mult = tie ? 5.0 : 1.9;
      currentMultiplier *= mult;
      streak++;
      history.push('win');

      addHistoryDot(tie ? 'tie' : 'win', tie ? '=' : (dir === 'higher' ? '▲' : '▼'));
      showToast(tie ? '🎯 Exact match! 5×' : `✅ Correct! ×${mult}`, tie ? 'tie' : 'win');
      spawnFloat(`+$${(betAmount * currentMultiplier).toFixed(2)}`, true, btn);

      setTimeout(() => {
        renderCard(document.getElementById('currentCard'), newCard);
        document.getElementById('currentCard').classList.add('current-card');
        showFaceDown(document.getElementById('deckCard'));
        currentCardData = newCard;
        btn.classList.remove('selected-correct', 'selected-wrong');

        updateOdds();
        updateUI();
        setButtonsEnabled(true);
        setCashoutEnabled(true);
        document.getElementById('choiceHint').textContent = 'Will the next card be...';
      }, 1200);

    } else {
      streak = 0;
      history.push('lose');
      addHistoryDot('lose', '✕');
      showToast(`❌ Wrong! It was ${actualDir.toUpperCase()}`, 'lose');
      spawnFloat(`-$${betAmount.toFixed(2)}`, false, btn);

      gameActive = false;
      setTimeout(() => {
        btn.classList.remove('selected-correct', 'selected-wrong');
        showResult(false, newCard, actualDir);
      }, 1400);
    }
  }, 350);
}

function cashOut() {
  if (!gameActive) return;
  gameActive = false;
  const winnings = betAmount * currentMultiplier;
  balance += winnings;
  setButtonsEnabled(false);
  showResult(true, null, null, winnings);
}

function showResult(isWin, loseCard, loseDir, cashoutAmount) {
  // Clear any existing notification
  document.querySelectorAll('.result-notification').forEach(el => el.remove());

  const notif = document.createElement('div');
  notif.className = `result-notification ${isWin ? 'win' : 'lose'}`;

  if (isWin) {
    const net = cashoutAmount - betAmount;
    notif.innerHTML = `
      <div class="notif-icon">${streak >= 3 ? '🔥' : '💰'}</div>
      <div class="notif-body">
        <div class="notif-title">Cashed Out!</div>
        <div class="notif-amount">+$${cashoutAmount.toFixed(2)}</div>
        <div class="notif-sub">Net profit: +$${net.toFixed(2)} · Streak of ${streak}</div>
      </div>
    `;
  } else {
    notif.innerHTML = `
      <div class="notif-icon">💥</div>
      <div class="notif-body">
        <div class="notif-title">Busted!</div>
        <div class="notif-amount">-$${betAmount.toFixed(2)}</div>
        <div class="notif-sub">It was ${loseDir ? loseDir.toUpperCase() : ''} · Better luck next time</div>
      </div>
    `;
  }

  document.getElementById('notifAnchor').appendChild(notif);
  requestAnimationFrame(() => notif.classList.add('animate-in'));
  setTimeout(() => notif.remove(), 4200);

  switchToPreGame();
  updateUI();
}

// ── UI HELPERS ───────────────────────────────────────────────────────────────
function switchToInGame() {
  document.getElementById('preGamePanel').style.display = 'none';
  document.getElementById('inGamePanel').style.display  = 'block';
  document.getElementById('bottomCashoutBar').classList.add('visible');
  document.getElementById('deckCashoutBtn').classList.add('visible');
  const tog = document.getElementById('mobileSidebarToggle');
  if (tog) tog.classList.add('hidden');
}

function switchToPreGame() {
  document.getElementById('preGamePanel').style.display = 'block';
  document.getElementById('inGamePanel').style.display  = 'none';
  document.getElementById('bottomCashoutBar').classList.remove('visible');
  document.getElementById('deckCashoutBtn').classList.remove('visible');
  document.getElementById('deckCashoutBtn').disabled = true;
  const tog = document.getElementById('mobileSidebarToggle');
  if (tog) tog.classList.remove('hidden');
  setButtonsEnabled(false);
  showFaceDown(document.getElementById('currentCard'));
  showFaceDown(document.getElementById('deckCard'));
}

function setButtonsEnabled(en) {
  ['btnHigher', 'btnEqual', 'btnLower'].forEach(id => {
    document.getElementById(id).disabled = !en;
  });
}

function setCashoutEnabled(en) {
  const ids = ['cashOutBtn', 'bottomCashoutBtn', 'deckCashoutBtn'];
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.disabled = !en;
  });
}

function updateOdds() {
  if (!currentCardData) return;
  const v           = cardValue(currentCardData);
  const totalCards  = 52;
  const higherCount = RANKS.filter(r => RANK_VALUES[r] > v).length * 4;
  const lowerCount  = RANKS.filter(r => RANK_VALUES[r] < v).length * 4;
  const higherPct   = Math.round(higherCount / totalCards * 100);
  const lowerPct    = Math.round(lowerCount  / totalCards * 100);

  document.getElementById('higherOdds').textContent = `▲ Higher 1.9× (${higherPct}%)`;
  document.getElementById('lowerOdds').textContent  = `▼ Lower 1.9× (${lowerPct}%)`;
}

function updateUI() {
  const fmt = n => n.toFixed(2);

  ['balanceDisplay', 'sidebarBalance'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = fmt(balance);
  });

  document.getElementById('streakBar').textContent     = streak;
  document.getElementById('streakBarMeta').textContent = gameActive
    ? streak + ' correct in a row'
    : 'No active bet';

  if (gameActive) {
    const currentPayout = betAmount * currentMultiplier;
    const potential     = currentPayout * 1.9;
    document.getElementById('currentPayoutAmount').textContent  = '$' + fmt(currentPayout);
    document.getElementById('currentPayoutMeta').textContent    = currentMultiplier.toFixed(2) + 'x multiplier';
    document.getElementById('payoutBarAmount').textContent      = '$' + fmt(potential);
    document.getElementById('payoutBarMeta').textContent        = 'If you guess right';
    document.getElementById('currentMultiplier').textContent    = currentMultiplier.toFixed(2) + 'x';
    document.getElementById('potentialMult').textContent        = (currentMultiplier * 1.9).toFixed(2) + 'x';
    document.getElementById('potentialAmount').textContent      = '$' + fmt(potential);
    document.getElementById('betAmountDisplay').textContent     = fmt(betAmount);
    document.getElementById('streakDisplay').textContent        = streak;
    document.getElementById('inGameBalance').textContent        = fmt(balance);
    document.getElementById('bottomCashoutAmount').textContent  = '$' + fmt(currentPayout);
  } else {
    document.getElementById('currentPayoutAmount').textContent = '-';
    document.getElementById('currentPayoutMeta').textContent   = 'Cash out now';
    document.getElementById('payoutBarAmount').textContent     = '-';
    document.getElementById('payoutBarMeta').textContent       = 'Place a bet to start';
    document.getElementById('bottomCashoutAmount').textContent = '$0.00';
  }
}

function showToast(msg, type) {
  const area = document.getElementById('cardDisplayArea');
  const t = document.createElement('div');
  t.className = `game-toast game-toast-${type === 'tie' ? 'tie' : type === 'win' ? 'win' : 'lose'}`;
  t.textContent = msg;
  area.appendChild(t);
  setTimeout(() => t.remove(), 2400);
}

function spawnFloat(text, win, refEl) {
  const el = document.createElement('div');
  el.className = `floating-payout ${win ? 'win-float' : 'lose-float'}`;
  el.textContent = text;
  const rect = refEl.getBoundingClientRect();
  el.style.left = (rect.left + rect.width / 2) + 'px';
  el.style.top  = rect.top + 'px';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1500);
}

function addHistoryDot(type, label) {
  const track = document.getElementById('historyTrack');
  const dot = document.createElement('div');
  dot.className = `history-dot ${type}`;
  dot.textContent = label;
  track.appendChild(dot);
  track.scrollLeft = track.scrollWidth;
}

// ── MOBILE SIDEBAR ───────────────────────────────────────────────────────────
function toggleMobileSidebar() {
  document.getElementById('sidebar').classList.toggle('mobile-open');
  document.getElementById('mobileSidebarBackdrop').classList.toggle('show');
}

function closeMobileSidebar() {
  document.getElementById('sidebar').classList.remove('mobile-open');
  document.getElementById('mobileSidebarBackdrop').classList.remove('show');
}

// ── INIT ─────────────────────────────────────────────────────────────────────
setButtonsEnabled(false);
updateUI();