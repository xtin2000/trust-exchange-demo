// Eighteen countries. Six are human-playable (the original prototype roster);
// the rest are always AI-controlled background countries that fill out the
// world so the peace score and grievance mechanics have real texture.
//
// Stats are stylized 1-10 "flavor" numbers grounded loosely in real-world
// data (GDP, military spending, democracy indices, poverty rates), in the
// same spirit as the original six. They are a game abstraction, not a
// research dataset.
//
// Scale: economic/military/claimedStability/trueStability/freedom are
// "higher is stronger/better". poverty is "higher is worse".
//
// role is the AI behavior archetype used when a country has no human
// player: leverage (big self-interested powers), swing (uncommitted middle
// powers), spoiler (prone to undermine collective peace), broker (actively
// helps others), stable (quietly cooperative, low drama), fragile (very
// vulnerable, crisis-prone), testcase (a country the "does peace actually
// stick" question centers on).

const COUNTRIES = [
  // --- Original six (human-playable) ---
  { id: 'us', name: 'United States', playable: true, role: 'leverage',
    economic: 10, military: 10, claimedStability: 8, trueStability: 5, poverty: 2, freedom: 8 },
  { id: 'russia', name: 'Russia', playable: true, role: 'spoiler',
    economic: 6, military: 8, claimedStability: 6, trueStability: 3, poverty: 4, freedom: 2 },
  { id: 'germany', name: 'Germany', playable: true, role: 'stable',
    economic: 8, military: 6, claimedStability: 9, trueStability: 8, poverty: 2, freedom: 9 },
  { id: 'vietnam', name: 'Vietnam', playable: true, role: 'swing',
    economic: 5, military: 3, claimedStability: 6, trueStability: 7, poverty: 4, freedom: 3 },
  { id: 'yemen', name: 'Yemen', playable: true, role: 'fragile',
    economic: 1, military: 1, claimedStability: 2, trueStability: 1, poverty: 10, freedom: 2 },
  { id: 'canada', name: 'Canada', playable: true, role: 'stable',
    economic: 7, military: 4, claimedStability: 8, trueStability: 8, poverty: 2, freedom: 9 },

  // --- AI-only background countries ---
  { id: 'brazil', name: 'Brazil', playable: false, role: 'leverage',
    economic: 7, military: 5, claimedStability: 6, trueStability: 5, poverty: 6, freedom: 6 },
  { id: 'china', name: 'China', playable: false, role: 'leverage',
    economic: 9, military: 9, claimedStability: 8, trueStability: 6, poverty: 3, freedom: 2 },
  { id: 'saudi_arabia', name: 'Saudi Arabia', playable: false, role: 'leverage',
    economic: 7, military: 7, claimedStability: 7, trueStability: 6, poverty: 3, freedom: 2 },
  { id: 'egypt', name: 'Egypt', playable: false, role: 'swing',
    economic: 4, military: 5, claimedStability: 5, trueStability: 4, poverty: 6, freedom: 3 },
  { id: 'india', name: 'India', playable: false, role: 'swing',
    economic: 7, military: 7, claimedStability: 6, trueStability: 6, poverty: 5, freedom: 6 },
  { id: 'nigeria', name: 'Nigeria', playable: false, role: 'swing',
    economic: 4, military: 4, claimedStability: 4, trueStability: 3, poverty: 7, freedom: 5 },
  { id: 'north_korea', name: 'North Korea', playable: false, role: 'spoiler',
    economic: 2, military: 6, claimedStability: 7, trueStability: 3, poverty: 8, freedom: 1 },
  { id: 'switzerland', name: 'Switzerland', playable: false, role: 'broker',
    economic: 8, military: 3, claimedStability: 9, trueStability: 9, poverty: 1, freedom: 9 },
  { id: 'ukraine', name: 'Ukraine', playable: false, role: 'testcase',
    economic: 3, military: 6, claimedStability: 4, trueStability: 3, poverty: 7, freedom: 6 },
  { id: 'japan', name: 'Japan', playable: false, role: 'stable',
    economic: 8, military: 5, claimedStability: 8, trueStability: 8, poverty: 2, freedom: 8 },
  { id: 'south_korea', name: 'South Korea', playable: false, role: 'stable',
    economic: 7, military: 6, claimedStability: 7, trueStability: 7, poverty: 2, freedom: 8 },
  { id: 'ethiopia', name: 'Ethiopia', playable: false, role: 'fragile',
    economic: 2, military: 3, claimedStability: 3, trueStability: 3, poverty: 9, freedom: 3 }
];

module.exports = { COUNTRIES };
