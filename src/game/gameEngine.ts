import { FINISH_TILE, getEffectCopy, getTileById } from './boardData';
import type { GameRules, GameState, PlayerConfig, PlayerState, RollResolution } from './types';

export function createInitialPlayers(
  configs: PlayerConfig[],
  rules: GameRules
): PlayerState[] {
  return configs.map((cfg) => ({
    ...cfg,
    position: rules.requireSixToStart ? 0 : 1,
    skipNextTurn: false,
    trappedAtRoadblock: false,
    stats: {
      rolls: 0,
      shortcutsTaken: 0,
      hazardsHit: 0,
      turnsMissed: 0,
    },
  }));
}

export function createGameState(
  configs: PlayerConfig[],
  rules: GameRules
): GameState {
  return {
    phase: 'playing',
    players: createInitialPlayers(configs, rules),
    currentPlayerIndex: 0,
    rules,
    winnerId: null,
    lastRoll: null,
    logs: [
      {
        id: 'init-0',
        playerId: 'system',
        playerName: 'YALE',
        playerColor: '#D97706',
        message: rules.requireSixToStart
          ? 'Adventure begins! Roll a 6 to enter Tile 1 and race to the Fortress (33).'
          : 'Adventure begins! Roll the die and race to the Stone Fortress (Tile 33).',
        tone: 'neutral',
        timestamp: Date.now(),
      },
    ],
    turnNumber: 1,
  };
}

/**
 * Pure function that resolves a single die roll (1..6) for the current player.
 */
export function resolveRoll(
  player: PlayerState,
  roll: number,
  rules: GameRules
): RollResolution {
  // 1. Waiting off-board at START when requireSixToStart is enabled
  if (player.position === 0) {
    if (roll === 6) {
      return {
        stepPath: [1],
        enteredBoard: true,
        stayedAtStart: false,
        stayedAtRoadblock: false,
        clearedRoadblock: false,
        bouncedOffFortress: false,
        finalTile: 1,
        didWin: false,
        summary: `${player.name} rolled a 6 and zoomed onto Tile 1!`,
        tone: 'positive',
      };
    }
    return {
      stepPath: [],
      enteredBoard: false,
      stayedAtStart: true,
      stayedAtRoadblock: false,
      clearedRoadblock: false,
      bouncedOffFortress: false,
      finalTile: 0,
      didWin: false,
      summary: `${player.name} rolled ${roll} — needs a 6 to start!`,
      tone: 'neutral',
    };
  }

  // 2. Trapped at Tile 3 (Viki's Roadblock)
  if (player.trappedAtRoadblock && player.position === 3) {
    if (roll !== 3) {
      return {
        stepPath: [],
        enteredBoard: false,
        stayedAtStart: false,
        stayedAtRoadblock: true,
        clearedRoadblock: false,
        bouncedOffFortress: false,
        finalTile: 3,
        didWin: false,
        summary: `${player.name} rolled ${roll}, still blocked at Tile 3 (needs a 3)!`,
        tone: 'negative',
      };
    }

    // Rolled a 3: break through to Tile 6!
    return {
      stepPath: [4, 5, 6],
      enteredBoard: false,
      stayedAtStart: false,
      stayedAtRoadblock: false,
      clearedRoadblock: true,
      bouncedOffFortress: false,
      finalTile: 6,
      didWin: false,
      summary: `${player.name} rolled a 3 and broke through the roadblock to Tile 6!`,
      tone: 'positive',
    };
  }

  // 3. Standard forward movement along tiles 1..33
  const stepPath: number[] = [];
  let cursor = player.position;
  let direction = 1;
  let bouncedOffFortress = false;

  for (let i = 0; i < roll; i++) {
    if (cursor === FINISH_TILE) {
      if (rules.exactRollToWin) {
        direction = -1;
        bouncedOffFortress = true;
      } else {
        break;
      }
    }
    cursor += direction;
    stepPath.push(cursor);
    if (cursor === FINISH_TILE && !rules.exactRollToWin) {
      break;
    }
  }

  const landedTileId = stepPath[stepPath.length - 1] ?? player.position;
  const landedTile = getTileById(landedTileId);
  const effect = landedTile?.effect;

  // 4. Victory check
  if (landedTileId === FINISH_TILE) {
    const copy = effect ? getEffectCopy(effect, rules.theme) : null;
    return {
      stepPath,
      triggeredEffect: effect,
      enteredBoard: false,
      stayedAtStart: false,
      stayedAtRoadblock: false,
      clearedRoadblock: false,
      bouncedOffFortress: false,
      finalTile: FINISH_TILE,
      didWin: true,
      summary: `${player.name} reached the Fortress! ${copy?.description ?? 'Winner!'}`,
      tone: 'win',
    };
  }

  // 5. Special tile effects
  if (effect) {
    const copy = getEffectCopy(effect, rules.theme);

    if (effect.kind === 'roadblock') {
      return {
        stepPath,
        triggeredEffect: effect,
        enteredBoard: false,
        stayedAtStart: false,
        stayedAtRoadblock: false,
        clearedRoadblock: false,
        bouncedOffFortress,
        finalTile: landedTileId,
        didWin: false,
        summary: `${player.name} hit Tile 3 — ${copy.description}`,
        tone: 'negative',
      };
    }

    if (effect.targetTile !== undefined) {
      const isShortcut = effect.targetTile > landedTileId;
      return {
        stepPath,
        jumpToTile: effect.targetTile,
        triggeredEffect: effect,
        enteredBoard: false,
        stayedAtStart: false,
        stayedAtRoadblock: false,
        clearedRoadblock: false,
        bouncedOffFortress,
        finalTile: effect.targetTile,
        didWin: false,
        summary: `${player.name} landed on ${landedTileId}: ${copy.description}`,
        tone: isShortcut ? 'positive' : 'negative',
      };
    }

    if (effect.missTurn) {
      return {
        stepPath,
        triggeredEffect: effect,
        enteredBoard: false,
        stayedAtStart: false,
        stayedAtRoadblock: false,
        clearedRoadblock: false,
        bouncedOffFortress,
        finalTile: landedTileId,
        didWin: false,
        summary: `${player.name} landed on ${landedTileId}: ${copy.description}`,
        tone: 'negative',
      };
    }
  }

  const bounceText = bouncedOffFortress
    ? ` (bounced off the Fortress to ${landedTileId})`
    : '';
  return {
    stepPath,
    enteredBoard: false,
    stayedAtStart: false,
    stayedAtRoadblock: false,
    clearedRoadblock: false,
    bouncedOffFortress,
    finalTile: landedTileId,
    didWin: false,
    summary: `${player.name} rolled ${roll} and moved to Tile ${landedTileId}${bounceText}.`,
    tone: 'neutral',
  };
}

