export type TileColor = 'cream' | 'yellow' | 'pink' | 'blue' | 'orange' | 'fortress';

export type SpecialTileKind =
  | 'roadblock'
  | 'bridge'
  | 'banana'
  | 'tunnel'
  | 'vine'
  | 'milkWave'
  | 'bees'
  | 'alligator'
  | 'finish';

export type BoardTheme = 'classic' | 'campus';

export type BoardArtStyle = 'hd' | 'vintage';

export interface TileEffect {
  kind: SpecialTileKind;
  targetTile?: number;
  missTurn?: boolean;
  requiredRoll?: number;
  classicTitle: string;
  classicDescription: string;
  campusTitle: string;
  campusDescription: string;
}

export interface BoardTile {
  id: number;
  x: number;
  y: number;
  color: TileColor;
  effect?: TileEffect;
}

export interface PlayerConfig {
  id: string;
  name: string;
  color: string;
  accent: string;
  avatar: string;
  isBot: boolean;
}

export interface PlayerState extends PlayerConfig {
  /** 0 means waiting at START (when requireSixToStart is enabled), 1..33 are board tiles */
  position: number;
  skipNextTurn: boolean;
  trappedAtRoadblock: boolean;
  stats: {
    rolls: number;
    shortcutsTaken: number;
    hazardsHit: number;
    turnsMissed: number;
  };
}

export interface GameRules {
  requireSixToStart: boolean;
  exactRollToWin: boolean;
  theme: BoardTheme;
  boardArt: BoardArtStyle;
}

export interface LogEntry {
  id: string;
  playerId: string;
  playerName: string;
  playerColor: string;
  message: string;
  tone: 'neutral' | 'positive' | 'negative' | 'win';
  timestamp: number;
}

export interface RollResolution {
  /** Ordered tile IDs the token hops through for the dice roll itself */
  stepPath: number[];
  /** Optional jump destination if the landed tile triggers a shortcut or hazard */
  jumpToTile?: number;
  /** The special effect triggered on the landed tile, if any */
  triggeredEffect?: TileEffect;
  /** Whether the player broke free from START (rolled 6) */
  enteredBoard: boolean;
  /** Whether the player was blocked from starting (needed 6) */
  stayedAtStart: boolean;
  /** Whether the player remained stuck on Viki's roadblock (needed 3) */
  stayedAtRoadblock: boolean;
  /** Whether the player cleared Viki's roadblock by rolling 3 */
  clearedRoadblock: boolean;
  /** Whether the player bounced off Tile 33 due to exactRollToWin */
  bouncedOffFortress: boolean;
  /** Final resting tile ID after all effects */
  finalTile: number;
  /** Whether this roll won the game */
  didWin: boolean;
  /** Human-readable summary for toast & event log */
  summary: string;
  tone: 'neutral' | 'positive' | 'negative' | 'win';
}

export interface GameState {
  phase: 'lobby' | 'playing' | 'finished';
  players: PlayerState[];
  currentPlayerIndex: number;
  rules: GameRules;
  winnerId: string | null;
  lastRoll: number | null;
  logs: LogEntry[];
  turnNumber: number;
}
