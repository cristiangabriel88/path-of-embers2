// Central balancing & tuning file. Everything gameplay-related lives here.
export const CFG = {
  // logical width follows the window's aspect ratio so the canvas fills the page (set at load)
  view: { w: (typeof window !== 'undefined' && window.innerHeight) ? Math.max(640, Math.min(1100, Math.round(360 * window.innerWidth / window.innerHeight))) : 640, h: 360, groundY: 326 },

  world: {
    halfWidth: 4600,       // the rock walls with the shadows' caves stand at both ends
    wallSlots: [170, 300, 440, 600, 800, 1020], // distance from the flame, per side
    blockedFrom: 2,        // wall slots with index >= this need a blocking tree cleared first
    camps: [               // mirrored on both sides
      { x: 380, max: 2, total: 14, initial: 2 },
      { x: 720, max: 2, total: 12, initial: 1 },
      { x: 1250, max: 3, total: 12, initial: 2 },
      { x: 1850, max: 3, total: 12, initial: 2 },
      { x: 2700, max: 3, total: 10, initial: 2 },
      { x: 3400, max: 3, total: 10, initial: 2 },
      { x: 4080, max: 2, total: 8, initial: 1 },
    ],
    campRespawn: [40, 70],
    zones: [               // mirrored; grassland -> rabbits, forest -> deer
      { kind: 'rabbit', a: 230, b: 430, cap: 3, respawn: 40 },
      { kind: 'deer', a: 460, b: 690, cap: 1, respawn: 100 },
      { kind: 'rabbit', a: 710, b: 910, cap: 3, respawn: 40 },
      { kind: 'deer', a: 940, b: 1190, cap: 2, respawn: 90 },
      { kind: 'rabbit', a: 1260, b: 1500, cap: 3, respawn: 40 },
      { kind: 'deer', a: 1550, b: 1850, cap: 2, respawn: 90 },
      // beyond the old edge: biome sets the landscape (deep dark woods, the waterfall meadow, ...)
      { kind: 'deer', a: 1920, b: 2320, cap: 2, respawn: 90, biome: 'dark' },
      { kind: 'rabbit', a: 2380, b: 2820, cap: 4, respawn: 40, biome: 'meadow' },
      { kind: 'deer', a: 2880, b: 3320, cap: 2, respawn: 90, biome: 'ancient' },
      { kind: 'rabbit', a: 3380, b: 3660, cap: 3, respawn: 40, biome: 'glade' },
      { kind: 'deer', a: 3720, b: 4240, cap: 2, respawn: 90, biome: 'dark' },
    ],
    caveMouth: 110,        // distance of the cave mouth from the world edge
    streams: [             // mirrored with jitter: distance from the flame, half-width, waterfall size (0 none)
      { x: 1120, w: 9, fall: 0.4 },
      { x: 2480, w: 15, fall: 1 },
      { x: 3580, w: 11, fall: 0.7 },
    ],
    extraTrees: 4,         // clearable trees per side on top of slot blockers
    plantRegrow: 110,
    fragmentRegrow: 160,
  },

  time: { dawn: 15, day: 100, dusk: 20, night: 45, firstDayBonus: 40 },

  fox: {
    walk: 120, run: 178, accel: 560, decel: 700,
    stamina: 100, drain: 27, regen: 24, regenDelay: 0.8, sprintMin: 18,
    throwCd: 0.32, tapMax: 0.24, investMin: 0.12, investRange: 38,
    invInterval0: 0.34, invIntervalMin: 0.1,
    invuln: 1.6, knock: 150, hitLoss: 3, scatterTtl: 14,
    magnet: 46, pickup: 7, faintTime: 3.6, sitAfter: 3.5,
    startLight: 12, capacity: [25, 35, 50, 70],
    ballSpeed: 230, ballLife: 0.75, ballGravity: 90, ballDamage: 1,
    weakTime: 20,
  },

  flame: {
    tiers: [
      { name: 'The Last Ember', cost: 0, hp: 50, radius: 105, daily: 3 },
      { name: 'The Hearth', cost: 6, hp: 80, radius: 150, daily: 4 },
      { name: 'The Beacon', cost: 10, hp: 130, radius: 215, daily: 5 },
      { name: 'The Sanctuary', cost: 15, hp: 200, radius: 300, daily: 7 },
    ],
    upgradeTime: 4.5, regen: 2.0, reach: 26,
  },

  walls: {
    tiers: [
      { name: 'Wooden Barrier', cost: 3, hp: 60, buildTime: 5, needFire: 1, h: 20 },
      { name: 'Reinforced Palisade', cost: 5, hp: 140, buildTime: 6, needFire: 2, h: 28 },
      { name: 'Stone Wall', cost: 8, hp: 320, buildTime: 8, needFire: 3, h: 32 },
      { name: 'Illuminated Wall', cost: 12, hp: 560, buildTime: 10, needFire: 4, h: 36 },
    ],
    rebuildFactor: 0.6,
    repairRate: 9,        // hp / second per citizen, free
    maxBuilders: 2,
  },

  towers: { cost: 6, buildTime: 7, hp: 160, needFire: 3, capacity: 2, height: 54, offset: 24, rebuildFactor: 0.6 },
  trees: { cost: 1, chopTime: 5, dropMin: 0, dropMax: 2, thinRadius: 70 },

  citizens: {
    walk: 36, run: 62, hp: 3, carryMax: 3, huntRadius: 800,
    huntRange: 150, aimTime: 0.55, shotRecover: 0.3, huntGiveUp: 24,
    nightRange: 215, towerRange: 280, nightCooldown: [1.3, 2.1],
    arrowDamage: 1, regen: 0.12, invuln: 1.8, injuredTime: 1.6,
    defendSpacing: 11, defendInset: 17,
  },

  hollow: { speed: 14, restoreTime: 1.5 },

  animals: {
    rabbit: { hp: 1, reward: 1, speed: 28, flee: 78, fleeR: 80 },
    deer: { hp: 2, reward: 3, speed: 24, flee: 92, fleeR: 125 },
  },

  arrows: { gravity: 260, maxSpeed: 430 },

  enemies: {
    baseCount: 4, perNight: 2, maxCount: 36,
    hp: 3, hpPerNight: 0.5,
    speed: 40, speedPerNight: 2.5, speedMax: 68,
    wallDmg: 2.5, wallDmgPerNight: 0.08, citizenDmg: 1, flameDmg: 3, foxDmg: 1,
    attackCooldown: 1.25, attackWindup: 0.35, attackRange: 13, standoff: 9,
    spawnSpan: 12, spawnBeyond: 700, spawnMin: 900,
    bigFrom: 4, big: { hp: 14, speed: 0.6, dmg: 2.2, scale: 1.45 },
    chaseRange: 70,
  },

  audio: { master: 0.8, music: 0.55, sfx: 0.75, ambience: 0.7, mute: false },
};
