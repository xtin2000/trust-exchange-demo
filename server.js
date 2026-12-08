const path = require('path');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { COUNTRIES } = require('./countries');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

// --- Tunables ---
const ROUND_MS = Number(process.env.ROUND_MS) || 90000;
const PEACE_STREAK_TARGET = 8;
const POVERTY_THRESHOLD = 5;      // meets floor if poverty <= this
const STABILITY_THRESHOLD = 5;    // meets floor if trueStability >= this
const GRIEVANCE_NEGLECT_ROUNDS = 3;
const CRISIS_RESPONSE_WINDOW = 2; // rounds before an unmitigated crisis hits

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

// --- In-memory game state (single shared room) ---
const players = {};        // socketId -> { name, countryId }
const countryState = {};   // countryId -> mutable stats
const grievance = {};      // countryId -> 0-10 (hidden exact value)
const lastInteractionRound = {}; // countryId -> round of last aid/trade/trust-exchange aimed at them
const crisisState = {};    // countryId -> { type, createdRound, severity } | undefined
const tradeDeals = new Set(); // Set of "idA|idB" sorted keys
const trust = {};          // "idA|idB" sorted -> score
const pendingOffers = {};  // offerId -> { fromSocketId, toSocketId, fromCountryId, toCountryId, toAccepted }
let offerCounter = 0;
let round = 0;
let peaceStreak = 0;
let worldPeaceAchieved = false;
const eventLog = []; // recent activity feed, newest first, capped

COUNTRIES.forEach((c) => {
  countryState[c.id] = {
    economic: c.economic,
    military: c.military,
    claimedStability: c.claimedStability,
    trueStability: c.trueStability,
    poverty: c.poverty,
    freedom: c.freedom
  };
  grievance[c.id] = clamp(Math.round(c.poverty / 4) - 1, 0, 10);
  lastInteractionRound[c.id] = 0;
});

function countryMeta(id) {
  return COUNTRIES.find((c) => c.id === id);
}

function pairKey(a, b) {
  return [a, b].sort().join('|');
}

function getTrust(a, b) {
  if (a === b) return 0;
  return trust[pairKey(a, b)] || 0;
}

function adjustTrust(a, b, delta) {
  if (a === b) return;
  const key = pairKey(a, b);
  trust[key] = clamp((trust[key] || 0) + delta, -5, 10);
}

function avgTrust(id) {
  const others = COUNTRIES.filter((c) => c.id !== id);
  if (others.length === 0) return 0;
  const total = others.reduce((sum, c) => sum + getTrust(id, c.id), 0);
  return total / others.length;
}

function controllingSocket(countryId) {
  return Object.entries(players).find(([, p]) => p.countryId === countryId)?.[0] || null;
}

function isHumanControlled(countryId) {
  return controllingSocket(countryId) !== null;
}

function takenCountryIds() {
  return Object.values(players).map((p) => p.countryId);
}

function availableCountries() {
  const taken = takenCountryIds();
  return COUNTRIES.filter((c) => c.playable && !taken.includes(c.id));
}

function grievanceBand(id) {
  const g = grievance[id];
  if (g >= 7) return 'angry';
  if (g >= 4) return 'uneasy';
  return 'calm';
}

function meetsFloor(id) {
  const s = countryState[id];
  return s.poverty <= POVERTY_THRESHOLD && s.trueStability >= STABILITY_THRESHOLD;
}

function logEvent(text) {
  eventLog.unshift({ round, text });
  if (eventLog.length > 40) eventLog.length = 40;
}

function markEngaged(id) {
  lastInteractionRound[id] = round;
}

// --- Public broadcast ---

function publicCountryView(id) {
  const meta = countryMeta(id);
  const s = countryState[id];
  return {
    id,
    name: meta.name,
    archetype: meta.role,
    playable: meta.playable,
    controlled: isHumanControlled(id),
    economic: s.economic,
    military: s.military,
    claimedStability: s.claimedStability,
    poverty: s.poverty,
    freedom: s.freedom,
    grievanceBand: grievanceBand(id),
    crisisWarning: crisisState[id] ? crisisState[id].type : null,
    meetsFloor: meetsFloor(id)
  };
}

