const socket = io();

let mySocketId = null;
let myCountryId = null;
let myCountryName = null;
let myTrustWithOthers = {};
let currentAidTargetId = null;

const joinScreen = document.getElementById('join-screen');
const gameScreen = document.getElementById('game-screen');
const nameInput = document.getElementById('name-input');
const joinButton = document.getElementById('join-button');
const joinError = document.getElementById('join-error');
const myCountryEl = document.getElementById('my-country');
const playersListEl = document.getElementById('players-list');
const countriesListEl = document.getElementById('countries-list');
const peaceProgressEl = document.getElementById('peace-progress');
const peaceBannerEl = document.getElementById('peace-banner');
const worldLogEl = document.getElementById('world-log');
const logEl = document.getElementById('log');

const offerModal = document.getElementById('offer-modal');
const offerText = document.getElementById('offer-text');
const offerAccept = document.getElementById('offer-accept');
const offerDecline = document.getElementById('offer-decline');
let currentOfferId = null;

const aidModal = document.getElementById('aid-modal');
const aidTargetNameEl = document.getElementById('aid-target-name');
const aidTypeSelect = document.getElementById('aid-type');
const aidConditionalCheckbox = document.getElementById('aid-conditional');
const aidSendButton = document.getElementById('aid-send');
const aidCancelButton = document.getElementById('aid-cancel');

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
  myCountryId = country.id;
  myCountryName = country.name;
  myCountryEl.innerHTML = `Playing as <b>${country.name}</b> &middot; claimed stability ${country.claimedStability} &middot; your true stability (secret): <b>${country.trueStability}</b>`;
  joinScreen.classList.add('hidden');
  gameScreen.classList.remove('hidden');
});

socket.on('your_stats', ({ countryId, trueStability, grievance, trustWithOthers }) => {
  myTrustWithOthers = trustWithOthers || {};
  if (countryId === myCountryId) {
    myCountryEl.innerHTML = `Playing as <b>${myCountryName}</b> &middot; your true stability (secret): <b>${trueStability}</b> &middot; your grievance (secret): <b>${grievance}</b>`;
  }
});

socket.on('world_peace_achieved', () => {
  peaceBannerEl.textContent = 'World peace achieved! Every country cleared the floors for 8 straight rounds.';
  peaceBannerEl.classList.remove('hidden');
});

socket.on('state', (state) => {
  renderPeaceProgress(state);
  renderPlayers(state.players, state.countries);
  renderCountries(state.countries);
  renderWorldLog(state.log);
});

function renderPeaceProgress(state) {
  const blockingText = state.blocking.length === 0
    ? 'No countries currently blocking peace.'
    : `Currently below floor: ${state.blocking.join(', ')}`;
  peaceProgressEl.innerHTML = `
    <div class="peace-stats">
      <span>Round <b>${state.round}</b></span>
      <span>Peace streak <b>${state.peaceStreak}</b> / ${state.peaceTarget}</span>
    </div>
    <p class="blocking-text">${blockingText}</p>
  `;
}

function renderPlayers(players, countries) {
  playersListEl.innerHTML = '';
  if (players.length === 0) {
    playersListEl.innerHTML = '<p class="hint">No one has joined yet.</p>';
    return;
  }
  players.forEach((p) => {
    const country = countries.find((c) => c.id === p.countryId);
    const row = document.createElement('div');
    row.className = 'player-row';

    const isMe = p.socketId === mySocketId;

    const main = document.createElement('div');
    main.className = 'player-main';
    main.innerHTML = `
      <span class="player-name">${p.name}${isMe ? ' (you)' : ''}</span>
      <span class="player-country">${country ? country.name : ''}</span>
    `;
    row.appendChild(main);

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

function bandClass(band) {
  return `band-${band}`;
}

function renderCountries(countries) {
  countriesListEl.innerHTML = '';

  const table = document.createElement('table');
  table.className = 'countries-table';

  const head = document.createElement('tr');
  head.innerHTML = `
    <th>Country</th>
    <th>Econ</th>
    <th>Mil</th>
    <th>Stability (claimed)</th>
    <th>Poverty</th>
    <th>Freedom</th>
    <th>Trust w/ you</th>
    <th>Grievance</th>
    <th>Status</th>
    <th>Actions</th>
  `;
  table.appendChild(head);

  countries.forEach((c) => {
    const row = document.createElement('tr');
    const isMine = c.id === myCountryId;
    const trust = myTrustWithOthers[c.id];
    const trustDisplay = isMine ? '—' : (trust === undefined ? (myCountryId ? 0 : '—') : (trust > 0 ? `+${trust}` : trust));

    row.innerHTML = `
      <td>${c.name}${isMine ? ' (you)' : ''}<div class="archetype">${c.archetype}${c.controlled && !isMine ? ' · human' : ''}</div></td>
      <td>${c.economic}</td>
      <td>${c.military}</td>
      <td>${c.claimedStability}</td>
      <td>${c.poverty}</td>
      <td>${c.freedom}</td>
      <td class="${trust > 0 ? 'trust-pos' : trust < 0 ? 'trust-neg' : 'trust-zero'}">${trustDisplay}</td>
      <td><span class="badge ${bandClass(c.grievanceBand)}">${c.grievanceBand}</span></td>
      <td>
        ${c.meetsFloor ? '<span class="badge band-calm">meets floor</span>' : '<span class="badge band-angry">below floor</span>'}
        ${c.crisisWarning ? `<span class="badge crisis-badge">${c.crisisWarning.replace('_', ' ')}</span>` : ''}
      </td>
    `;

    const actionsCell = document.createElement('td');
    if (!isMine && myCountryId) {
      const aidBtn = document.createElement('button');
      aidBtn.textContent = 'Send aid';
      aidBtn.className = 'small-button';
      aidBtn.addEventListener('click', () => openAidModal(c.id, c.name));
      actionsCell.appendChild(aidBtn);

      const tradeBtn = document.createElement('button');
      tradeBtn.textContent = 'Propose/end trade';
      tradeBtn.className = 'small-button secondary';
      tradeBtn.addEventListener('click', () => {
        socket.emit('propose_trade', { targetCountryId: c.id });
      });
      actionsCell.appendChild(tradeBtn);
    }
    row.appendChild(actionsCell);

    table.appendChild(row);
  });

  countriesListEl.appendChild(table);
}

function renderWorldLog(log) {
  worldLogEl.innerHTML = '';
  (log || []).forEach((entry) => {
    const div = document.createElement('div');
    div.className = 'log-entry neutral';
    div.textContent = `[round ${entry.round}] ${entry.text}`;
    worldLogEl.appendChild(div);
  });
}

// --- Aid modal ---

function openAidModal(targetId, targetName) {
  currentAidTargetId = targetId;
  aidTargetNameEl.textContent = `Send aid to ${targetName}`;
  aidConditionalCheckbox.checked = false;
  aidModal.classList.remove('hidden');
}

aidCancelButton.addEventListener('click', () => {
  aidModal.classList.add('hidden');
  currentAidTargetId = null;
});

aidSendButton.addEventListener('click', () => {
  if (!currentAidTargetId) return;
  socket.emit('send_aid', {
    targetCountryId: currentAidTargetId,
    aidType: aidTypeSelect.value,
    conditional: aidConditionalCheckbox.checked
  });
  aidModal.classList.add('hidden');
  currentAidTargetId = null;
});

// --- Trust exchange offer flow ---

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
