import type {
  BoardArtStyle,
  BoardTheme,
  BoardTile,
  PlayerConfig,
  TileEffect,
} from './types';

export const FINISH_TILE = 33;

export const AVATAR_CHOICES: string[] = [
  '🏍️', '🎓', '⭐', '🦁', '👑',
  '🚀', '🔥', '⚡', '🎯', '🏆',
  '🦊', '🐉', '🦅', '🐼', '🐸',
  '🦄', '🤖', '👾', '🎸', '💎',
];

export const COLOR_CHOICES: { name: string; color: string; accent: string }[] = [
  { name: 'Crimson', color: '#E53935', accent: '#FFCDD2' },
  { name: 'Royal Blue', color: '#1E88E5', accent: '#BBDEFB' },
  { name: 'Emerald', color: '#43A047', accent: '#C8E6C9' },
  { name: 'Purple', color: '#8E24AA', accent: '#E1BEE7' },
  { name: 'Orange', color: '#FB8C00', accent: '#FFE0B2' },
  { name: 'Magenta', color: '#D81B60', accent: '#F8BBD0' },
  { name: 'Teal', color: '#00897B', accent: '#B2DFDB' },
  { name: 'Amber', color: '#D97706', accent: '#FEF3C7' },
  { name: 'Indigo', color: '#3949AB', accent: '#C5CAE9' },
  { name: 'Charcoal', color: '#263238', accent: '#CFD8DC' },
];

export const BOARD_ART_OPTIONS: Record<
  BoardArtStyle,
  { label: string; src: string }
> = {
  vintage: { label: 'Vintage Print', src: '/boards/yale-vintage.jpg?v=2' },
  hd: { label: 'HD Classic', src: '/boards/yale-hd.jpg?v=2' },
};

export const MAX_PLAYERS = 10;

export const DEFAULT_PLAYERS: PlayerConfig[] = [
  { id: 'p1', name: 'Cabin', color: '#E53935', accent: '#FFCDD2', avatar: '🏍️', isBot: false },
  { id: 'p2', name: 'Tunde', color: '#1E88E5', accent: '#BBDEFB', avatar: '🎓', isBot: true },
  { id: 'p3', name: 'Amaka', color: '#43A047', accent: '#C8E6C9', avatar: '⭐', isBot: false },
  { id: 'p4', name: 'Chidi', color: '#8E24AA', accent: '#E1BEE7', avatar: '🦁', isBot: false },
  { id: 'p5', name: 'Zainab', color: '#FB8C00', accent: '#FFE0B2', avatar: '👑', isBot: false },
  { id: 'p6', name: 'Seyi', color: '#D81B60', accent: '#F8BBD0', avatar: '🚀', isBot: false },
  { id: 'p7', name: 'Ngozi', color: '#00897B', accent: '#B2DFDB', avatar: '🔥', isBot: false },
  { id: 'p8', name: 'Bola', color: '#D97706', accent: '#FEF3C7', avatar: '⚡', isBot: false },
  { id: 'p9', name: 'Musa', color: '#3949AB', accent: '#C5CAE9', avatar: '🎯', isBot: false },
  { id: 'p10', name: 'Kemi', color: '#263238', accent: '#CFD8DC', avatar: '🏆', isBot: false },
];

export interface TileCoord {
  x: number;
  y: number;
}

/**
 * Calibrated center coordinates (in 750 x 1000 SVG space) for tile 0 (START)
 * and tiles 1..33 individually measured on each of the three uploaded boards.
 */
