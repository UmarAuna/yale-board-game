import { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { DEFAULT_PLAYERS, getEffectCopy } from './boardData';
import {
  applyRollResolution,
  consumeSkippedTurn,
  createGameState,
  resolveRoll,
} from './gameEngine';
import type { GameRules, GameState, PlayerConfig } from './types';

export interface ActiveToast {
  id: number;
  title: string;
  description: string;
  tone: 'neutral' | 'positive' | 'negative' | 'win';
}

const DEFAULT_RULES: GameRules = {
  requireSixToStart: false,
  exactRollToWin: false,
  theme: 'classic',
  boardArt: 'vintage',
};

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export function useGameEngine() {
  const [gameState, setGameState] = useState<GameState>(() =>
    createGameState(DEFAULT_PLAYERS.slice(0, 2), DEFAULT_RULES)
  );
  const [isRolling, setIsRolling] = useState(false);
  const [isAnimatingMove, setIsAnimatingMove] = useState(false);
  const [displayDice, setDisplayDice] = useState<number>(6);
  const [animatedPositions, setAnimatedPositions] = useState<Record<string, number>>({});
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const busyRef = useRef(false);
  const toastCounterRef = useRef(0);

  const showToast = useCallback(
    (title: string, description: string, tone: ActiveToast['tone']) => {
      toastCounterRef.current += 1;
      const id = toastCounterRef.current;
      setToast({ id, title, description, tone });
      window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 3200);
    },
    []
  );

  const startGame = useCallback((players: PlayerConfig[], rules: GameRules) => {
    soundEngine.unlock();
    soundEngine.playStartBoost();
    busyRef.current = false;
    setIsRolling(false);
    setIsAnimatingMove(false);
    setAnimatedPositions({});
    setToast(null);
    setGameState(createGameState(players, rules));
  }, []);

  const setBoardArt = useCallback((boardArt: GameRules['boardArt']) => {
    soundEngine.playClick();
    setGameState((prev) => ({
      ...prev,
      rules: {
        ...prev.rules,
        boardArt,
        theme: 'classic',
      },
    }));
  }, []);

  const setPrimaryAvatar = useCallback((avatar: string) => {
    setGameState((prev) => ({
      ...prev,
      players: prev.players.map((p, idx) => (idx === 0 ? { ...p, avatar } : p)),
    }));
  }, []);

  const setPrimaryName = useCallback((name: string) => {
    setGameState((prev) => ({
      ...prev,
      players: prev.players.map((p, idx) => (idx === 0 ? { ...p, name } : p)),
    }));
  }, []);

  const returnToLobby = useCallback(() => {
    soundEngine.playClick();
    busyRef.current = false;
    setIsRolling(false);
    setIsAnimatingMove(false);
    setAnimatedPositions({});
    setToast(null);
    setGameState((prev) => ({ ...prev, phase: 'lobby' }));
  }, []);

  const rollDice = useCallback(async () => {
    if (busyRef.current || gameState.phase !== 'playing') return;
    const currentPlayer = gameState.players[gameState.currentPlayerIndex];
    if (!currentPlayer) return;

    soundEngine.unlock();
    busyRef.current = true;

    // Handle skipped turn automatically with feedback
    if (currentPlayer.skipNextTurn) {
      soundEngine.playTurnSkip();
      showToast(
        `${currentPlayer.name} Skips Turn!`,
        'Recovering from the previous obstacle...',
        'negative'
      );
      await sleep(900);
      setGameState((prev) => consumeSkippedTurn(prev));
      busyRef.current = false;
      return;
    }

    // 1. Dice tumble animation + sound
    setIsRolling(true);
    soundEngine.playDiceShake();

    const finalRoll = Math.floor(Math.random() * 6) + 1;
    for (let i = 0; i < 8; i++) {
      setDisplayDice(Math.floor(Math.random() * 6) + 1);
      await sleep(60);
    }
    setDisplayDice(finalRoll);
    setIsRolling(false);
    soundEngine.playDiceLand();

    // 2. Resolve pure game rules
    const resolution = resolveRoll(currentPlayer, finalRoll, gameState.rules);

    // 3. Animate step-by-step hops
    setIsAnimatingMove(true);

    if (resolution.stayedAtStart) {
      soundEngine.playSpecialEffect('roadblock');
      showToast('Need a 6 to Start!', resolution.summary, 'neutral');
      await sleep(550);
    } else if (resolution.stayedAtRoadblock) {
      soundEngine.playSpecialEffect('roadblock');
      showToast("Blocked by Viki!", resolution.summary, 'negative');
      await sleep(600);
    } else {
      if (resolution.enteredBoard || resolution.clearedRoadblock) {
        soundEngine.playStartBoost();
      }
      for (let i = 0; i < resolution.stepPath.length; i++) {
        const nextTile = resolution.stepPath[i];
        setAnimatedPositions((prev) => ({
          ...prev,
          [currentPlayer.id]: nextTile,
        }));
        soundEngine.playTokenHop(i);
        await sleep(230);
      }
    }

    // 4. Handle special tile effect & jump animation
    if (resolution.triggeredEffect) {
      const effect = resolution.triggeredEffect;
      const copy = getEffectCopy(effect, gameState.rules.theme);
      await sleep(160);
      soundEngine.playSpecialEffect(effect.kind);
      showToast(copy.title, copy.description, resolution.tone);

      if (resolution.jumpToTile !== undefined) {
        await sleep(260);
        setAnimatedPositions((prev) => ({
          ...prev,
          [currentPlayer.id]: resolution.jumpToTile!,
        }));
        await sleep(520);
      } else {
        await sleep(420);
      }
    } else if (resolution.bouncedOffFortress) {
      showToast('Exact Roll Needed!', resolution.summary, 'neutral');
      await sleep(360);
    }

    // 5. Commit state
    setGameState((prev) => applyRollResolution(prev, finalRoll, resolution));
    setAnimatedPositions((prev) => {
      const copy = { ...prev };
      delete copy[currentPlayer.id];
      return copy;
    });
    setIsAnimatingMove(false);
    busyRef.current = false;
  }, [gameState, showToast]);

  // Auto-trigger AI bots & auto-skip turns cleanly
  useEffect(() => {
    if (gameState.phase !== 'playing') return;
    if (isRolling || isAnimatingMove || busyRef.current) return;

    const currentPlayer = gameState.players[gameState.currentPlayerIndex];
    if (!currentPlayer) return;

    if (currentPlayer.skipNextTurn || currentPlayer.isBot) {
      const delay = currentPlayer.skipNextTurn ? 650 : 950;
      const timer = window.setTimeout(() => {
        void rollDice();
      }, delay);
      return () => window.clearTimeout(timer);
    }
  }, [gameState, isRolling, isAnimatingMove, rollDice]);

  return {
    gameState,
    isRolling,
    isAnimatingMove,
    displayDice,
    animatedPositions,
    toast,
    startGame,
    returnToLobby,
    setBoardArt,
    setPrimaryAvatar,
    setPrimaryName,
    rollDice,
  };
}
