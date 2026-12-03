# Trust Exchange Demo

A small real-time multiplayer prototype of the trust mechanic from the World
Peace Strategy Game: players are assigned one of six real countries (United
States, Russia, Germany, Vietnam, Yemen, Canada), each with public stats and
one hidden "true stability" number. Players can offer a trust exchange to
another player; if accepted, both true stability numbers are revealed
privately to each other and the public trust score between them goes up.

## Running it locally

```
npm install
npm start
```

Then open http://localhost:3344 in a browser. Up to 6 people can join (one
per country). For people on the same WiFi network, others can use your
computer's local IP address instead of localhost.

## Playing with people in other locations (e.g. Japan)

For Peter and Michael to join from elsewhere, this needs to run on a server
reachable from the internet, not just your own computer. The easiest free
options:

1. **Render.com** (recommended, free tier works fine for this):
   - Create a free account at render.com
   - New + -> Web Service -> connect this folder as a GitHub repo (or use
     their "deploy from a zip" style flow if offered)
   - Build command: `npm install`
   - Start command: `npm start`
   - Once deployed, Render gives you a public URL like
     `https://your-app-name.onrender.com` - share that link with Peter and
     Michael.

2. **Railway.app** or **Glitch.com** work similarly: upload this folder,
   point them at `npm start`, and they give you a public URL.

Free tiers on these services sometimes "sleep" after inactivity and take a
few seconds to wake up on the first visit, that's normal, not a bug.

## What to test

- Does anyone hesitate before offering or accepting a reveal?
- Does a visibly low trust score change how people treat that player?
- Right now, declining an offer is tracked, but there's no "accept, then
  back out before reveal" window yet (acceptance completes the reveal
  immediately). If the first playtest shows you want that hesitation
  moment to be a real, separate step, that's a small follow-up change.