export const BOARD_COORDS: Record<BoardArtStyle, Record<number, TileCoord>> = {
  hd: {
    0: { x: 105, y: 845 },
    1: { x: 225, y: 890 },
    2: { x: 330, y: 895 },
    3: { x: 420, y: 885 },
    4: { x: 505, y: 815 },
    5: { x: 445, y: 745 },
    6: { x: 345, y: 735 },
    7: { x: 250, y: 715 },
    8: { x: 155, y: 655 },
    9: { x: 85, y: 550 },
    10: { x: 115, y: 455 },
    11: { x: 235, y: 455 },
    12: { x: 292, y: 520 },
    13: { x: 315, y: 615 },
    14: { x: 385, y: 600 },
    15: { x: 425, y: 505 },
    16: { x: 465, y: 445 },
    17: { x: 530, y: 485 },
    18: { x: 570, y: 565 },
    19: { x: 615, y: 610 },
    20: { x: 675, y: 580 },
    21: { x: 700, y: 445 },
    22: { x: 645, y: 365 },
    23: { x: 555, y: 355 },
    24: { x: 445, y: 340 },
    25: { x: 370, y: 340 },
    26: { x: 250, y: 335 },
    27: { x: 170, y: 285 },
    28: { x: 205, y: 225 },
    29: { x: 305, y: 215 },
    30: { x: 415, y: 205 },
    31: { x: 490, y: 200 },
    32: { x: 565, y: 185 },
    33: { x: 635, y: 140 },
  },
  vintage: {
    0: { x: 135, y: 880 },
    1: { x: 245, y: 950 },
    2: { x: 345, y: 950 },
    3: { x: 435, y: 945 },
    4: { x: 515, y: 870 },
    5: { x: 445, y: 805 },
    6: { x: 360, y: 785 },
    7: { x: 265, y: 765 },
    8: { x: 185, y: 720 },
    9: { x: 115, y: 605 },
    10: { x: 145, y: 510 },
    11: { x: 260, y: 500 },
    12: { x: 302, y: 570 },
    13: { x: 325, y: 650 },
    14: { x: 395, y: 645 },
    15: { x: 445, y: 560 },
    16: { x: 480, y: 485 },
    17: { x: 540, y: 535 },
    18: { x: 575, y: 605 },
    19: { x: 615, y: 655 },
    20: { x: 675, y: 620 },
    21: { x: 688, y: 485 },
    22: { x: 645, y: 395 },
    23: { x: 565, y: 385 },
    24: { x: 460, y: 365 },
    25: { x: 385, y: 365 },
    26: { x: 262, y: 355 },
    27: { x: 195, y: 305 },
    28: { x: 205, y: 245 },
    29: { x: 335, y: 230 },
    30: { x: 425, y: 225 },
    31: { x: 500, y: 220 },
    32: { x: 575, y: 205 },
    33: { x: 640, y: 160 },
  },
};

export function getTileCoord(
  tileId: number,
  boardArt: BoardArtStyle
): TileCoord {
  const table = BOARD_COORDS[boardArt] ?? BOARD_COORDS.hd;
  return table[tileId] ?? table[0];
}

