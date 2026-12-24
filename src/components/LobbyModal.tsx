import { useState } from 'react';
import { Bot, Check, Lock, Play, Plus, Trash2, User, X } from 'lucide-react';
import {
  AVATAR_CHOICES,
  BOARD_ART_OPTIONS,
  COLOR_CHOICES,
  DEFAULT_PLAYERS,
  MAX_PLAYERS,
} from '../game/boardData';
import type { BoardArtStyle, GameRules, PlayerConfig } from '../game/types';

interface LobbyModalProps {
  initialPlayers: PlayerConfig[];
  initialRules: GameRules;
  isSignedIn?: boolean;
  onStart: (players: PlayerConfig[], rules: GameRules) => void;
  onClose?: () => void;
}

export function LobbyModal({
  initialPlayers,
  initialRules,
  isSignedIn = false,
  onStart,
  onClose,
}: LobbyModalProps) {
  const [activeConfigs, setActiveConfigs] = useState<PlayerConfig[]>(() =>
    initialPlayers.length >= 2
      ? initialPlayers.slice(0, MAX_PLAYERS)
      : DEFAULT_PLAYERS.slice(0, 2)
  );
  const [requireSixToStart, setRequireSixToStart] = useState(
    initialRules.requireSixToStart
  );
  const [exactRollToWin, setExactRollToWin] = useState(
    initialRules.exactRollToWin
  );
  const [boardArt, setBoardArt] = useState<BoardArtStyle>(
    initialRules.boardArt
  );
  const [editingAvatarIdx, setEditingAvatarIdx] = useState<number | null>(null);

  const updatePlayer = (index: number, patch: Partial<PlayerConfig>) => {
    setActiveConfigs((prev) =>
      prev.map((p, idx) => (idx === index ? { ...p, ...patch } : p))
    );
  };

  const handleAddPlayer = () => {
    if (activeConfigs.length >= MAX_PLAYERS) return;
    const usedColors = new Set(activeConfigs.map((p) => p.color));
    const usedAvatars = new Set(activeConfigs.map((p) => p.avatar));
    const freeColor =
      COLOR_CHOICES.find((c) => !usedColors.has(c.color)) ?? COLOR_CHOICES[0];
    const freeAvatar =
      AVATAR_CHOICES.find((a) => !usedAvatars.has(a)) ?? AVATAR_CHOICES[0];
    const nextIdx = activeConfigs.length;
    const preset = DEFAULT_PLAYERS[nextIdx];
    setActiveConfigs((prev) => [
      ...prev,
      {
        id: `p${Date.now()}-${nextIdx + 1}`,
        name: preset?.name ?? `Player ${nextIdx + 1}`,
        color: freeColor.color,
        accent: freeColor.accent,
        avatar: freeAvatar,
        isBot: false,
      },
    ]);
  };

  const handleRemovePlayer = (index: number) => {
    if (activeConfigs.length <= 2) return;
    if (isSignedIn && index === 0) return;
    setEditingAvatarIdx(null);
    setActiveConfigs((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleStart = () => {
    const cleaned = activeConfigs.map((p, idx) => ({
      ...p,
      name: p.name.trim() || `Player ${idx + 1}`,
    }));
    onStart(cleaned, {
      requireSixToStart,
      exactRollToWin,
      theme: 'classic',
      boardArt,
    });
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="modal-card" style={{ position: 'relative' }}>
        {onClose && (
          <button
            type="button"
            className="btn"
            onClick={onClose}
            aria-label="Close"
            style={{ position: 'absolute', top: 14, right: 14, padding: '6px 8px', zIndex: 10 }}
          >
            <X size={16} />
          </button>
        )}
        <div className="lobby-header">
          <div className="lobby-logo">🎓 YALE</div>
          <p
            style={{
              margin: '10px 0 0 0',
              fontWeight: 700,
              color: '#573b26',
              fontSize: '0.96rem',
            }}
          >
            Race past Viki&apos;s traps, ride the milk wave &amp; reach the Fortress (Tile 33)!
          </p>
        </div>

        {/* Player Count Header + Add Player */}
        <div className="lobby-section">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 8,
            }}
          >
            <span className="lobby-label" style={{ marginBottom: 0 }}>
              Players ({activeConfigs.length} / {MAX_PLAYERS}) — tap badge for color &amp; avatar
            </span>
            <button
              type="button"
              className="btn btn-primary"
              disabled={activeConfigs.length >= MAX_PLAYERS}
              onClick={handleAddPlayer}
              style={{ padding: '5px 10px', fontSize: '0.82rem' }}
            >
              <Plus size={15} />
              Add Player
            </button>
          </div>
          {activeConfigs.map((player, idx) => {
            const takenBy = new Map<string, string>();
            activeConfigs.forEach((other, otherIdx) => {
              if (otherIdx !== idx) {
                takenBy.set(other.color, other.name || `Player ${otherIdx + 1}`);
              }
            });

            return (
              <div key={player.id} style={{ marginBottom: 8 }}>
                <div className="player-config-row" style={{ marginBottom: 0 }}>
                  <button
                    type="button"
                    className="player-avatar"
                    onClick={() =>
                      setEditingAvatarIdx((prev) => (prev === idx ? null : idx))
                    }
                    title="Pick color and avatar"
                    style={{
                      background: player.color,
                      color: '#fff',
                      cursor: 'pointer',
                    }}
                  >
                    {player.avatar}
                  </button>
                  <input
                    type="text"
                    className="text-input"
                    maxLength={16}
                    value={player.name}
                    onChange={(e) => updatePlayer(idx, { name: e.target.value })}
                    aria-label={`Player ${idx + 1} name`}
                  />
                  <button
                    type="button"
                    className={`btn ${player.isBot ? 'btn-active' : ''}`}
                    disabled={isSignedIn && idx === 0}
                    onClick={() => updatePlayer(idx, { isBot: !player.isBot })}
                    title={
                      isSignedIn && idx === 0
                        ? 'Signed-in player (always Human)'
                        : 'Toggle Human or AI Bot'
                    }
                  >
                    {player.isBot ? <Bot size={16} /> : <User size={16} />}
                    {isSignedIn && idx === 0
                      ? 'You'
                      : player.isBot
                        ? 'Bot'
                        : 'Human'}
                  </button>
                  {activeConfigs.length > 2 && !(isSignedIn && idx === 0) && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => handleRemovePlayer(idx)}
                      title="Remove player"
                      aria-label={`Remove ${player.name}`}
                      style={{ padding: '6px 8px' }}
                    >
                      <Trash2 size={15} color="#b91c1c" />
                    </button>
                  )}
                </div>
                {editingAvatarIdx === idx && (
                  <div
                    style={{
                      padding: 10,
                      marginTop: 6,
                      borderRadius: 14,
                      background: '#ffffff',
                      border: '2px solid #231810',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    {/* Unique Token Color Picker */}
                    <div>
                      <div
                        style={{
                          fontSize: '0.76rem',
                          fontWeight: 800,
                          color: '#573b26',
                          marginBottom: 6,
                        }}
                      >
                        Token Color (unique per player)
                      </div>
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(10, 1fr)',
                          gap: 6,
                        }}
                      >
                        {COLOR_CHOICES.map((swatch) => {
                          const isCurrent = player.color === swatch.color;
                          const usedByName = takenBy.get(swatch.color);
                          const isTaken = Boolean(usedByName);
                          return (
                            <button
                              key={swatch.color}
                              type="button"
                              disabled={isTaken}
                              title={
                                isTaken
                                  ? `${swatch.name} (used by ${usedByName})`
                                  : swatch.name
                              }
                              onClick={() =>
                                updatePlayer(idx, {
                                  color: swatch.color,
                                  accent: swatch.accent,
                                })
                              }
                              style={{
                                width: '100%',
                                aspectRatio: '1',
                                borderRadius: '50%',
                                background: swatch.color,
                                border: isCurrent
                                  ? '3px solid #231810'
                                  : '2px solid rgba(35, 24, 16, 0.25)',
                                opacity: isTaken ? 0.28 : 1,
                                cursor: isTaken ? 'not-allowed' : 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                padding: 0,
                                boxShadow: isCurrent
                                  ? '0 0 0 2px #facc15'
                                  : 'none',
                              }}
                            >
                              {isCurrent && <Check size={14} color="#ffffff" strokeWidth={3} />}
                              {isTaken && <Lock size={11} color="#ffffff" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 20-Emoji Avatar Picker */}
                    <div>
                      <div
                        style={{
                          fontSize: '0.76rem',
                          fontWeight: 800,
                          color: '#573b26',
                          marginBottom: 6,
                        }}
                      >
                        Avatar Emoji
                      </div>
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(5, 1fr)',
                          gap: 6,
                        }}
                      >
                        {AVATAR_CHOICES.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => {
                              updatePlayer(idx, { avatar: emoji });
                              setEditingAvatarIdx(null);
                            }}
                            style={{
                              height: 36,
                              fontSize: '1.25rem',
                              borderRadius: 10,
                              border:
                                player.avatar === emoji
                                  ? '2.5px solid #16a34a'
                                  : '1.5px solid #e5d5bc',
                              background:
                                player.avatar === emoji ? '#dcfce7' : '#fff8eb',
                              cursor: 'pointer',
                            }}
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Board Background Artwork */}
        <div className="lobby-section">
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

        {/* Classic Rule Toggles */}
        <div className="lobby-section">
          <span className="lobby-label">Classic Rules</span>
          <label className="toggle-row">
            <div>
              <strong>Roll a 6 to Start</strong>
              <div style={{ fontSize: '0.8rem', color: '#6b5344' }}>
                Players wait at START until they roll a 6 to enter Tile 1.
              </div>
            </div>
            <input
              type="checkbox"
              checked={requireSixToStart}
              onChange={(e) => setRequireSixToStart(e.target.checked)}
            />
          </label>
          <label className="toggle-row">
            <div>
              <strong>Exact Roll to Enter Fortress (33)</strong>
              <div style={{ fontSize: '0.8rem', color: '#6b5344' }}>
                Overshooting Tile 33 bounces your token back.
              </div>
            </div>
            <input
              type="checkbox"
              checked={exactRollToWin}
              onChange={(e) => setExactRollToWin(e.target.checked)}
            />
          </label>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          style={{ width: '100%', marginTop: 16, padding: '14px', fontSize: '1.15rem' }}
          onClick={handleStart}
        >
          <Play size={20} />
          Start Adventure!
        </button>
      </div>
    </div>
  );
}