/**
 * Applies a completed RollResolution to the GameState and advances the turn.
 */
export function applyRollResolution(
  state: GameState,
  roll: number,
  resolution: RollResolution
): GameState {
  const current = state.players[state.currentPlayerIndex];
  const updatedPlayers = state.players.map((p, idx) => {
    if (idx !== state.currentPlayerIndex) return p;

    const isShortcut =
      resolution.jumpToTile !== undefined &&
      resolution.jumpToTile > (resolution.stepPath[resolution.stepPath.length - 1] ?? p.position);
    const isHazard =
      resolution.triggeredEffect?.kind === 'bees' ||
      resolution.triggeredEffect?.kind === 'alligator' ||
      resolution.triggeredEffect?.kind === 'banana' ||
      resolution.triggeredEffect?.kind === 'roadblock';

    return {
      ...p,
      position: resolution.finalTile,
      trappedAtRoadblock:
        resolution.triggeredEffect?.kind === 'roadblock'
          ? true
          : resolution.clearedRoadblock
            ? false
            : resolution.stayedAtRoadblock
              ? true
              : p.trappedAtRoadblock,
      skipNextTurn: Boolean(resolution.triggeredEffect?.missTurn),
      stats: {
        rolls: p.stats.rolls + 1,
        shortcutsTaken: p.stats.shortcutsTaken + (isShortcut ? 1 : 0),
        hazardsHit: p.stats.hazardsHit + (isHazard ? 1 : 0),
        turnsMissed: p.stats.turnsMissed,
      },
    };
  });

  const newLogs = [
    {
      id: `log-${state.turnNumber}-${Date.now()}`,
      playerId: current.id,
      playerName: current.name,
      playerColor: current.color,
      message: resolution.summary,
      tone: resolution.tone,
      timestamp: Date.now(),
    },
    ...state.logs,
  ].slice(0, 40);

  if (resolution.didWin) {
    return {
      ...state,
      phase: 'finished',
      players: updatedPlayers,
      winnerId: current.id,
      lastRoll: roll,
      logs: newLogs,
      turnNumber: state.turnNumber + 1,
    };
  }

  const nextIndex = (state.currentPlayerIndex + 1) % updatedPlayers.length;

  return {
    ...state,
    players: updatedPlayers,
    currentPlayerIndex: nextIndex,
    lastRoll: roll,
    logs: newLogs,
    turnNumber: state.turnNumber + 1,
  };
}

/**
 * Consumes a player's skipNextTurn penalty and advances to the next player.
 */
export function consumeSkippedTurn(state: GameState): GameState {
  const current = state.players[state.currentPlayerIndex];
  const updatedPlayers = state.players.map((p, idx) =>
    idx === state.currentPlayerIndex
      ? {
          ...p,
          skipNextTurn: false,
          stats: {
            ...p.stats,
            turnsMissed: p.stats.turnsMissed + 1,
          },
        }
      : p
  );

  const nextIndex = (state.currentPlayerIndex + 1) % updatedPlayers.length;
  return {
    ...state,
    players: updatedPlayers,
    currentPlayerIndex: nextIndex,
    logs: [
      {
        id: `skip-${state.turnNumber}-${Date.now()}`,
        playerId: current.id,
        playerName: current.name,
        playerColor: current.color,
        message: `${current.name} missed this turn!`,
        tone: 'negative' as const,
        timestamp: Date.now(),
      },
      ...state.logs,
    ].slice(0, 40),
    turnNumber: state.turnNumber + 1,
  };
}
