import { useEffect, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Link2,
  Lock,
  LogIn,
  Play,
  Plus,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  AVATAR_CHOICES,
  BOARD_ART_OPTIONS,
  COLOR_CHOICES,
  MAX_PLAYERS,
} from '../game/boardData';
import type { BoardArtStyle } from '../game/types';
import {
  addRoomBot,
  createRoom,
  getRoom,
  joinRoom,
  removeRoomPlayer,
  startRoomGame,
  type RoomStatePayload,
  type StoredRoomSession,
} from '../lib/roomApi';

interface RoomModalProps {
  isSignedIn: boolean;
  userName: string;
  userAvatar: string;
  initialInviteCode?: string | null;
  activeSession: StoredRoomSession | null;
  activeRoomState: RoomStatePayload | null;
  onRequireSignIn: () => void;
  onJoinedRoom: (session: StoredRoomSession, state: RoomStatePayload) => void;
  onRoomUpdated: (state: RoomStatePayload) => void;
  onLeaveRoom: () => void;
  onClose: () => void;
}

export function RoomModal({
  isSignedIn,
  userName,
  userAvatar,
  initialInviteCode,
  activeSession,
  activeRoomState,
  onRequireSignIn,
  onJoinedRoom,
  onRoomUpdated,
  onLeaveRoom,
  onClose,
}: RoomModalProps) {
  const [tab, setTab] = useState<'create' | 'join'>(
    initialInviteCode || !isSignedIn ? 'join' : 'create'
  );
  const [roomCodeInput, setRoomCodeInput] = useState(
    (initialInviteCode || '').toUpperCase()
  );
  const [nickname, setNickname] = useState(isSignedIn ? userName : '');
  const [selectedAvatar, setSelectedAvatar] = useState(userAvatar || '🏍️');
  const [selectedColor, setSelectedColor] = useState(COLOR_CHOICES[0]);
  const [boardArt, setBoardArt] = useState<BoardArtStyle>('vintage');
  const [requireSixToStart, setRequireSixToStart] = useState(false);
  const [exactRollToWin, setExactRollToWin] = useState(false);

  const [previewRoom, setPreviewRoom] = useState<RoomStatePayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const [error, setError] = useState<string | null>(null);

  // If invite code came from URL, fetch preview so joiner sees taken colors & current players
  useEffect(() => {
    const code = roomCodeInput.trim().toUpperCase();
    if (tab !== 'join' || code.length !== 6 || activeSession) {
      setPreviewRoom(null);
      return;
    }
    let alive = true;
    getRoom(code)
      .then((data) => {
        if (!alive) return;
        setPreviewRoom(data);
        const taken = new Set(data.players.map((p) => p.color));
        if (taken.has(selectedColor.color)) {
          const free = COLOR_CHOICES.find((c) => !taken.has(c.color));
          if (free) setSelectedColor(free);
        }
      })
      .catch(() => {
        if (alive) setPreviewRoom(null);
      });
    return () => {
      alive = false;
    };
  }, [roomCodeInput, tab, activeSession]);

  const takenColorsInPreview = new Set(
    previewRoom?.players.map((p) => p.color) ?? []
  );

  const handleCreate = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await createRoom({
        displayName: userName,
        avatar: selectedAvatar,
        color: selectedColor.color,
        accent: selectedColor.accent,
        boardArt,
        requireSixToStart,
        exactRollToWin,
      });
      if (res.playerId && res.memberToken) {
        onJoinedRoom(
          {
            code: res.room.code,
            playerId: res.playerId,
            memberToken: res.memberToken,
            isHost: true,
          },
          res
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create room');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = roomCodeInput.trim().toUpperCase();
    if (code.length < 4) {
      setError('Enter a valid 6-character room code.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const res = await joinRoom(code, {
        displayName: nickname.trim() || (isSignedIn ? userName : 'Guest'),
        avatar: selectedAvatar,
        color: selectedColor.color,
      });
      if (res.playerId && res.memberToken) {
        const me = res.players.find((p) => p.id === res.playerId);
        onJoinedRoom(
          {
            code: res.room.code,
            playerId: res.playerId,
            memberToken: res.memberToken,
            isHost: Boolean(me?.is_host),
          },
          res
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join room');
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async (kind: 'code' | 'link') => {
    if (!activeRoomState) return;
    const code = activeRoomState.room.code;
    const text =
      kind === 'link'
        ? `${window.location.origin}/?room=${code}`
        : code;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleAddBot = async () => {
    if (!activeRoomState) return;
    setError(null);
    setBusy(true);
    try {
      const updated = await addRoomBot(activeRoomState.room.code);
      onRoomUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add bot');
    } finally {
      setBusy(false);
    }
  };

  const handleRemovePlayer = async (playerId: string) => {
    if (!activeRoomState) return;
    setError(null);
    setBusy(true);
    try {
      const updated = await removeRoomPlayer(activeRoomState.room.code, playerId);
      onRoomUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove player');
    } finally {
      setBusy(false);
    }
  };

  const handleStartRoom = async () => {
    if (!activeRoomState) return;
    setError(null);
    setBusy(true);
    try {
      const updated = await startRoomGame(activeRoomState.room.code);
      onRoomUpdated(updated);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start game');
    } finally {
      setBusy(false);
    }
  };

  const inWaitingRoom =
    Boolean(activeSession) &&
    Boolean(activeRoomState) &&
    activeRoomState?.room.status === 'waiting';

  const inActiveMatch =
    Boolean(activeSession) &&
    Boolean(activeRoomState) &&
    activeRoomState?.room.status === 'playing';

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card" style={{ maxWidth: 540, position: 'relative' }}>
        <button
          type="button"
          className="btn"
          onClick={onClose}
          aria-label="Close"
          style={{ position: 'absolute', top: 14, right: 14, padding: '6px 8px', zIndex: 10 }}
        >
          <X size={16} />
        </button>

        <h2
          className="font-display"
          style={{ margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 8 }}
        >
          <Users size={22} color="#d97706" /> Online Room (Up to {MAX_PLAYERS} Players)
        </h2>

        {inActiveMatch && activeRoomState && activeSession ? (
          <div
            style={{
              padding: 18,
              borderRadius: 16,
              background: '#fef9c3',
              border: '2.5px solid #231810',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              textAlign: 'center',
            }}
          >
            <div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#451a03' }}>
              Match in Progress — Room {activeRoomState.room.code}
            </div>
            <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#573b26' }}>
              You cannot create or join another room while this game is still running. Finish the match or leave this room first.
            </div>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#6b5344' }}>
              {activeRoomState.players.length} players active • Turn #{activeRoomState.room.turn_number}
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1, padding: '10px' }}
                onClick={onClose}
              >
                Back to Game
              </button>
              <button
                type="button"
                className="btn btn-danger"
                style={{ padding: '10px 16px' }}
                onClick={onLeaveRoom}
              >
                {activeSession.isHost ? 'Leave & End Room' : 'Leave Room'}
              </button>
            </div>
          </div>
        ) : inWaitingRoom && activeRoomState && activeSession ? (
          <div>
            {/* Invite Code & Share Link Banner */}
            <div
              style={{
                padding: 14,
                borderRadius: 16,
                background: '#fef9c3',
                border: '2.5px solid #231810',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                marginBottom: 14,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <div>
                  <div style={{ fontSize: '0.76rem', fontWeight: 800, color: '#6b5344' }}>
                    ROOM CODE
                  </div>
                  <div
                    className="font-comic"
                    style={{ fontSize: '2rem', color: '#b91c1c', letterSpacing: '0.12em' }}
                  >
                    {activeRoomState.room.code}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => void handleCopy('code')}
                  >
                    {copied === 'code' ? <Check size={15} /> : <Copy size={15} />}
                    {copied === 'code' ? 'Copied!' : 'Copy Code'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void handleCopy('link')}
                  >
                    {copied === 'link' ? <Check size={15} /> : <Link2 size={15} />}
                    {copied === 'link' ? 'Link Copied!' : 'Copy Invite Link'}
                  </button>
                </div>
              </div>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#573b26' }}>
                Share the invite link with up to {MAX_PLAYERS - 1} friends — guests can join without signing up!
              </div>
            </div>

            {/* Players in Waiting Lobby */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 8,
              }}
            >
              <span className="lobby-label" style={{ marginBottom: 0 }}>
                Players in Room ({activeRoomState.players.length} / {MAX_PLAYERS})
              </span>
              {activeSession.isHost && activeRoomState.players.length < MAX_PLAYERS && (
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => void handleAddBot()}
                  style={{ padding: '5px 10px', fontSize: '0.82rem' }}
                >
                  <Plus size={15} /> Add AI Bot
                </button>
              )}
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 7,
                maxHeight: 220,
                overflowY: 'auto',
                marginBottom: 14,
              }}
            >
              {activeRoomState.players.map((p) => (
                <div key={p.id} className="player-row">
                  <div
                    className="player-avatar"
                    style={{ background: p.color, color: '#fff' }}
                  >
                    {p.avatar}
                  </div>
                  <div className="player-info">
                    <div className="player-name-line">
                      <span>{p.display_name}</span>
                      {p.is_host && <span className="badge badge-bot">Host</span>}
                      {p.id === activeSession.playerId && (
                        <span className="badge" style={{ background: '#dcfce7', color: '#14532d' }}>
                          You
                        </span>
                      )}
                      {p.is_bot && (
                        <span className="badge badge-bot">
                          <Bot size={10} /> Bot
                        </span>
                      )}
                      {!p.is_bot && !p.user_id && (
                        <span className="badge" style={{ background: '#fef3c7', color: '#78350f' }}>
                          Guest
                        </span>
                      )}
                    </div>
                  </div>
                  {activeSession.isHost && !p.is_host && (
                    <button
                      type="button"
                      className="btn"
                      disabled={busy}
                      onClick={() => void handleRemovePlayer(p.id)}
                      style={{ padding: '5px 8px' }}
                      title="Remove from room"
                    >
                      <Trash2 size={14} color="#b91c1c" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {error && (
              <div
                style={{
                  padding: '8px 12px',
                  borderRadius: 10,
                  background: '#fee2e2',
                  border: '2px solid #dc2626',
                  color: '#7f1d1d',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  marginBottom: 12,
                }}
              >
                {error}
              </div>
            )}

            <div style={{ display: 'flex', gap: 10 }}>
              {activeSession.isHost ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy || activeRoomState.players.length < 2}
                  onClick={() => void handleStartRoom()}
                  style={{ flex: 1, padding: '12px', fontSize: '1.05rem' }}
                >
                  <Play size={18} />
                  {activeRoomState.players.length < 2
                    ? 'Need at least 2 players'
                    : `Start Game (${activeRoomState.players.length} Players)`}
                </button>
              ) : (
                <div
                  style={{
                    flex: 1,
                    padding: '12px',
                    borderRadius: 12,
                    background: '#fef9c3',
                    border: '2px solid #d97706',
                    textAlign: 'center',
                    fontWeight: 800,
                    fontSize: '0.92rem',
                  }}
                >
                  Waiting for host to start the game...
                </div>
              )}
              <button
                type="button"
                className="btn btn-danger"
                onClick={onLeaveRoom}
              >
                {activeSession.isHost ? 'End Room' : 'Leave'}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="segment-row" style={{ marginBottom: 14 }}>
              <button
                type="button"
                className={`btn segment-btn ${tab === 'create' ? 'btn-primary' : ''}`}
                onClick={() => {
                  setTab('create');
                  setError(null);
                }}
              >
                Create Room
              </button>
              <button
                type="button"
                className={`btn segment-btn ${tab === 'join' ? 'btn-primary' : ''}`}
                onClick={() => {
                  setTab('join');
                  setError(null);
                }}
              >
                Join Room
              </button>
            </div>

            {tab === 'create' ? (
              !isSignedIn ? (
                <div
                  style={{
                    padding: 18,
                    borderRadius: 16,
                    background: '#fef9c3',
                    border: '2px dashed #b45309',
                    textAlign: 'center',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 10,
                  }}
                >
                  <div style={{ fontWeight: 800, fontSize: '1rem' }}>
                    Sign in to create a room
                  </div>
                  <div style={{ fontSize: '0.86rem', color: '#573b26', fontWeight: 700 }}>
                    Only signed-in players can host rooms. Invited friends can join as guests without an account!
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      onClose();
                      onRequireSignIn();
                    }}
                  >
                    <LogIn size={16} /> Sign In to Host
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div>
                    <span className="lobby-label">Board Artwork</span>
                    <div className="segment-row">
                      {(Object.keys(BOARD_ART_OPTIONS) as BoardArtStyle[]).map((key) => (
                        <button
                          key={key}
                          type="button"
                          className={`btn segment-btn ${boardArt === key ? 'btn-primary' : ''}`}
                          onClick={() => setBoardArt(key)}
                        >
                          {BOARD_ART_OPTIONS[key].label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="lobby-label">Your Token Color</span>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: 6 }}>
                      {COLOR_CHOICES.map((swatch) => {
                        const active = selectedColor.color === swatch.color;
                        return (
                          <button
                            key={swatch.color}
                            type="button"
                            onClick={() => setSelectedColor(swatch)}
                            title={swatch.name}
                            style={{
                              width: '100%',
                              aspectRatio: '1',
                              borderRadius: '50%',
                              background: swatch.color,
                              border: active ? '3px solid #231810' : '2px solid rgba(0,0,0,0.2)',
                              boxShadow: active ? '0 0 0 2px #facc15' : 'none',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              padding: 0,
                            }}
                          >
                            {active && <Check size={14} color="#fff" strokeWidth={3} />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <span className="lobby-label">Rules</span>
                    <label className="toggle-row">
                      <strong>Roll a 6 to Start</strong>
                      <input
                        type="checkbox"
                        checked={requireSixToStart}
                        onChange={(e) => setRequireSixToStart(e.target.checked)}
                      />
                    </label>
                    <label className="toggle-row">
                      <strong>Exact Roll to Enter Fortress (33)</strong>
                      <input
                        type="checkbox"
                        checked={exactRollToWin}
                        onChange={(e) => setExactRollToWin(e.target.checked)}
                      />
                    </label>
                  </div>

                  {error && (
                    <div style={{ color: '#b91c1c', fontWeight: 700, fontSize: '0.86rem' }}>
                      {error}
                    </div>
                  )}

                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() => void handleCreate()}
                    style={{ width: '100%', padding: '12px', fontSize: '1.05rem' }}
                  >
                    <Users size={18} />
                    {busy ? 'Creating Room...' : 'Create Room & Get Invite Link'}
                  </button>
                </div>
              )
            ) : (
              <form
                onSubmit={(e) => void handleJoin(e)}
                style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <div>
                  <span className="lobby-label">Room Code</span>
                  <input
                    type="text"
                    className="text-input"
                    placeholder="e.g. YALE7K"
                    maxLength={8}
                    value={roomCodeInput}
                    onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                    style={{ width: '100%', textTransform: 'uppercase', letterSpacing: '0.1em' }}
                    required
                  />
                  {previewRoom && (
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#15803d', marginTop: 4 }}>
                      Room found! {previewRoom.players.length}/{MAX_PLAYERS} players waiting.
                    </div>
                  )}
                </div>

                <div>
                  <span className="lobby-label">
                    Your Name {isSignedIn ? '(Signed In)' : '(Joining as Guest)'}
                  </span>
                  <input
                    type="text"
                    className="text-input"
                    placeholder="Enter your nickname"
                    maxLength={20}
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    style={{ width: '100%' }}
                    required
                  />
                </div>

                <div>
                  <span className="lobby-label">Pick Your Unique Color</span>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: 6 }}>
                    {COLOR_CHOICES.map((swatch) => {
                      const isTaken = takenColorsInPreview.has(swatch.color);
                      const active = selectedColor.color === swatch.color;
                      return (
                        <button
                          key={swatch.color}
                          type="button"
                          disabled={isTaken}
                          onClick={() => setSelectedColor(swatch)}
                          title={isTaken ? `${swatch.name} (already taken)` : swatch.name}
                          style={{
                            width: '100%',
                            aspectRatio: '1',
                            borderRadius: '50%',
                            background: swatch.color,
                            opacity: isTaken ? 0.25 : 1,
                            border: active ? '3px solid #231810' : '2px solid rgba(0,0,0,0.2)',
                            boxShadow: active ? '0 0 0 2px #facc15' : 'none',
                            cursor: isTaken ? 'not-allowed' : 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: 0,
                          }}
                        >
                          {active && !isTaken && <Check size={14} color="#fff" strokeWidth={3} />}
                          {isTaken && <Lock size={11} color="#fff" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="lobby-label">Pick Your Avatar</span>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: 5 }}>
                    {AVATAR_CHOICES.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => setSelectedAvatar(emoji)}
                        style={{
                          height: 34,
                          fontSize: '1.1rem',
                          borderRadius: 8,
                          border:
                            selectedAvatar === emoji
                              ? '2.5px solid #16a34a'
                              : '1.5px solid #e5d5bc',
                          background: selectedAvatar === emoji ? '#dcfce7' : '#fff8eb',
                          cursor: 'pointer',
                          padding: 0,
                        }}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>

                {error && (
                  <div style={{ color: '#b91c1c', fontWeight: 700, fontSize: '0.86rem' }}>
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busy}
                  style={{ width: '100%', padding: '12px', fontSize: '1.05rem' }}
                >
                  <User size={18} />
                  {busy ? 'Joining Room...' : 'Join Room'}
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
