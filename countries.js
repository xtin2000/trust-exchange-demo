// Six real countries from the prototype packet, with stats grounded in
// real-world data (GDP, SIPRI military spending, EIU Democracy Index,
// World Bank / CIA poverty rates). See the design doc for sourcing notes.
// Scale is 1-10. "claimed" is what's shown publicly; "trueStability" is
// hidden until revealed through a trust exchange.
const COUNTRIES = [
  {
    id: 'us',
    name: 'United States',
    economic: 10,
    military: 10,
    claimedStability: 8,
    trueStability: 5
  },
  {
    id: 'russia',
    name: 'Russia',
    economic: 7,
    military: 8,
    claimedStability: 6,
    trueStability: 3
  },
  {
    id: 'germany',
    name: 'Germany',
    economic: 8,
    military: 7,
    claimedStability: 9,
    trueStability: 8
  },
  {
    id: 'vietnam',
    name: 'Vietnam',
    economic: 5,
    military: 3,
    claimedStability: 4,
    trueStability: 7
  },
  {
    id: 'yemen',
    name: 'Yemen',
    economic: 1,
    military: 1,
    claimedStability: 2,
    trueStability: 1
  },
  {
    id: 'canada',
    name: 'Canada',
    economic: 6,
    military: 4,
    claimedStability: 7,
    trueStability: 8
  }
];

module.exports = { COUNTRIES };
