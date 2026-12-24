import { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import {
  claimOnlineRoomScore,
  getRoom,
  leaveRoomOnServer,
  loadStoredRoomSession,
  rollInRoom,
  saveStoredRoomSession,
  sendRoomChat,
  sendRoomReaction,
  startRoomGame,
  type RoomChatMessage,
  type RoomEventPayload,
  type RoomReactionPayload,
  type RoomStatePayload,
  type StoredRoomSession,
} from '../lib/roomApi';
import type { LogEntry, PlayerState } from './types';
import type { ActiveToast } from './useGameEngine';

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export function useOnlineRoom() {
  const [session, setSession] = useState<StoredRoomSession | null>(() =>
    loadStoredRoomSession()
  );
  const [roomState, setRoomState] = useState<RoomStatePayload | null>(null);
  const [inviteCodeFromUrl, setInviteCodeFromUrl] = useState<string | null>(null);
  const [isRollingOnline, setIsRollingOnline] = useState(false);
  const [onlineDisplayDice, setOnlineDisplayDice] = useState<number>(6);
  const [onlineAnimatedPositions, setOnlineAnimatedPositions] = useState<
    Record<string, number>
  >({});
  const [onlineToast, setOnlineToast] = useState<ActiveToast | null>(null);
  const [onlineLogs, setOnlineLogs] = useState<LogEntry[]>([]);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState<number | null>(null);
  const [floatingReactions, setFloatingReactions] = useState<RoomReactionPayload[]>([]);

  const lastSeqRef = useRef<number>(0);
  const seenReactionIdsRef = useRef<Set<string>>(new Set());
  const reactionInitializedRef = useRef<boolean>(false);
  const busyRef = useRef<boolean>(false);
  const toastIdRef = useRef<number>(0);

  const pushReactionBubble = useCallback((reaction: RoomReactionPayload) => {
    if (seenReactionIdsRef.current.has(reaction.id)) return;
    seenReactionIdsRef.current.add(reaction.id);
    setFloatingReactions((prev) => [...prev, reaction].slice(-6));
    window.setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((r) => r.id !== reaction.id));
    }, 2400);
  }, []);

  const showToast = useCallback(
    (title: string, description: string, tone: ActiveToast['tone']) => {
      toastIdRef.current += 1;
      const id = toastIdRef.current;
      setOnlineToast({ id, title, description, tone });
      window.setTimeout(() => {
        setOnlineToast((prev) => (prev?.id === id ? null : prev));
      }, 3200);
    },
    []
  );

  // Detect ?room=CODE invite link on initial load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room')?.trim().toUpperCase();
    if (code && code.length >= 4) {
      setInviteCodeFromUrl(code);
    }
  }, []);

  const animateEventAndCommit = useCallback(
    async (
      event: RoomEventPayload,
      nextRoomState: RoomStatePayload,
      alreadyTumbled: boolean
    ) => {
      if (event.seq <= lastSeqRef.current) {
        setRoomState(nextRoomState);
        return;
      }
      lastSeqRef.current = event.seq;
      busyRef.current = true;

      try {
        if (event.hostEnded) {
          soundEngine.playTurnSkip();
          showToast('Game Ended by Host', event.summary, 'negative');
        } else if (event.left) {
          soundEngine.playTurnSkip();
          showToast('Player Left', event.summary, 'negative');
        } else if (event.rejoined) {
          soundEngine.playStartBoost();
          showToast('Player Rejoined!', event.summary, 'positive');
        } else if (event.skipped) {
          soundEngine.playTurnSkip();
          showToast(`${event.playerName} Skips Turn!`, event.summary, 'negative');
          await sleep(750);
        } else {
          // Run smooth dice tumble if this event came from polling (remote player)
          if (!alreadyTumbled && event.roll !== null) {
            setIsRollingOnline(true);
            soundEngine.playDiceShake();
            for (let i = 0; i < 6; i++) {
              setOnlineDisplayDice(Math.floor(Math.random() * 6) + 1);
              await sleep(60);
            }
            setIsRollingOnline(false);
          }

          if (event.roll !== null) {
            setOnlineDisplayDice(event.roll);
            soundEngine.playDiceLand();
          }

          // Animate step-by-step hops BEFORE committing final server positions
          for (let i = 0; i < event.stepPath.length; i++) {
            setOnlineAnimatedPositions((prev) => ({
              ...prev,
              [event.playerId]: event.stepPath[i],
            }));
            soundEngine.playTokenHop(i);
            await sleep(220);
          }

          if (event.triggeredKind) {
            await sleep(140);
            soundEngine.playSpecialEffect(event.triggeredKind);
            showToast(
              event.triggeredTitle || event.playerName,
              event.triggeredDesc || event.summary,
              event.tone
            );
            if (event.jumpToTile !== undefined) {
              await sleep(240);
              setOnlineAnimatedPositions((prev) => ({
                ...prev,
                [event.playerId]: event.jumpToTile!,
              }));
              await sleep(450);
            } else {
              await sleep(320);
            }
          }
        }

        // Commit authoritative server state cleanly after animation completes
        setRoomState(nextRoomState);
        setOnlineLogs((prev) =>
          [
            {
              id: `room-ev-${event.seq}`,
              playerId: event.playerId,
              playerName: event.playerName,
              playerColor: '#D97706',
              message: event.summary,
              tone: event.tone,
              timestamp: Date.now(),
            },
            ...prev,
          ].slice(0, 40)
        );
      } finally {
        setOnlineAnimatedPositions((prev) => {
          const next = { ...prev };
          delete next[event.playerId];
          return next;
        });
        setIsRollingOnline(false);
        busyRef.current = false;
      }
    },
    [showToast]
  );

  // Poll room state every 1.2s while connected to a room (paused while animating/rolling)
  useEffect(() => {
    if (!session) return;
    let alive = true;

    const sync = async () => {
      if (busyRef.current) return;
      try {
        const data = await getRoom(session.code);
        if (!alive || busyRef.current) return;

        const incomingEvent = data.room.last_event_json;
        if (incomingEvent && incomingEvent.seq > lastSeqRef.current) {
          void animateEventAndCommit(incomingEvent, data, false);
        } else {
          setRoomState(data);
        }
        if (data.room.last_reaction_json) {
          if (!reactionInitializedRef.current) {
            seenReactionIdsRef.current.add(data.room.last_reaction_json.id);
          } else {
            pushReactionBubble(data.room.last_reaction_json);
          }
        }
        reactionInitializedRef.current = true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('not found')) {
          saveStoredRoomSession(null);
          setSession(null);
          setRoomState(null);
        }
      }
    };

    void sync();
    const timer = window.setInterval(() => void sync(), 1200);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [session, animateEventAndCommit, pushReactionBubble]);

  const enterRoom = useCallback(
    (newSession: StoredRoomSession, initialState: RoomStatePayload) => {
      saveStoredRoomSession(newSession);
      setSession(newSession);
      setRoomState(initialState);
      lastSeqRef.current = initialState.room.last_event_json?.seq ?? 0;
      if (initialState.room.last_roll) {
        setOnlineDisplayDice(initialState.room.last_roll);
      }
      setOnlineLogs([
        {
          id: `room-join-${Date.now()}`,
          playerId: 'system',
          playerName: 'YALE',
          playerColor: '#D97706',
          message: `Connected to Room ${newSession.code}.`,
          tone: 'neutral',
          timestamp: Date.now(),
        },
      ]);
      if (window.location.search.includes('room=')) {
        window.history.replaceState({}, '', window.location.pathname);
      }
      setInviteCodeFromUrl(null);
    },
    []
  );

  const leaveRoom = useCallback(async () => {
    const currentSession = session;
    saveStoredRoomSession(null);
    setSession(null);
    setRoomState(null);
    lastSeqRef.current = 0;
    busyRef.current = false;
    setIsRollingOnline(false);
    setOnlineLogs([]);
    setOnlineAnimatedPositions({});
    setOnlineToast(null);
    if (currentSession) {
      await leaveRoomOnServer(currentSession.code, currentSession.memberToken);
    }
  }, [session]);

  const rollOnline = useCallback(async (autoTimeout = false) => {
    if (!session || !roomState || busyRef.current) return;
    soundEngine.unlock();
    busyRef.current = true;
    setIsRollingOnline(true);
    soundEngine.playDiceShake();

    // Tumble dice faces visually while the server computes the authoritative roll
    const tumbleTimer = window.setInterval(() => {
      setOnlineDisplayDice(Math.floor(Math.random() * 6) + 1);
    }, 65);
    const minTumble = sleep(460);

    try {
      const [updated] = await Promise.all([
        rollInRoom(session.code, session.memberToken, autoTimeout),
        minTumble,
      ]);
      window.clearInterval(tumbleTimer);
      setIsRollingOnline(false);

      if (updated.event) {
        await animateEventAndCommit(updated.event, updated, true);
      } else {
        setRoomState(updated);
        busyRef.current = false;
      }
    } catch (err) {
      window.clearInterval(tumbleTimer);
      setIsRollingOnline(false);
      busyRef.current = false;
      if (!autoTimeout) {
        showToast(
          'Cannot Roll Yet',
          err instanceof Error ? err.message : 'Wait for your turn.',
          'negative'
        );
      }
    }
  }, [session, roomState, animateEventAndCommit, showToast]);

  const sendReaction = useCallback(
    async (emoji: string) => {
      if (!session) return;
      soundEngine.playClick();
      const me = roomState?.players.find((p) => p.id === session.playerId);
      const reactionId = `rx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      pushReactionBubble({
        id: reactionId,
        playerId: session.playerId,
        playerName: me?.display_name || 'You',
        emoji,
        sentAt: Date.now(),
      });
      await sendRoomReaction(session.code, session.memberToken, emoji, reactionId);
    },
    [session, roomState, pushReactionBubble]
  );

  const sendChatMessage = useCallback(
    async (text: string) => {
      if (!session) return;
      const trimmed = text.trim();
      if (!trimmed) return;
      soundEngine.playClick();
      const created = await sendRoomChat(session.code, session.memberToken, trimmed);
      if (created) {
        setRoomState((prev) =>
          prev
            ? {
                ...prev,
                messages: [...(prev.messages ?? []), created].slice(-30),
              }
            : prev
        );
      }
    },
    [session]
  );

  const claimGuestScore = useCallback(async (): Promise<boolean> => {
    if (!session) return false;
    return claimOnlineRoomScore(session.code, session.memberToken);
  }, [session]);

  // 30-second AFK turn countdown + auto-roll when time runs out
  useEffect(() => {
    if (!session || !roomState || roomState.room.status !== 'playing') {
      setTurnSecondsLeft(null);
      return;
    }
    const active = roomState.players[roomState.room.current_player_index];
    if (!active || active.is_bot || active.skip_next_turn) {
      setTurnSecondsLeft(null);
      return;
    }
    const startedMs = roomState.room.turn_started_at
      ? new Date(roomState.room.turn_started_at).getTime()
      : Date.now();

    const tick = () => {
      const elapsed = Math.floor((Date.now() - startedMs) / 1000);
      const remaining = Math.max(0, 30 - elapsed);
      setTurnSecondsLeft(remaining);
      if (remaining === 0 && !busyRef.current) {
        // Host or active player triggers the AFK auto-roll cleanly
        if (session.isHost || active.id === session.playerId) {
          void rollOnline(true);
        }
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [session, roomState, rollOnline]);

  const restartOnlineRoom = useCallback(async () => {
    if (!session || !session.isHost) return;
    const updated = await startRoomGame(session.code);
    lastSeqRef.current = 0;
    busyRef.current = false;
    setRoomState(updated);
    setOnlineLogs([
      {
        id: `room-restart-${Date.now()}`,
        playerId: 'system',
        playerName: 'YALE',
        playerColor: '#D97706',
        message: `New match started in Room ${session.code}!`,
        tone: 'positive',
        timestamp: Date.now(),
      },
    ]);
  }, [session]);

  // Host automatically advances Bot turns and Skipped turns
  useEffect(() => {
    if (!session?.isHost || !roomState || roomState.room.status !== 'playing') {
      return;
    }
    if (isRollingOnline || busyRef.current) return;
    const active = roomState.players[roomState.room.current_player_index];
    if (!active) return;

    if (active.is_bot || active.skip_next_turn) {
      const timer = window.setTimeout(() => {
        void rollOnline();
      }, 900);
      return () => window.clearTimeout(timer);
    }
  }, [session, roomState, isRollingOnline, rollOnline]);

  // Map room players into standard PlayerState[] for YaleBoard & sidebar reuse
  const onlinePlayers: PlayerState[] = (roomState?.players ?? []).map((p) => ({
    id: p.id,
    name: p.display_name,
    color: p.color,
    accent: p.accent,
    avatar: p.avatar,
    isBot: p.is_bot,
    position: p.position,
    skipNextTurn: p.skip_next_turn,
    trappedAtRoadblock: p.trapped_at_roadblock,
    stats: {
      rolls: p.rolls,
      shortcutsTaken: p.shortcuts_taken,
      hazardsHit: p.hazards_hit,
      turnsMissed: p.turns_missed,
    },
  }));

  const isInActiveOnlineGame =
    Boolean(session) &&
    Boolean(roomState) &&
    (roomState?.room.status === 'playing' ||
      roomState?.room.status === 'finished' ||
      roomState?.room.status === 'ended');

  const isHostEnded = roomState?.room.status === 'ended';

  const onlineCurrentPlayer =
    onlinePlayers[roomState?.room.current_player_index ?? 0] ?? null;

  const isMyOnlineTurn =
    Boolean(session) &&
    roomState?.room.status === 'playing' &&
    onlineCurrentPlayer?.id === session?.playerId;

  const onlineChatMessages: RoomChatMessage[] = roomState?.messages ?? [];

  return {
    session,
    roomState,
    setRoomState,
    inviteCodeFromUrl,
    isInActiveOnlineGame,
    isHostEnded,
    onlinePlayers,
    onlineCurrentPlayer,
    isMyOnlineTurn,
    isRollingOnline,
    onlineDisplayDice,
    onlineAnimatedPositions,
    onlineToast,
    onlineLogs,
    onlineChatMessages,
    turnSecondsLeft,
    floatingReactions,
    enterRoom,
    leaveRoom,
    rollOnline,
    sendReaction,
    sendChatMessage,
    claimGuestScore,
    restartOnlineRoom,
  };
}
