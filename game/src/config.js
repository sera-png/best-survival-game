// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day: 75 s of daylight, then 45 s of night. Survive 5 nights to win. */
export const DAY_LENGTH = 120;
export const NIGHT_START = 75 / DAY_LENGTH;
export const DAYS_TO_WIN = 5;

export const PLAYER = {
  radius: 16,
  speed: 210,
  maxHp: 100,
  maxHunger: 100,
  /** Hunger lost per second; eating is the only way to get it back. */
  hungerDrain: 0.55,
  /** HP lost per second while starving. */
  starveDps: 4,
  /** Seconds of mercy after a hit. */
  invulnerable: 0.8,
  swingTime: 0.34,
  swingRange: 78,
  swingArc: 1.9,
  damage: 25,
};

export const CAMPFIRE = { x: FIELD.width / 2, y: FIELD.height / 2, radius: 26, lightRadius: 210, fuelMax: 100, fuelDrainDay: 0.25, fuelDrainNight: 0.7, refuelWood: 2, refuelAmount: 35, eatRadius: 130 };

export const GATHER = {
  tree: { hits: 3, wood: 3 },
  rock: { hits: 4, stone: 3 },
  bush: { hits: 1, berry: 2 },
  herb: { hits: 1, herb: 1 },
};

export const CRAFT = {
  torch: { wood: 2, herb: 1, lightRadius: 150 },
  fence: { wood: 3, stone: 2, hp: 60 },
  bandage: { herb: 1, heal: 30 },
};

export const EAT = { berryRaw: 20, berryCooked: 38 };

export const WOLF = { hp: 40, speed: 96, damage: 12, radius: 15, lightSlow: 0.55 };
export const SHADE = { hp: 65, speed: 74, damage: 16, radius: 16, lightSlow: 0.7 };

/** Wolves per night wave, plus one more each later night; shades join from night 3. */
export function waveSize(day) {
  return { wolves: 2 + day, shades: day >= 3 ? day - 2 : 0 };
}

export const WORLD = {
  trees: 18,
  rocks: 9,
  bushes: 10,
  herbs: 9,
  /** Resources stay clear of the campfire clearing. */
  clearRadius: 150,
  /** New resources drift back in over time, so the map never runs dry. */
  regrowSeconds: 26,
};

export const PALETTE = {
  grassA: '#4a7c3a',
  grassB: '#3f6d33',
  dirt: '#7a5c38',
  dirtDark: '#6b4f2e',
  skyDay: '#9fd0e8',
  skyDusk: '#e8905a',
  skyNight: '#0d1526',
  treeTrunk: '#5d4126',
  pine: '#2c5a2e',
  pineLight: '#3a7040',
  rock: '#8d8d94',
  rockDark: '#6f6f76',
  berry: '#d93b4e',
  herb: '#7fe08a',
  fireCore: '#ffd23e',
  fireMid: '#ff8c2e',
  fireEdge: '#e5532e',
  player: '#c98a4b',
  hood: '#7a4a2e',
  wolf: '#3a3f4a',
  wolfEye: '#ff5a4e',
  shade: '#241d33',
  shadeEye: '#b06cff',
  fence: '#8a6a42',
  torch: '#ffb347',
  panel: '#1d2417',
  panelEdge: '#4a5a35',
  text: '#f4efe2',
  muted: '#b9bfa4',
  hp: '#e5534b',
  hpBack: '#3a1f1c',
  hunger: '#f2a541',
  hungerBack: '#3a2c14',
  nightVeil: 'rgba(8, 12, 30, 0.62)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'emberwood.best';