function broadcastState() {
  const playerList = Object.entries(players).map(([socketId, p]) => ({
    socketId,
    name: p.name,
    countryId: p.countryId
  }));

  const countries = COUNTRIES.map((c) => publicCountryView(c.id));

  const blocking = COUNTRIES.filter((c) => !meetsFloor(c.id)).map((c) => c.name);

  io.emit('state', {
    round,
    roundMs: ROUND_MS,
    peaceStreak,
    peaceTarget: PEACE_STREAK_TARGET,
    worldPeaceAchieved,
    blocking,
    players: playerList,
    countries,
    trade: Array.from(tradeDeals),
    log: eventLog.slice(0, 15)
  });

  // Private per-player refresh of their own hidden true stability, since it
  // can drift from aid, trade and crises over time.
  Object.entries(players).forEach(([socketId, p]) => {
    const trustWithOthers = {};
    COUNTRIES.forEach((c) => {
      if (c.id !== p.countryId) trustWithOthers[c.id] = getTrust(p.countryId, c.id);
    });
    io.to(socketId).emit('your_stats', {
      countryId: p.countryId,
      trueStability: countryState[p.countryId].trueStability,
      grievance: grievance[p.countryId],
      trustWithOthers
    });
  });
}

// --- Join / trust exchange (existing mechanic, now keyed by countryId) ---

