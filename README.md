# World Peace Strategy Game — Prototype

A real-time multiplayer prototype of the World Peace Strategy Game. Up to 6
people play one of six human-playable countries (United States, Russia,
Germany, Vietnam, Yemen, Canada); the other 12 countries (Brazil, China,
Saudi Arabia, Egypt, India, Nigeria, North Korea, Switzerland, Ukraine,
Japan, South Korea, Ethiopia) are always AI-controlled, acting on simple
role-based behavior (leverage, swing, spoiler, broker, stable, fragile,
test case) so the world feels alive even with just a few human players.

## Mechanics in this build

- **Rounds.** The server advances a shared round counter on a timer (90s by
  default). Players can act anytime within a round; round boundaries are
  when AI countries act, crises roll, grievance updates, and the peace
  score is checked.
- **Trust exchange.** Two human players can offer/accept a trust exchange:
  each side's hidden "true stability" number is revealed privately to the
  other, and their trust score goes up. Backing out after accepting costs
  trust with everyone.
- **Aid.** Any player can send a country (human or AI-controlled) one of
  four aid types: emergency relief (fast, works regardless of
  institutions), development aid (bigger, but needs the recipient's true
  stability to be decent), debt relief, or trade access. Aid can be
  conditional (bonus trust if you already have decent trust with them,
  resentment/grievance if you don't) or unconditional.
- **Trade.** Any player can propose (or end) an ongoing trade deal with
  another country. Roughly balanced deals slowly reduce poverty and raise
  trust for both sides; lopsided ones still help the weaker side's
  poverty but breed grievance instead of trust.
- **Grievance.** Every country has a hidden grievance meter, shown to
  players only as a band (calm / uneasy / angry). It rises from poverty,
  low trust, and neglect (no aid/trade/trust exchange directed at them for
  a few rounds), and falls when a country is engaged with. High-grievance
  AI countries start acting as spoilers, picking fights that cost trust.
- **Crises.** Each round, every country has a chance of a natural,
  economic, or slow-burn crisis, scaled by its poverty and grievance.
  There's a short window where aid or trade aimed at that country can
  blunt the hit; otherwise poverty rises, stability falls, and grievance
  rises when it lands.
- **Peace score / win condition.** Weakest-link scoring: every one of the
  18 countries has to be below a poverty threshold and above a stability
  threshold, for 8 consecutive rounds, for "world peace" to be declared.
  The world panel shows which countries are currently the blocker(s).

## Running it locally

```
npm install
npm start
```

Then open http://localhost:3344 in a browser. Up to 6 people can join (one
per human-playable country). For people on the same WiFi network, others
can use your computer's local IP address instead of localhost.

Round length defaults to 90 seconds; override it for faster local testing
with `ROUND_MS=15000 npm start` (15s rounds), for example.

## Playing with people in other locations (e.g. Japan)

This is already deployed at https://trust-exchange-demo.onrender.com (free
tier, auto-deploys from the `main` branch). Share that link with Peter and
Michael. Free tiers sometimes "sleep" after inactivity and take up to ~50
seconds to wake on the first visit, that's normal, not a bug.

## What to test

- Does the round pace feel right, too fast to think, too slow to stay
  engaged?
- Does the peace score give you something to actually coordinate around,
  or is it too abstract?
- Do grievance bands (calm/uneasy/angry) give enough signal to act on
  without over-explaining exactly what's wrong?
- Does AI country behavior read as "alive" or just noisy? Too passive?
  Too chaotic?
- Does conditional aid ever actually feel like a meaningful bet (bonus
  trust vs. resentment), or does everyone just always pick unconditional?
