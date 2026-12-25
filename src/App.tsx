import { useEffect, useRef, useState } from 'react';
import {
  Image as ImageIcon,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  MessageCircle,
  Music,
  RotateCcw,
  Send,
  Settings,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { soundEngine } from './audio/soundEngine';
import { AuthModal } from './components/AuthModal';
import { DiceRoller } from './components/DiceRoller';
import { LeaderboardModal } from './components/LeaderboardModal';
import { LobbyModal } from './components/LobbyModal';
import { ProfileModal } from './components/ProfileModal';
import { RoomModal } from './components/RoomModal';
import { VictoryModal } from './components/VictoryModal';
import { YaleBoard } from './components/YaleBoard';
import { BOARD_ART_OPTIONS, FINISH_TILE, getEffectCopy } from './game/boardData';
import type { BoardArtStyle, BoardTile } from './game/types';
import { useGameEngine } from './game/useGameEngine';
import { useOnlineRoom } from './game/useOnlineRoom';
import { saveMatchResult, syncUserProfile } from './lib/api';
import { authClient, isNeonAuthConfigured } from './lib/auth';

export default function App() {
  const {
    gameState,
    isRolling,
    isAnimatingMove,
    displayDice,
    animatedPositions,
    toast,
    startGame,
    setBoardArt,
    setPrimaryAvatar,
    setPrimaryName,
    rollDice,
  } = useGameEngine();

  const { data: session, refetch: refetchSession } = authClient.useSession();
  const authUser = session?.user ?? null;

  const online = useOnlineRoom();

  const [sfxOn, setSfxOn] = useState(true);
  const [musicOn, setMusicOn] = useState(false);
  const [volume, setVolume] = useState(0.65);
  const [selectedTile, setSelectedTile] = useState<BoardTile | null>(null);
  const [showSetupModal, setShowSetupModal] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showRoomModal, setShowRoomModal] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [dismissedVictory, setDismissedVictory] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [sidebarFeedTab, setSidebarFeedTab] = useState<'log' | 'chat'>('log');
  const [chatInput, setChatInput] = useState('');
  const [customDisplayName, setCustomDisplayName] = useState<string | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [scoreSyncStatus, setScoreSyncStatus] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle');
  const savedWinnerTurnRef = useRef<number | null>(null);
  const claimedRoomRef = useRef<string | null>(null);
  const syncedUserIdRef = useRef<string | null>(null);

  // Close Menu dropdown when clicking outside
  useEffect(() => {
    if (!showMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowMenu(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [showMenu]);

  // Auto-open RoomModal if user arrived via ?room=CODE invite link
  useEffect(() => {
    if (online.inviteCodeFromUrl) {
      setShowRoomModal(true);
    }
  }, [online.inviteCodeFromUrl]);

  // Auto-close RoomModal for all players when host starts the match
  useEffect(() => {
    if (online.roomState?.room.status === 'playing') {
      setShowRoomModal(false);
    }
  }, [online.roomState?.room.status]);

  const activePlayers = online.isInActiveOnlineGame
    ? online.onlinePlayers
    : gameState.players;
  const activeBoardArt = online.isInActiveOnlineGame && online.roomState
    ? online.roomState.room.board_art
    : gameState.rules.boardArt;
  const activeAnimatedPositions = online.isInActiveOnlineGame
    ? online.onlineAnimatedPositions
    : animatedPositions;
  const activeToast = online.isInActiveOnlineGame ? online.onlineToast : toast;
  const activeLogs = online.isInActiveOnlineGame ? online.onlineLogs : gameState.logs;
  const activeTurnNumber = online.isInActiveOnlineGame && online.roomState
    ? online.roomState.room.turn_number
    : gameState.turnNumber;
  const activeDisplayDice = online.isInActiveOnlineGame
    ? online.onlineDisplayDice
    : displayDice;
  const activeIsRolling = online.isInActiveOnlineGame
    ? online.isRollingOnline
    : isRolling;

  const currentPlayer = online.isInActiveOnlineGame
    ? online.onlineCurrentPlayer
    : gameState.players[gameState.currentPlayerIndex];
  const winner = online.isInActiveOnlineGame
    ? online.roomState?.room.winner_player_id
      ? online.onlinePlayers.find(
          (p) => p.id === online.roomState?.room.winner_player_id
        ) ?? null
      : null
    : gameState.winnerId
      ? gameState.players.find((p) => p.id === gameState.winnerId) ?? null
      : null;
  const isFinished = online.isInActiveOnlineGame
    ? online.roomState?.room.status === 'finished'
    : gameState.phase === 'finished';

  // Reset victory modal dismissal whenever a new match begins
  useEffect(() => {
    if (!isFinished) {
      setDismissedVictory(false);
    }
  }, [isFinished]);

  // Sync Player 1 name & profile ONCE per sign-in, and revert to "Cabin" when signed out
  const authUserId = authUser?.id ?? null;
  const authUserName = authUser?.name ?? null;
  const authUserEmail = authUser?.email ?? null;

  useEffect(() => {
    if (!authUserId) {
      syncedUserIdRef.current = null;
      setCustomDisplayName(null);
      setPrimaryName('Cabin');
      return;
    }
    if (syncedUserIdRef.current === authUserId) return;
    syncedUserIdRef.current = authUserId;

    const signedInName =
      authUserName || authUserEmail?.split('@')[0] || 'Player';
    setPrimaryName(signedInName);
    void syncUserProfile({
      displayName: signedInName,
      email: authUserEmail || undefined,
    }).then((profile) => {
      if (profile?.display_name) {
        setCustomDisplayName(profile.display_name);
        setPrimaryName(profile.display_name);
      }
      if (profile?.avatar) {
        setPrimaryAvatar(profile.avatar);
      }
    });
  }, [authUserId, authUserName, authUserEmail, setPrimaryAvatar, setPrimaryName]);

  // Claim an online guest room match score automatically if guest signs in on Victory screen
  useEffect(() => {
    if (
      !online.isInActiveOnlineGame ||
      !isFinished ||
      !authUser ||
      !online.session
    ) {
      return;
    }
    const claimKey = `${online.session.code}-${online.roomState?.room.turn_number}`;
    if (claimedRoomRef.current === claimKey) return;
    claimedRoomRef.current = claimKey;
    setScoreSyncStatus('saving');
    void online
      .claimGuestScore()
      .then((ok) => setScoreSyncStatus(ok ? 'saved' : 'error'))
      .catch(() => setScoreSyncStatus('error'));
  }, [online, isFinished, authUser]);

  // Save completed match to database (user_profiles, leaderboard, game_matches) when signed in
  useEffect(() => {
    if (gameState.phase !== 'finished') {
      setScoreSyncStatus('idle');
      return;
    }
    if (
      !winner ||
      !authUser ||
      savedWinnerTurnRef.current === gameState.turnNumber
    ) {
      return;
    }
    savedWinnerTurnRef.current = gameState.turnNumber;
    const primaryHuman = gameState.players.find((p) => !p.isBot) ?? gameState.players[0];
    const opponents = gameState.players.filter((p) => p.id !== primaryHuman.id);
    const vsBot = opponents.some((p) => p.isBot);
    setScoreSyncStatus('saving');
    void saveMatchResult({
      playerName: customDisplayName || primaryHuman.name || authUser.name || 'Player',
      opponentNames: opponents.map((p) => p.name).join(', '),
      vsBot,
      winnerName: winner.name,
      didWin: winner.id === primaryHuman.id,
      rolls: primaryHuman.stats.rolls,
      shortcutsTaken: primaryHuman.stats.shortcutsTaken,
      hazardsHit: primaryHuman.stats.hazardsHit,
      boardArt: gameState.rules.boardArt,
      avatar: primaryHuman.avatar,
    })
      .then((ok) => setScoreSyncStatus(ok ? 'saved' : 'error'))
      .catch(() => setScoreSyncStatus('error'));
  }, [gameState, winner, authUser]);

  // Spacebar shortcut to roll die & Escape to close modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        setShowSetupModal(false);
        setShowAuthModal(false);
        setShowLeaderboard(false);
        setShowProfileModal(false);
        setShowRoomModal(false);
        setShowLeaveConfirm(false);
        setDismissedVictory(true);
        setShowMenu(false);
        return;
      }
      if (
        e.code === 'Space' &&
        !isFinished &&
        !showSetupModal &&
        !showAuthModal &&
        !showLeaderboard &&
        !showProfileModal &&
        !showRoomModal
      ) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        if (online.isInActiveOnlineGame) {
          if (online.isMyOnlineTurn) void online.rollOnline();
        } else if (currentPlayer && !currentPlayer.isBot) {
          void rollDice();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isFinished,
    currentPlayer,
    rollDice,
    online,
    showSetupModal,
    showAuthModal,
    showLeaderboard,
    showProfileModal,
    showRoomModal,
  ]);

  const toggleSfx = () => {
    const next = !sfxOn;
    setSfxOn(next);
    soundEngine.setSfxEnabled(next);
    if (next) soundEngine.playClick();
  };

  const toggleMusic = () => {
    soundEngine.unlock();
    const next = !musicOn;
    setMusicOn(next);
    soundEngine.setMusicEnabled(next);
  };

  const handleVolumeChange = (nextVol: number) => {
    setVolume(nextVol);
    soundEngine.setVolume(nextVol);
  };

  const handleSignOut = async () => {
    if (isSigningOut) return;
    soundEngine.playClick();
    setIsSigningOut(true);
    try {
      await authClient.signOut();
      refetchSession();
      setShowProfileModal(false);
    } finally {
      setIsSigningOut(false);
    }
  };

  const handleQuickRestart = () => {
    savedWinnerTurnRef.current = null;
    startGame(
      gameState.players.map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        accent: p.accent,
        avatar: p.avatar,
        isBot: p.isBot,
      })),
      gameState.rules
    );
  };

  const resolvedUserName =
    customDisplayName || authUser?.name || authUser?.email?.split('@')[0] || null;

  const lobbyPlayers = gameState.players.map((p, idx) =>
    idx === 0 && resolvedUserName ? { ...p, name: resolvedUserName } : p
  );

  return (
    <div className="app-shell">
      {/* Top Bar */}
      <header className="top-bar">
        <div className="brand-group">
          <div className="brand-badge">🎓 YALE</div>
          <div>
            <div className="brand-subtitle">Classic Adventure Board Game</div>
            <div style={{ fontSize: '0.78rem', color: '#6b5344', fontWeight: 700 }}>
              Cabin the Brave vs. Viki • 33 Tiles to Fortress
            </div>
          </div>
        </div>

        <div className="toolbar-actions">
          <button
            type="button"
            className={`btn ${online.session ? 'btn-active' : 'btn-primary'}`}
            onClick={() => {
              soundEngine.playClick();
              setShowMenu(false);
              setShowRoomModal(true);
            }}
            title="Create or Join Online Room (Up to 10 Players)"
          >
            <Users size={16} />
            {online.session ? `Room: ${online.session.code}` : 'Rooms'}
          </button>

          <button
            type="button"
            className="btn"
            onClick={() => {
              soundEngine.playClick();
              setShowMenu(false);
              setShowLeaderboard(true);
            }}
            title="Leaderboard"
          >
            <Trophy size={16} />
            Leaderboard
          </button>

          {/* Compact Menu Bar Dropdown */}
          <div className="menu-wrapper" ref={menuRef}>
            <button
              type="button"
              className={`btn ${showMenu ? 'btn-primary' : ''}`}
              onClick={() => {
                soundEngine.playClick();
                setShowMenu((v) => !v);
              }}
              aria-expanded={showMenu}
              title="Game Menu (Board, Sound, Setup, Restart)"
            >
              <Menu size={16} />
              Menu
            </button>

            {showMenu && (
              <div className="menu-dropdown">
                <span className="menu-section-label">Game</span>
                <button
                  type="button"
                  className="btn btn-primary menu-item-btn"
                  onClick={() => {
                    soundEngine.playClick();
                    setShowMenu(false);
                    setShowSetupModal(true);
                  }}
                >
                  <Settings size={15} />
                  Play / Setup
                </button>
                <button
                  type="button"
                  className="btn menu-item-btn"
                  onClick={() => {
                    setShowMenu(false);
                    handleQuickRestart();
                  }}
                >
                  <RotateCcw size={15} />
                  Restart Match
                </button>

                <div className="menu-divider" />
                <span className="menu-section-label">Board Artwork</span>
                <button
                  type="button"
                  className="btn menu-item-btn"
                  onClick={() => {
                    const next: BoardArtStyle =
                      gameState.rules.boardArt === 'hd' ? 'vintage' : 'hd';
                    setBoardArt(next);
                  }}
                >
                  <ImageIcon size={15} />
                  {BOARD_ART_OPTIONS[gameState.rules.boardArt].label} (Switch)
                </button>

                <div className="menu-divider" />
                <span className="menu-section-label">Sound &amp; Music</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className={`btn ${sfxOn ? 'btn-active' : ''}`}
                    style={{ flex: 1 }}
                    onClick={toggleSfx}
                  >
                    {sfxOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
                    SFX {sfxOn ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    className={`btn ${musicOn ? 'btn-active' : ''}`}
                    style={{ flex: 1 }}
                    onClick={toggleMusic}
                  >
                    <Music size={15} />
                    Music {musicOn ? 'On' : 'Off'}
                  </button>
                </div>
                <div
                  className="volume-control"
                  style={{ width: '100%', justifyContent: 'space-between' }}
                >
                  <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#573b26' }}>
                    Volume
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={volume}
                    style={{ width: 135 }}
                    onChange={(e) => handleVolumeChange(Number(e.target.value))}
                    aria-label="Master Volume"
                  />
                </div>
              </div>
            )}
          </div>

          {isNeonAuthConfigured &&
            (authUser ? (
              <>
                <button
                  type="button"
                  className="btn btn-active"
                  onClick={() => {
                    soundEngine.playClick();
                    setShowMenu(false);
                    setShowProfileModal(true);
                  }}
                  title="View Profile & Stats"
                >
                  <User size={15} />
                  {customDisplayName || authUser.name || authUser.email?.split('@')[0]}
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={isSigningOut}
                  onClick={() => {
                    setShowMenu(false);
                    void handleSignOut();
                  }}
                  title="Sign Out"
                >
                  {isSigningOut ? (
                    <Loader2 size={15} className="spin" />
                  ) : (
                    <LogOut size={15} />
                  )}
                  {isSigningOut ? 'Signing out...' : 'Sign Out'}
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  soundEngine.playClick();
                  setShowMenu(false);
                  setShowAuthModal(true);
                }}
              >
                <LogIn size={16} />
                Sign In
              </button>
            ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="game-grid">
        {/* Left: Illustrated YALE Board */}
        <section className="board-card">
          {activeToast && (
            <div className={`toast-banner toast-${activeToast.tone}`}>
              <div className="font-display" style={{ fontSize: '1.08rem', fontWeight: 700 }}>
                {activeToast.title}
              </div>
              <div style={{ fontSize: '0.88rem', fontWeight: 700, marginTop: 2 }}>
                {activeToast.description}
              </div>
            </div>
          )}

          {/* Floating Emoji Reactions over Board */}
          {online.floatingReactions.length > 0 && (
            <div className="reaction-overlay" aria-live="polite">
              {online.floatingReactions.map((r, idx) => (
                <div
                  key={r.id}
                  className="reaction-bubble"
                  style={{ left: `${22 + ((idx * 17) % 56)}%` }}
                >
                  <span style={{ fontSize: '1.8rem' }}>{r.emoji}</span>
                  <span className="reaction-sender">{r.playerName}</span>
                </div>
              ))}
            </div>
          )}

          <YaleBoard
            players={activePlayers}
            currentPlayerId={currentPlayer?.id ?? ''}
            animatedPositions={activeAnimatedPositions}
            theme={gameState.rules.theme}
            boardArt={activeBoardArt}
            onSelectTile={(tile) => {
              soundEngine.playClick();
              setSelectedTile(tile);
            }}
          />

          {selectedTile?.effect && (
            <div className="tile-inspector">
              <div>
                <strong>
                  Tile {selectedTile.id} —{' '}
                  {getEffectCopy(selectedTile.effect, gameState.rules.theme).title}:
                </strong>{' '}
                {getEffectCopy(selectedTile.effect, gameState.rules.theme).description}
              </div>
              <button
                type="button"
                className="btn"
                style={{ padding: '4px 10px', fontSize: '0.8rem' }}
                onClick={() => setSelectedTile(null)}
              >
                Close
              </button>
            </div>
          )}
        </section>

        {/* Right: Controls, Players & Adventure Log */}
        <aside className="sidebar">
          {online.isInActiveOnlineGame && online.session && (
            <div
              className="panel-card"
              style={{
                padding: '9px 12px',
                background: '#fef9c3',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <div style={{ fontSize: '0.84rem', fontWeight: 800 }}>
                  🌐 Online Room <strong>{online.session.code}</strong>
                </div>
                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                  onClick={() => {
                    soundEngine.playClick();
                    setShowLeaveConfirm(true);
                  }}
                >
                  {online.session.isHost ? 'Leave & End Room' : 'Leave Room'}
                </button>
              </div>
              {/* Quick Emoji Reaction Bar */}
              <div className="reaction-bar">
                {['😂', '🔥', '😱', '👏', '💀', '🎉'].map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    className="reaction-btn"
                    title={`React with ${emoji}`}
                    onClick={() => void online.sendReaction(emoji)}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          )}

          {currentPlayer && (
            <DiceRoller
              value={activeDisplayDice}
              isRolling={activeIsRolling}
              disabled={
                online.isInActiveOnlineGame
                  ? activeIsRolling || !online.isMyOnlineTurn || isFinished
                  : isRolling || isAnimatingMove || gameState.phase !== 'playing'
              }
              currentPlayer={currentPlayer}
              waitingForRemote={
                online.isInActiveOnlineGame && !online.isMyOnlineTurn && !currentPlayer.isBot
              }
              turnSecondsLeft={
                online.isInActiveOnlineGame ? online.turnSecondsLeft : null
              }
              requireSixToStart={
                online.isInActiveOnlineGame && online.roomState
                  ? online.roomState.room.require_six_to_start
                  : gameState.rules.requireSixToStart
              }
              onRoll={() =>
                void (online.isInActiveOnlineGame
                  ? online.rollOnline()
                  : rollDice())
              }
            />
          )}

          {/* Player Roster */}
          <div className="panel-card">
            <h2 className="panel-title">
              <span>Players ({activePlayers.length})</span>
              <span style={{ fontSize: '0.82rem', color: '#6b5344' }}>
                Turn #{activeTurnNumber}
              </span>
            </h2>
            <div className="player-list">
              {activePlayers.map((p) => {
                const pos = activeAnimatedPositions[p.id] ?? p.position;
                const pct = Math.round((pos / FINISH_TILE) * 100);
                const isActive =
                  p.id === currentPlayer?.id && !isFinished;
                return (
                  <div
                    key={p.id}
                    className={`player-row ${isActive ? 'active' : ''}`}
                  >
                    <div
                      className="player-avatar"
                      style={{ background: p.color, color: '#fff' }}
                    >
                      {p.avatar}
                    </div>
                    <div className="player-info">
                      <div className="player-name-line">
                        <span>{p.name}</span>
                        {online.session?.playerId === p.id && (
                          <span className="badge" style={{ background: '#dcfce7', color: '#14532d' }}>
                            You
                          </span>
                        )}
                        {online.roomState?.players.find((rp) => rp.id === p.id)?.has_left && (
                          <span className="badge badge-warn">Left</span>
                        )}
                        {p.isBot && <span className="badge badge-bot">Bot</span>}
                        {p.trappedAtRoadblock && (
                          <span className="badge badge-warn">Blocked</span>
                        )}
                        {p.skipNextTurn && (
                          <span className="badge badge-warn">Skip Next</span>
                        )}
                      </div>
                      <div className="progress-track">
                        <div
                          className="progress-fill"
                          style={{ width: `${pct}%`, background: p.color }}
                        />
                      </div>
                    </div>
                    <div
                      className="font-display"
                      style={{ fontWeight: 700, fontSize: '0.92rem', color: '#3a2618' }}
                    >
                      {pos === 0 ? 'START' : `${pos}/33`}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Adventure Log / In-Room Quick Chat */}
          <div className="panel-card">
            <div className="panel-title">
              <span>
                {online.isInActiveOnlineGame && sidebarFeedTab === 'chat'
                  ? 'Room Chat'
                  : 'Adventure Log'}
              </span>
              {online.isInActiveOnlineGame && (
                <div style={{ display: 'flex', gap: 5 }}>
                  <button
                    type="button"
                    className={`btn ${sidebarFeedTab === 'log' ? 'btn-primary' : ''}`}
                    style={{ padding: '3px 8px', fontSize: '0.74rem' }}
                    onClick={() => setSidebarFeedTab('log')}
                  >
                    Log
                  </button>
                  <button
                    type="button"
                    className={`btn ${sidebarFeedTab === 'chat' ? 'btn-primary' : ''}`}
                    style={{ padding: '3px 8px', fontSize: '0.74rem' }}
                    onClick={() => setSidebarFeedTab('chat')}
                  >
                    <MessageCircle size={12} />
                    Chat ({online.onlineChatMessages.length})
                  </button>
                </div>
              )}
            </div>

            {online.isInActiveOnlineGame && sidebarFeedTab === 'chat' ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  flex: 1,
                  minHeight: 0,
                  gap: 8,
                }}
              >
                <div className="log-list">
                  {online.onlineChatMessages.length === 0 ? (
                    <div className="log-item">
                      No messages yet — say hi to the room!
                    </div>
                  ) : (
                    online.onlineChatMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className="log-item"
                        style={{ borderLeftColor: msg.player_color }}
                      >
                        <strong style={{ color: msg.player_color }}>
                          {msg.player_name}:
                        </strong>{' '}
                        {msg.message}
                      </div>
                    ))
                  )}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!chatInput.trim()) return;
                    const text = chatInput;
                    setChatInput('');
                    void online.sendChatMessage(text);
                  }}
                  style={{ display: 'flex', gap: 6 }}
                >
                  <input
                    type="text"
                    className="text-input"
                    placeholder="Quick banter..."
                    maxLength={140}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    style={{ padding: '6px 10px', fontSize: '0.84rem' }}
                  />
                  <button
                    type="submit"
                    className="btn btn-primary"
                    style={{ padding: '6px 10px' }}
                    aria-label="Send message"
                  >
                    <Send size={14} />
                  </button>
                </form>
              </div>
            ) : (
              <div className="log-list">
                {activeLogs.map((entry) => (
                  <div key={entry.id} className={`log-item ${entry.tone}`}>
                    {entry.message}
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </main>

      {/* Lobby / Setup Modal (opened on demand via Play / Setup) */}
      {showSetupModal && (
        <LobbyModal
          initialPlayers={lobbyPlayers}
          initialRules={gameState.rules}
          isSignedIn={Boolean(authUser)}
          onClose={() => setShowSetupModal(false)}
          onStart={(players, rules) => {
            setShowSetupModal(false);
            startGame(players, rules);
          }}
        />
      )}

      {/* Victory / Result Modal (personalized to this viewer) */}
      {isFinished && winner && !showSetupModal && !dismissedVictory && (
        <VictoryModal
          winner={winner}
          viewer={
            online.isInActiveOnlineGame
              ? online.onlinePlayers.find((p) => p.id === online.session?.playerId) ??
                online.onlinePlayers[0] ??
                winner
              : gameState.players.find((p) => !p.isBot) ??
                gameState.players[0] ??
                winner
          }
          isSignedIn={Boolean(authUser)}
          isOnlineRoom={online.isInActiveOnlineGame}
          isRoomHost={Boolean(online.session?.isHost)}
          scoreSyncStatus={online.isInActiveOnlineGame ? 'saved' : scoreSyncStatus}
          onClose={() => setDismissedVictory(true)}
          onSignIn={() => {
            soundEngine.playClick();
            setShowAuthModal(true);
          }}
          onPlayAgain={() => {
            if (online.isInActiveOnlineGame) {
              if (online.session?.isHost) {
                void online.restartOnlineRoom();
              }
            } else {
              handleQuickRestart();
            }
          }}
          onLeaveRoom={() => {
            soundEngine.playClick();
            setShowLeaveConfirm(true);
          }}
          onBackToLobby={() => {
            setShowSetupModal(true);
          }}
        />
      )}

      {/* Online Room Modal (Create / Join / Waiting Lobby) */}
      {showRoomModal && (
        <RoomModal
          isSignedIn={Boolean(authUser)}
          userName={resolvedUserName || 'Player'}
          userAvatar={gameState.players[0]?.avatar || '🏍️'}
          initialInviteCode={online.inviteCodeFromUrl}
          activeSession={online.session}
          activeRoomState={online.roomState}
          onRequireSignIn={() => setShowAuthModal(true)}
          onJoinedRoom={(newSession, state) => {
            online.enterRoom(newSession, state);
          }}
          onRoomUpdated={(state) => online.setRoomState(state)}
          onLeaveRoom={() => {
            setShowRoomModal(false);
            setShowLeaveConfirm(true);
          }}
          onClose={() => setShowRoomModal(false)}
        />
      )}

      {/* Confirm Leave Room Dialog */}
      {showLeaveConfirm && online.session && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowLeaveConfirm(false);
          }}
        >
          <div className="modal-card" style={{ maxWidth: 420, textAlign: 'center' }}>
            <h2 className="font-display" style={{ margin: '0 0 8px', color: '#b91c1c' }}>
              {online.session.isHost
                ? `Leave & End Room ${online.session.code}?`
                : `Leave Room ${online.session.code}?`}
            </h2>
            <p style={{ margin: '0 0 18px', fontWeight: 700, color: '#573b26', fontSize: '0.92rem' }}>
              {online.session.isHost
                ? 'As the host, leaving will immediately end the game for all players in this room.'
                : 'Are you sure you want to leave? Your color and position will stay reserved so you can rejoin anytime with the same name.'}
            </p>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="btn"
                style={{ flex: 1, padding: '10px' }}
                onClick={() => setShowLeaveConfirm(false)}
              >
                Stay in Room
              </button>
              <button
                type="button"
                className="btn btn-danger"
                style={{ flex: 1, padding: '10px' }}
                onClick={() => {
                  setShowLeaveConfirm(false);
                  void online.leaveRoom();
                }}
              >
                {online.session.isHost ? 'Yes, End & Leave' : 'Yes, Leave Room'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Host Ended Match Notice (for remaining players) */}
      {online.isHostEnded && online.session && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 420, textAlign: 'center' }}>
            <h2 className="font-display" style={{ margin: '0 0 8px', color: '#b91c1c' }}>
              Room Ended by Host
            </h2>
            <p style={{ margin: '0 0 18px', fontWeight: 700, color: '#573b26', fontSize: '0.94rem' }}>
              The host has left Room {online.session.code}, so this match has ended.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%', padding: '12px' }}
              onClick={() => void online.leaveRoom()}
            >
              Back to Home Board
            </button>
          </div>
        </div>
      )}

      {/* Neon Auth Modal (Google + Email/Password) */}
      {showAuthModal && (
        <AuthModal
          onClose={() => setShowAuthModal(false)}
          onSuccess={() => refetchSession()}
        />
      )}

      {/* Leaderboard Modal */}
      {showLeaderboard && (
        <LeaderboardModal
          isSignedIn={Boolean(authUser)}
          onClose={() => setShowLeaderboard(false)}
        />
      )}

      {/* Profile Modal */}
      {showProfileModal && authUser && (
        <ProfileModal
          userName={
            customDisplayName || authUser.name || authUser.email?.split('@')[0] || 'Player'
          }
          userEmail={authUser.email}
          isSigningOut={isSigningOut}
          onAvatarChange={setPrimaryAvatar}
          onNameChange={(newName) => {
            setCustomDisplayName(newName);
            setPrimaryName(newName);
          }}
          onClose={() => setShowProfileModal(false)}
          onSignOut={() => void handleSignOut()}
        />
      )}
    </div>
  );
}