io.on('connection', (socket) => {
  socket.on('join', (name) => {
    const free = availableCountries();
    if (free.length === 0) {
      socket.emit('join_error', 'All playable seats are taken. Only 6 players can join this demo.');
      return;
    }
    const country = free[0];
    players[socket.id] = { name: (name || 'Player').slice(0, 30), countryId: country.id };

    socket.emit('your_country', {
      ...publicCountryView(country.id),
      trueStability: countryState[country.id].trueStability
    });
    logEvent(`${players[socket.id].name} took control of ${country.name}.`);

    broadcastState();
  });

  socket.on('request_exchange', (targetSocketId) => {
    const fromId = socket.id;
    if (!players[fromId] || !players[targetSocketId] || fromId === targetSocketId) return;

    offerCounter += 1;
    const offerId = `offer-${offerCounter}`;
    pendingOffers[offerId] = {
      fromSocketId: fromId,
      toSocketId: targetSocketId,
      fromCountryId: players[fromId].countryId,
      toCountryId: players[targetSocketId].countryId,
      toAccepted: false
    };

    io.to(targetSocketId).emit('exchange_offered', {
      offerId,
      fromName: players[fromId].name
    });
    socket.emit('exchange_sent', { offerId, toName: players[targetSocketId].name });
  });

  socket.on('respond_exchange', ({ offerId, accept }) => {
    const offer = pendingOffers[offerId];
    if (!offer || offer.toSocketId !== socket.id) return;

    if (!accept) {
      delete pendingOffers[offerId];
      io.to(offer.fromSocketId).emit('exchange_declined', {
        byName: players[offer.toSocketId]?.name
      });
      return;
    }

    offer.toAccepted = true;
    completeExchange(offerId);
  });

  socket.on('withdraw_exchange', (offerId) => {
    const offer = pendingOffers[offerId];
    if (!offer) return;
    if (offer.fromSocketId !== socket.id && offer.toSocketId !== socket.id) return;

    const otherSocketId = offer.fromSocketId === socket.id ? offer.toSocketId : offer.fromSocketId;
    const withdrawerName = players[socket.id]?.name;
    const withdrawerCountryId = players[socket.id]?.countryId;

    delete pendingOffers[offerId];

    if (withdrawerCountryId) {
      COUNTRIES.forEach((c) => {
        if (c.id !== withdrawerCountryId) adjustTrust(withdrawerCountryId, c.id, -1);
      });
    }

    io.to(otherSocketId).emit('exchange_violated', { byName: withdrawerName });
    logEvent(`${withdrawerName} backed out of a trust exchange after committing.`);
    broadcastState();
  });

  // --- Aid ---
  socket.on('send_aid', ({ targetCountryId, aidType, conditional }) => {
    const sender = players[socket.id];
    if (!sender) return;
    const fromId = sender.countryId;
    if (!countryState[targetCountryId] || targetCountryId === fromId) return;

    const target = countryState[targetCountryId];
    const recipientHasInstitutions = target.trueStability >= STABILITY_THRESHOLD;

    let povertyDelta = 0;
    let economicDelta = 0;
    switch (aidType) {
      case 'emergency':
        povertyDelta = -2; // fast relief, works regardless of institutions
        break;
      case 'development':
        povertyDelta = recipientHasInstitutions ? -3 : -1;
        economicDelta = recipientHasInstitutions ? 1 : 0;
        break;
      case 'debt_relief':
        povertyDelta = -1;
        economicDelta = 1;
        break;
      case 'trade_access':
        povertyDelta = -1;
        economicDelta = 2;
        break;
      default:
        return;
    }

    target.poverty = clamp(target.poverty + povertyDelta, 0, 10);
    target.economic = clamp(target.economic + economicDelta, 1, 10);

    let trustResult = 'given';
    if (conditional) {
      if (getTrust(fromId, targetCountryId) >= 3) {
        adjustTrust(fromId, targetCountryId, 2);
        trustResult = 'bonus';
      } else {
        grievance[targetCountryId] = clamp(grievance[targetCountryId] + 2, 0, 10);
        trustResult = 'resented';
      }
    } else {
      adjustTrust(fromId, targetCountryId, 1);
      grievance[targetCountryId] = clamp(grievance[targetCountryId] - 1, 0, 10);
    }

    markEngaged(targetCountryId);
    const targetName = countryMeta(targetCountryId).name;
    const label = { emergency: 'emergency relief', development: 'development aid', debt_relief: 'debt relief', trade_access: 'trade access' }[aidType];
    logEvent(`${sender.name} (${countryMeta(fromId).name}) sent ${conditional ? 'conditional' : 'unconditional'} ${label} to ${targetName}${trustResult === 'resented' ? ' (seen as strings attached)' : ''}.`);

    broadcastState();
  });

  // --- Trade ---
  socket.on('propose_trade', ({ targetCountryId }) => {
    const sender = players[socket.id];
    if (!sender) return;
    const fromId = sender.countryId;
    if (!countryState[targetCountryId] || targetCountryId === fromId) return;

    const key = pairKey(fromId, targetCountryId);
    const targetName = countryMeta(targetCountryId).name;

    if (tradeDeals.has(key)) {
      tradeDeals.delete(key);
      logEvent(`${sender.name} (${countryMeta(fromId).name}) ended the trade deal with ${targetName}.`);
    } else {
      tradeDeals.add(key);
      adjustTrust(fromId, targetCountryId, 1);
      markEngaged(targetCountryId);
      markEngaged(fromId);
      logEvent(`${sender.name} (${countryMeta(fromId).name}) established a trade deal with ${targetName}.`);
    }

    broadcastState();
  });

  socket.on('disconnect', () => {
    delete players[socket.id];
    broadcastState();
  });

  function completeExchange(offerId) {
    const offer = pendingOffers[offerId];
    if (!offer || !offer.toAccepted) return;

    const { fromSocketId, toSocketId, fromCountryId, toCountryId } = offer;
    delete pendingOffers[offerId];

    io.to(fromSocketId).emit('exchange_complete', {
      withName: players[toSocketId]?.name,
      theirTrueStability: countryState[toCountryId].trueStability
    });
    io.to(toSocketId).emit('exchange_complete', {
      withName: players[fromSocketId]?.name,
      theirTrueStability: countryState[fromCountryId].trueStability
    });

    adjustTrust(fromCountryId, toCountryId, 2);
    markEngaged(fromCountryId);
    markEngaged(toCountryId);
    logEvent(`${players[fromSocketId]?.name} and ${players[toSocketId]?.name} completed a trust exchange.`);

    broadcastState();
  }
});

// --- AI country behavior ---