export const BOARD_TILES: BoardTile[] = [
  { id: 1, ...BOARD_COORDS.hd[1], color: 'cream' },
  { id: 2, ...BOARD_COORDS.hd[2], color: 'cream' },
  {
    id: 3,
    ...BOARD_COORDS.hd[3],
    color: 'yellow',
    effect: {
      kind: 'roadblock',
      requiredRoll: 3,
      classicTitle: "Viki's Roadblock!",
      classicDescription: 'Viki has blocked the road! Roll a 3 to move ahead.',
      campusTitle: 'Traffic Jam!',
      campusDescription: 'Campus gate blocked! Roll a 3 to clear the road.',
    },
  },
  { id: 4, ...BOARD_COORDS.hd[4], color: 'cream' },
  { id: 5, ...BOARD_COORDS.hd[5], color: 'cream' },
  { id: 6, ...BOARD_COORDS.hd[6], color: 'cream' },
  { id: 7, ...BOARD_COORDS.hd[7], color: 'cream' },
  {
    id: 8,
    ...BOARD_COORDS.hd[8],
    color: 'pink',
    effect: {
      kind: 'bridge',
      targetTile: 13,
      classicTitle: 'Bridge Bonus!',
      classicDescription: 'Bonus!! Cross the wooden bridge straight to 13.',
      campusTitle: 'Study Group Shortcut!',
      campusDescription: 'Great teamwork! Cross the bridge straight to 13.',
    },
  },
  { id: 9, ...BOARD_COORDS.hd[9], color: 'cream' },
  { id: 10, ...BOARD_COORDS.hd[10], color: 'cream' },
  {
    id: 11,
    ...BOARD_COORDS.hd[11],
    color: 'blue',
    effect: {
      kind: 'banana',
      missTurn: true,
      classicTitle: 'Banana Peel!',
      classicDescription: 'Viki dropped a banana peel! Slip and miss a turn.',
      campusTitle: 'Pop Quiz Surprise!',
      campusDescription: 'Caught off guard! Stay put and miss a turn.',
    },
  },
  { id: 12, ...BOARD_COORDS.hd[12], color: 'cream' },
  { id: 13, ...BOARD_COORDS.hd[13], color: 'yellow' },
  {
    id: 14,
    ...BOARD_COORDS.hd[14],
    color: 'blue',
    effect: {
      kind: 'tunnel',
      targetTile: 19,
      classicTitle: 'Secret Tunnel!',
      classicDescription: 'Cross the secret Sweetland tunnel to 19!',
      campusTitle: 'Underground Cut!',
      campusDescription: 'Take the campus underground cut straight to 19!',
    },
  },
  { id: 15, ...BOARD_COORDS.hd[15], color: 'cream' },
  {
    id: 16,
    ...BOARD_COORDS.hd[16],
    color: 'cream',
    effect: {
      kind: 'vine',
      targetTile: 24,
      classicTitle: 'Climb the Vine!',
      classicDescription: 'Grab the jungle vine and climb up to 24!',
      campusTitle: 'Extra Credit Boost!',
      campusDescription: 'Climb right up the vine to 24!',
    },
  },
  { id: 17, ...BOARD_COORDS.hd[17], color: 'cream' },
  { id: 18, ...BOARD_COORDS.hd[18], color: 'cream' },
  { id: 19, ...BOARD_COORDS.hd[19], color: 'cream' },
  {
    id: 20,
    ...BOARD_COORDS.hd[20],
    color: 'yellow',
    effect: {
      kind: 'milkWave',
      targetTile: 22,
      classicTitle: 'Ride the Milk Wave!',
      classicDescription: 'Splash! Ride the fresh milk wave up to 22.',
      campusTitle: 'Fresh Milk, Good Health!',
      campusDescription: 'Energized! Ride the wave forward to 22.',
    },
  },
  { id: 21, ...BOARD_COORDS.hd[21], color: 'orange' },
  { id: 22, ...BOARD_COORDS.hd[22], color: 'blue' },
  { id: 23, ...BOARD_COORDS.hd[23], color: 'cream' },
  { id: 24, ...BOARD_COORDS.hd[24], color: 'cream' },
  { id: 25, ...BOARD_COORDS.hd[25], color: 'cream' },
  { id: 26, ...BOARD_COORDS.hd[26], color: 'cream' },
  { id: 27, ...BOARD_COORDS.hd[27], color: 'cream' },
  { id: 28, ...BOARD_COORDS.hd[28], color: 'cream' },
  {
    id: 29,
    ...BOARD_COORDS.hd[29],
    color: 'pink',
    effect: {
      kind: 'bees',
      targetTile: 26,
      missTurn: true,
      classicTitle: 'Attacked by Honey Bees!',
      classicDescription: 'Oops! Stung by honey bees! Drop to 26 and miss a turn.',
      campusTitle: 'Overslept & Arrears!',
      campusDescription: 'Overslept on assignments! Drop to 26 and miss a turn.',
    },
  },
  { id: 30, ...BOARD_COORDS.hd[30], color: 'cream' },
  { id: 31, ...BOARD_COORDS.hd[31], color: 'cream' },
  {
    id: 32,
    ...BOARD_COORDS.hd[32],
    color: 'yellow',
    effect: {
      kind: 'alligator',
      targetTile: 22,
      classicTitle: 'Alligator Attack!',
      classicDescription: 'Oh no! Attacked by an alligator! Slide all the way down to 22.',
      campusTitle: 'Big Distraction!',
      campusDescription: 'Oh no! A huge distraction sends you sliding down to 22!',
    },
  },
  {
    id: 33,
    ...BOARD_COORDS.hd[33],
    color: 'fortress',
    effect: {
      kind: 'finish',
      classicTitle: 'Sweetland Fortress!',
      classicDescription: 'You beat Viki and reached the Sweetland Cabin Fortress!',
      campusTitle: 'Graduation Fortress!',
      campusDescription: 'Congratulations! You graduated from YALE with honors!',
    },
  },
];

export function getTileById(id: number): BoardTile | undefined {
  return BOARD_TILES.find((tile) => tile.id === id);
}

export function getEffectCopy(effect: TileEffect, theme: BoardTheme) {
  return theme === 'campus'
    ? { title: effect.campusTitle, description: effect.campusDescription }
    : { title: effect.classicTitle, description: effect.classicDescription };
}
