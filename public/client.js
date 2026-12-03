const socket = io();

let mySocketId = null;
let myTrueStability = null;
let myCountryName = null;

const joinScreen = document.getElementById('join-screen');
const gameScreen = document.getElementById('game-screen');
const nameInput = document.getElementById('name-input');
const joinButton = document.getElementById('join-button');
const joinError = document.getElementById('join-error');
const myCountryEl = document.getElementById('my-country');
const playersListEl = document.getElementById('players-list');
const trustTableEl = document.getElementById('trust-table');
const logEl = document.getElementById('log');

const offerModal = document.getElementById('offer-modal');
const offerText = document.getElementById('offer-text');
const offerAccept = document.getElementById('offer-accept');
const offerDecline = document.getElementById('offer-decline');
let currentOfferId = null;

function addLog(text, kind) {
  const div = document.createElement('div');
  div.className = `log-entry ${kind || 'neutral'}`;
  div.textContent = text;
  logEl.prepend(div);
}

joinButton.addEventListener('click', doJoin);
nameInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') doJoin();
});

function doJoin() {
  const name = nameInput.value.trim();
  if (!name) {
    joinError.textContent = 'Enter a name first.';
    return;
  }
  socket.emit('join', name);
}

socket.on('connect', () => {
  mySocketId = socket.id;
});

socket.on('join_error', (msg) => {
  joinError.textContent = msg;
});

socket.on('your_country', (country) => {
  myTrueStability = country.trueStability;
  myCountryName = country.name;
  myCountryEl.innerHTML = `Playing as <b>${country.name}</b> &middot; claimed stability ${country.claimedStability} &middot; your true stability (secret): <b>${country.trueStability}</b>`;
  joinScreen.classList.add('hidden');
  gameScreen.classList.remove('hidden');
});

socket.on('state', ({ players, trust }) => {
  renderPlayers(players);
  renderTrust(players, trust);
});

function renderPlayers(players) {
  playersListEl.innerHTML = '';
  players.forEach((p) => {
    const row = document.createElement('div');
    row.className = 'player-row';

    const isMe = p.socketId === mySocketId;

    const main = document.createElement('div');
    main.className = 'player-main';
    main.innerHTML = `
      <span class="player-name">${p.name}${isMe ? ' (you)' : ''}</span>
      <span class="player-country">${p.country.name}</span>
    `;

    const stats = document.createElement('div');
    stats.className = 'player-stats';
    stats.innerHTML = `
      <span>Econ <b>${p.country.economic}</b></span>
      <span>Mil <b>${p.country.military}</b></span>
      <span>Claimed stability <b>${p.country.claimedStability}</b></span>
    `;

    row.appendChild(main);
    row.appendChild(stats);

    if (!isMe) {
      const btn = document.createElement('button');
      btn.textContent = 'Offer trust exchange';
      btn.addEventListener('click', () => {
        socket.emit('request_exchange', p.socketId);
      });
      row.appendChild(btn);
    }

    playersListEl.appendChild(row);
  });
}

function renderTrust(players, trust) {
  trustTableEl.innerHTML = '';
  if (players.length < 2) {
    trustTableEl.innerHTML = '<tr><td style="color:#9aa3b5;border:none;">Waiting for more players to join.</td></tr>';
    return;
  }

  const headRow = document.createElement('tr');
  headRow.appendChild(document.createElement('th'));
  players.forEach((p) => {
    const th = document.createElement('th');
    th.textContent = p.name;
    headRow.appendChild(th);
  });
  trustTableEl.appendChild(headRow);

  players.forEach((rowPlayer) => {
    const tr = document.createElement('tr');
    const rowHead = document.createElement('th');
    rowHead.textContent = rowPlayer.name;
    tr.appendChild(rowHead);

    players.forEach((colPlayer) => {
      const td = document.createElement('td');
      if (rowPlayer.socketId === colPlayer.socketId) {
        td.textContent = '—';
      } else {
        const score = trust[rowPlayer.socketId]?.[colPlayer.socketId] ?? 0;
        td.textContent = score > 0 ? `+${score}` : score;
        td.className = score > 0 ? 'trust-pos' : score < 0 ? 'trust-neg' : 'trust-zero';
      }
      tr.appendChild(td);
    });

    trustTableEl.appendChild(tr);
  });
}

// --- Exchange offer flow ---

socket.on('exchange_sent', ({ toName }) => {
  addLog(`You offered a trust exchange to ${toName}.`, 'neutral');
});

socket.on('exchange_offered', ({ offerId, fromName }) => {
  currentOfferId = offerId;
  offerText.textContent = `${fromName} wants to trade trust reveals with you. Both sides show your true stability number at the same time.`;
  offerModal.classList.remove('hidden');
});

offerAccept.addEventListener('click', () => {
  if (!currentOfferId) return;
  socket.emit('respond_exchange', { offerId: currentOfferId, accept: true });
  offerModal.classList.add('hidden');
  currentOfferId = null;
});

offerDecline.addEventListener('click', () => {
  if (!currentOfferId) return;
  socket.emit('respond_exchange', { offerId: currentOfferId, accept: false });
  offerModal.classList.add('hidden');
  currentOfferId = null;
});

socket.on('exchange_declined', ({ byName }) => {
  addLog(`${byName} declined your trust exchange offer.`, 'neutral');
});

socket.on('exchange_complete', ({ withName, theirTrueStability }) => {
  addLog(`Trust exchange with ${withName} complete. Their true stability: ${theirTrueStability}. Trust +2.`, 'good');
});

socket.on('exchange_violated', ({ byName }) => {
  addLog(`${byName} backed out of a trust exchange after committing. Trust violation recorded.`, 'bad');
});