function aiCandidateIds() {
  return COUNTRIES.filter((c) => !isHumanControlled(c.id)).map((c) => c.id);
}

function lowestTrustPartner(id) {
  let best = null;
  let bestScore = Infinity;
  COUNTRIES.forEach((c) => {
    if (c.id === id) return;
    const t = getTrust(id, c.id);
    if (t < bestScore) {
      bestScore = t;
      best = c.id;
    }
  });
  return best;
}

function highestPovertyOther(id) {
  let best = null;
  let bestPoverty = -1;
  COUNTRIES.forEach((c) => {
    if (c.id === id) return;
    if (countryState[c.id].poverty > bestPoverty) {
      bestPoverty = countryState[c.id].poverty;
      best = c.id;
    }
  });
  return best;
}

function runAIActions() {
  aiCandidateIds().forEach((id) => {
    const meta = countryMeta(id);
    const g = grievance[id];
    const roll = Math.random();

    if (meta.role === 'spoiler' || g >= 7) {
      if (roll < 0.5) {
        const victim = lowestTrustPartner(id);
        if (victim) {
          adjustTrust(id, victim, -1);
          logEvent(`${meta.name} made a provocative move, straining trust with ${countryMeta(victim).name}.`);
        }
        return;
      }
      if (roll < 0.8) return; // idle
      const partner = lowestTrustPartner(id);
      if (partner) {
        adjustTrust(id, partner, 1);
        markEngaged(partner);
        markEngaged(id);
        logEvent(`${meta.name} made a small trust-building gesture toward ${countryMeta(partner).name}.`);
      }
      return;
    }

    if (meta.role === 'broker' || meta.role === 'stable') {
      if (roll < 0.5) {
        const recipient = highestPovertyOther(id);
        if (recipient) {
          countryState[recipient].poverty = clamp(countryState[recipient].poverty - 1, 0, 10);
          adjustTrust(id, recipient, 1);
          markEngaged(recipient);
          logEvent(`${meta.name} sent aid to ${countryMeta(recipient).name}.`);
        }
        return;
      }
      if (roll < 0.8) {
        const partner = lowestTrustPartner(id);
        if (partner) {
          const key = pairKey(id, partner);
          if (!tradeDeals.has(key)) {
            tradeDeals.add(key);
            adjustTrust(id, partner, 1);
            markEngaged(partner);
            markEngaged(id);
            logEvent(`${meta.name} opened a trade deal with ${countryMeta(partner).name}.`);
          }
        }
        return;
      }
      return; // idle
    }

    if (meta.role === 'leverage') {
      if (roll < 0.4) {
        const partner = highestPovertyOther(id);
        if (partner) {
          const key = pairKey(id, partner);
          if (!tradeDeals.has(key)) {
            tradeDeals.add(key);
            markEngaged(partner);
            markEngaged(id);
            logEvent(`${meta.name} struck a trade deal with ${countryMeta(partner).name}.`);
          }
        }
        return;
      }
      if (roll < 0.7) {
        const partner = lowestTrustPartner(id);
        if (partner && getTrust(id, partner) >= 3) {
          adjustTrust(id, partner, 1);
          markEngaged(partner);
          logEvent(`${meta.name} offered conditional support to ${countryMeta(partner).name}.`);
        }
        return;
      }
      return;
    }

    // swing, fragile, testcase: mostly reactive
    if (roll < 0.4) {
      const partner = lowestTrustPartner(id);
      if (partner) {
        adjustTrust(id, partner, 1);
        markEngaged(partner);
        markEngaged(id);
        logEvent(`${meta.name} reached out to ${countryMeta(partner).name}.`);
      }
      return;
    }
    // otherwise idle
  });
}

// --- Crises ---

