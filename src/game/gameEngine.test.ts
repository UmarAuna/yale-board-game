import { describe, expect, it } from 'vitest';
import { BOARD_TILES, DEFAULT_PLAYERS, FINISH_TILE } from './boardData';
import {
  applyRollResolution,
  consumeSkippedTurn,
  createGameState,
  resolveRoll,
} from './gameEngine';
import type { GameRules } from './types';

const standardRules: GameRules = {
  requireSixToStart: false,
  exactRollToWin: false,
  theme: 'classic',
  boardArt: 'hd',
};

describe('YALE Board Game Engine', () => {
  it('contains all 33 sequentially numbered tiles', () => {
    expect(BOARD_TILES).toHaveLength(33);
    BOARD_TILES.forEach((tile, index) => {
      expect(tile.id).toBe(index + 1);
    });
  });

  it('requires a 6 to enter Tile 1 when requireSixToStart is enabled', () => {
    const rules: GameRules = { ...standardRules, requireSixToStart: true };
    const state = createGameState(DEFAULT_PLAYERS.slice(0, 2), rules);
    expect(state.players[0].position).toBe(0);

    const failRoll = resolveRoll(state.players[0], 4, rules);
    expect(failRoll.stayedAtStart).toBe(true);
    expect(failRoll.finalTile).toBe(0);

    const startRoll = resolveRoll(state.players[0], 6, rules);
    expect(startRoll.enteredBoard).toBe(true);
    expect(startRoll.finalTile).toBe(1);
  });

  it('traps a player on Tile 3 roadblock until they roll a 3', () => {
    let state = createGameState(DEFAULT_PLAYERS.slice(0, 2), standardRules);
    // Player 1 on Tile 1 rolls 2 -> lands on Tile 3 (roadblock)
    const landOn3 = resolveRoll(state.players[0], 2, standardRules);
    expect(landOn3.triggeredEffect?.kind).toBe('roadblock');
    state = applyRollResolution(state, 2, landOn3);
    expect(state.players[0].position).toBe(3);
    expect(state.players[0].trappedAtRoadblock).toBe(true);

    // Next time Player 1 rolls 5 -> stays trapped on 3
    const blocked = resolveRoll(state.players[0], 5, standardRules);
    expect(blocked.stayedAtRoadblock).toBe(true);
    expect(blocked.finalTile).toBe(3);

    // Rolling a 3 breaks through to Tile 6
    const freed = resolveRoll(state.players[0], 3, standardRules);
    expect(freed.clearedRoadblock).toBe(true);
    expect(freed.stepPath).toEqual([4, 5, 6]);
    expect(freed.finalTile).toBe(6);
  });

  it('resolves all shortcuts accurately (bridge, tunnel, vine, milk wave)', () => {
    const state = createGameState(DEFAULT_PLAYERS.slice(0, 2), standardRules);
    const p = { ...state.players[0] };

    // Bridge: 6 + 2 = 8 -> 13
    p.position = 6;
    const bridge = resolveRoll(p, 2, standardRules);
    expect(bridge.jumpToTile).toBe(13);
    expect(bridge.finalTile).toBe(13);

    // Tunnel: 12 + 2 = 14 -> 19
    p.position = 12;
    const tunnel = resolveRoll(p, 2, standardRules);
    expect(tunnel.jumpToTile).toBe(19);
    expect(tunnel.finalTile).toBe(19);

    // Vine: 13 + 3 = 16 -> 24
    p.position = 13;
    const vine = resolveRoll(p, 3, standardRules);
    expect(vine.jumpToTile).toBe(24);
    expect(vine.finalTile).toBe(24);

    // Milk wave: 18 + 2 = 20 -> 22
    p.position = 18;
    const milk = resolveRoll(p, 2, standardRules);
    expect(milk.jumpToTile).toBe(22);
    expect(milk.finalTile).toBe(22);
  });

  it('resolves banana peel, honey bees, and alligator hazards', () => {
    let state = createGameState(DEFAULT_PLAYERS.slice(0, 2), standardRules);

    // Banana peel on 11 -> miss turn
    state.players[0].position = 9;
    const banana = resolveRoll(state.players[0], 2, standardRules);
    expect(banana.triggeredEffect?.kind).toBe('banana');
    expect(banana.triggeredEffect?.missTurn).toBe(true);
    state = applyRollResolution(state, 2, banana);
    expect(state.players[0].skipNextTurn).toBe(true);

    // Consuming skip turn resets flag
    state.currentPlayerIndex = 0;
    state = consumeSkippedTurn(state);
    expect(state.players[0].skipNextTurn).toBe(false);
    expect(state.players[0].stats.turnsMissed).toBe(1);

    // Honey bees on 29 -> drop to 26 + miss turn
    state.players[0].position = 27;
    const bees = resolveRoll(state.players[0], 2, standardRules);
    expect(bees.jumpToTile).toBe(26);
    expect(bees.triggeredEffect?.missTurn).toBe(true);

    // Alligator on 32 -> slide to 22
    state.players[0].position = 30;
    const gator = resolveRoll(state.players[0], 2, standardRules);
    expect(gator.jumpToTile).toBe(22);
    expect(gator.finalTile).toBe(22);
  });

  it('handles exactRollToWin bounce-back and normal victory on Tile 33', () => {
    const state = createGameState(DEFAULT_PLAYERS.slice(0, 2), standardRules);
    const p = { ...state.players[0], position: 31 };

    // Without exactRollToWin, rolling 5 wins immediately on 33
    const winRes = resolveRoll(p, 5, standardRules);
    expect(winRes.didWin).toBe(true);
    expect(winRes.finalTile).toBe(FINISH_TILE);

    // With exactRollToWin, rolling 5 from 31 -> 32, 33, 32, 31, 30
    const exactRules: GameRules = { ...standardRules, exactRollToWin: true };
    const bounceRes = resolveRoll(p, 5, exactRules);
    expect(bounceRes.didWin).toBe(false);
    expect(bounceRes.bouncedOffFortress).toBe(true);
    expect(bounceRes.stepPath).toEqual([32, 33, 32, 31, 30]);
    expect(bounceRes.finalTile).toBe(30);
  });
});
