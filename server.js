const path = require('path');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { COUNTRIES } = require('./countries');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

// --- In-memory game state (single shared room; fine for a 3-player test) ---
// players: { socketId: { name, countryId } }
const players = {};
// trust: { "idA|idB": score }  (keys always sorted alphabetically)
const trust = {};
// pendingOffers: { offerId: { fromId, toId, fromAccepted, toAccepted } }
const pendingOffers = {};
let offerCounter = 0;

function trustKey(a, b) {
  return [a, b].sort().join('|');
}

function getTrust(a, b) {
  return trust[trustKey(a, b)] || 0;
}

function adjustTrust(a, b, delta) {
  const key = trustKey(a, b);
  trust[key] = (trust[key] || 0) + delta;
}

function takenCountryIds() {
  return Object.values(players).map((p) => p.countryId);
}

function availableCountries() {
  const taken = takenCountryIds();
  return COUNTRIES.filter((c) => !taken.includes(c.id));
}

function publicCountryView(country) {
  return {
    id: country.id,
    name: country.name,
    economic: country.economic,
    military: country.military,
    claimedStability: country.claimedStability
    // trueStability deliberately omitted
  };
}

function broadcastState() {
  const playerList = Object.entries(players).map(([socketId, p]) => {
    const country = COUNTRIES.find((c) => c.id === p.countryId);
    return {
      socketId,
      name: p.name,
      country: publicCountryView(country)
    };
  });

  // Build a full trust matrix for display
  const trustMatrix = {};
  const ids = Object.keys(players);
  ids.forEach((a) => {
    trustMatrix[a] = {};
    ids.forEach((b) => {
      if (a !== b) trustMatrix[a][b] = getTrust(a, b);
    });
  });

  io.emit('state', { players: playerList, trust: trustMatrix });
}

io.on('connection', (socket) => {
  socket.on('join', (name) => {
    const free = availableCountries();
    if (free.length === 0) {
      socket.emit('join_error', 'All six countries are taken. Only 6 players can join this demo.');
      return;
    }
    const country = free[0];
    players[socket.id] = { name: (name || 'Player').slice(0, 30), countryId: country.id };

    // Tell this player their own hidden stat privately
    socket.emit('your_country', {
      ...publicCountryView(country),
      trueStability: country.trueStability
    });

    broadcastState();
  });

  socket.on('request_exchange', (targetSocketId) => {
    const fromId = socket.id;
    if (!players[fromId] || !players[targetSocketId] || fromId === targetSocketId) return;

    offerCounter += 1;
    const offerId = `offer-${offerCounter}`;
    pendingOffers[offerId] = {
      fromId,
      toId: targetSocketId,
      fromAccepted: true, // requester implicitly commits by asking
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
    if (!offer || offer.toId !== socket.id) return;

    if (!accept) {
      delete pendingOffers[offerId];
      io.to(offer.fromId).emit('exchange_declined', {
        byName: players[offer.toId]?.name
      });
      return;
    }

    offer.toAccepted = true;
    completeExchangeIfReady(offerId);
  });

  // Either party can back out even after accepting, up until reveal.
  // Once both have accepted, completeExchangeIfReady fires immediately,
  // so a "back out" only matters in the brief window before that -
  // we still expose the event for the facilitator-script moment where
  // someone hesitates and withdraws.
  socket.on('withdraw_exchange', (offerId) => {
    const offer = pendingOffers[offerId];
    if (!offer) return;
    if (offer.fromId !== socket.id && offer.toId !== socket.id) return;

    const otherId = offer.fromId === socket.id ? offer.toId : offer.fromId;
    const withdrawerName = players[socket.id]?.name;

    delete pendingOffers[offerId];

    // Violation: trust with everyone drops for the one who backed out
    Object.keys(players).forEach((otherSocketId) => {
      if (otherSocketId !== socket.id) {
        adjustTrust(socket.id, otherSocketId, -1);
      }
    });

    io.to(otherId).emit('exchange_violated', { byName: withdrawerName });
    broadcastState();
  });

  socket.on('disconnect', () => {
    delete players[socket.id];
    broadcastState();
  });

  function completeExchangeIfReady(offerId) {
    const offer = pendingOffers[offerId];
    if (!offer || !offer.fromAccepted || !offer.toAccepted) return;

    const { fromId, toId } = offer;
    const fromCountry = COUNTRIES.find((c) => c.id === players[fromId]?.countryId);
    const toCountry = COUNTRIES.find((c) => c.id === players[toId]?.countryId);
    if (!fromCountry || !toCountry) return;

    delete pendingOffers[offerId];

    // Reveal true stability to each other, privately
    io.to(fromId).emit('exchange_complete', {
      withName: players[toId].name,
      theirTrueStability: toCountry.trueStability
    });
    io.to(toId).emit('exchange_complete', {
      withName: players[fromId].name,
      theirTrueStability: fromCountry.trueStability
    });

    adjustTrust(fromId, toId, 2);
    broadcastState();
  }
});

const PORT = process.env.PORT || 3344;
server.listen(PORT, () => {
  console.log(`Trust demo server running on port ${PORT}`);
});