function resolveDueCrises() {
  Object.keys(crisisState).forEach((id) => {
    const crisis = crisisState[id];
    if (!crisis) return;
    if (round - crisis.createdRound < CRISIS_RESPONSE_WINDOW) return;

    const mitigated = lastInteractionRound[id] > crisis.createdRound;
    const factor = mitigated ? 0.5 : 1;
    const s = countryState[id];
    s.poverty = clamp(s.poverty + Math.ceil(crisis.severity * factor), 0, 10);
    s.trueStability = clamp(s.trueStability - Math.ceil(crisis.severity * factor), 0, 10);
    grievance[id] = clamp(grievance[id] + Math.ceil((crisis.severity * factor) / 2), 0, 10);

    logEvent(`${countryMeta(id).name}'s ${crisis.type.replace('_', ' ')} crisis ${mitigated ? 'was partly contained by outside help' : 'hit hard, with no outside response'}.`);
    delete crisisState[id];
  });
}

function rollNewCrises() {
  COUNTRIES.forEach((c) => {
    if (crisisState[c.id]) return; // already in an active window
    const s = countryState[c.id];
    const chance = 0.03 + s.poverty * 0.012 + (grievance[c.id] / 10) * 0.03;
    if (Math.random() < chance) {
      const roll = Math.random();
      const type = roll < 0.4 ? 'natural_shock' : roll < 0.75 ? 'economic_shock' : 'slow_burn';
      const severity = 1 + Math.floor(s.poverty / 4);
      crisisState[c.id] = { type, createdRound: round, severity };
      logEvent(`${c.name} is showing early signs of a ${type.replace('_', ' ')} crisis. Outside help in the next ${CRISIS_RESPONSE_WINDOW} rounds can soften it.`);
    }
  });
}

// --- Trade deal upkeep ---

function processTradeDeals() {
  tradeDeals.forEach((key) => {
    const [a, b] = key.split('|');
    if (!countryState[a] || !countryState[b]) return;
    const gap = Math.abs(countryState[a].economic - countryState[b].economic);
    if (gap <= 4) {
      countryState[a].poverty = clamp(countryState[a].poverty - 1, 0, 10);
      countryState[b].poverty = clamp(countryState[b].poverty - 1, 0, 10);
      adjustTrust(a, b, 1);
      markEngaged(a);
      markEngaged(b);
    } else {
      const weaker = countryState[a].economic < countryState[b].economic ? a : b;
      const stronger = weaker === a ? b : a;
      countryState[weaker].poverty = clamp(countryState[weaker].poverty - 1, 0, 10);
      countryState[stronger].economic = clamp(countryState[stronger].economic + 1, 1, 10);
      grievance[weaker] = clamp(grievance[weaker] + 1, 0, 10);
      markEngaged(weaker);
    }
  });
}

// --- Grievance ---

function updateGrievance() {
  COUNTRIES.forEach((c) => {
    const id = c.id;
    const roundsSinceContact = round - lastInteractionRound[id];
    const neglectPenalty = roundsSinceContact >= GRIEVANCE_NEGLECT_ROUNDS ? 1 : 0;
    const povertyPenalty = countryState[id].poverty >= 7 ? 1 : 0;
    const trustPenalty = avgTrust(id) < 0 ? 1 : 0;
    const pressure = neglectPenalty + povertyPenalty + trustPenalty;

    grievance[id] = clamp(grievance[id] + (pressure > 0 ? pressure : -1), 0, 10);
  });
}

// --- Peace score ---

function updatePeaceScore() {
  const allMeet = COUNTRIES.every((c) => meetsFloor(c.id));
  if (allMeet) {
    peaceStreak += 1;
  } else {
    peaceStreak = 0;
  }
  if (peaceStreak >= PEACE_STREAK_TARGET && !worldPeaceAchieved) {
    worldPeaceAchieved = true;
    logEvent('World peace achieved! Every country has cleared the poverty and stability floors for 8 straight rounds.');
    io.emit('world_peace_achieved');
  }
}

function tick() {
  round += 1;
  resolveDueCrises();
  runAIActions();
  processTradeDeals();
  rollNewCrises();
  updateGrievance();
  updatePeaceScore();
  broadcastState();
}

setInterval(tick, ROUND_MS);

const PORT = process.env.PORT || 3344;
server.listen(PORT, () => {
  console.log(`Trust demo server running on port ${PORT} (round length ${ROUND_MS}ms)`);
});
