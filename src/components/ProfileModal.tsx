import { useEffect, useState } from 'react';
import { Bot, Check, Loader2, LogOut, Pencil, User, X } from 'lucide-react';
import { AVATAR_CHOICES } from '../game/boardData';
import {
  fetchMyProfile,
  syncUserProfile,
  type MatchRecord,
  type UserProfile,
} from '../lib/api';

const ACHIEVEMENT_DEFS: {
  id: string;
  icon: string;
  label: string;
  hint: string;
}[] = [
  { id: 'first_win', icon: '🏆', label: 'First Victory', hint: 'Win your first match' },
  { id: 'speedrunner', icon: '⚡', label: 'Speedrunner', hint: 'Win in 10 or fewer rolls' },
  { id: 'shortcut_master', icon: '🌉', label: 'Shortcut Master', hint: 'Take 5+ total shortcuts' },
  { id: 'survivor', icon: '🐊', label: 'Trap Survivor', hint: 'Survive 5+ traps/hazards' },
  { id: 'bot_slayer', icon: '🤖', label: 'Bot Slayer', hint: 'Beat AI Bots 3+ times' },
  { id: 'high_scorer', icon: '💎', label: 'High Roller', hint: 'Score 150+ in one match' },
  { id: 'veteran', icon: '🎓', label: 'YALE Veteran', hint: 'Play 5+ total games' },
];

interface ProfileModalProps {
  userName: string;
  userEmail?: string | null;
  isSigningOut?: boolean;
  onAvatarChange: (avatar: string) => void;
  onNameChange: (name: string) => void;
  onClose: () => void;
  onSignOut: () => void;
}

export function ProfileModal({
  userName,
  userEmail,
  isSigningOut = false,
  onAvatarChange,
  onNameChange,
  onClose,
  onSignOut,
}: ProfileModalProps) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(userName);
  const [savingName, setSavingName] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchMyProfile()
      .then((res) => {
        if (!active) return;
        setProfile(res.profile);
        if (res.profile?.display_name) {
          setNameDraft(res.profile.display_name);
        }
        setMatches(res.matches);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Could not load profile');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const currentAvatar = profile?.avatar || '🏍️';

  const handleSaveName = async () => {
    const cleaned = nameDraft.trim().slice(0, 24);
    if (!cleaned) return;
    setError(null);
    setSavingName(true);
    try {
      const updated = await syncUserProfile({
        displayName: cleaned,
        email: profile?.email || userEmail || undefined,
        avatar: currentAvatar,
        forceUpdateName: true,
      });
      if (!updated) {
        setError('Could not save your display name. Please try again.');
        return;
      }
      setProfile(updated);
      onNameChange(updated.display_name || cleaned);
      setEditingName(false);
    } catch {
      setError('Could not save your display name. Please try again.');
    } finally {
      setSavingName(false);
    }
  };

  const handleSelectAvatar = async (emoji: string) => {
    setSavingAvatar(true);
    onAvatarChange(emoji);
    setProfile((prev) => (prev ? { ...prev, avatar: emoji } : prev));
    try {
      const updated = await syncUserProfile({
        displayName: profile?.display_name || userName,
        email: profile?.email || userEmail || undefined,
        avatar: emoji,
      });
      if (updated) setProfile(updated);
    } finally {
      setSavingAvatar(false);
      setShowPicker(false);
    }
  };

  const winRate =
    profile && profile.total_games > 0
      ? Math.round((profile.total_wins / profile.total_games) * 100)
      : 0;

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

        {/* Profile Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            marginBottom: 14,
            paddingRight: 46,
          }}
        >
          <button
            type="button"
            className="player-avatar"
            onClick={() => setShowPicker((v) => !v)}
            title="Click to change avatar"
            style={{
              width: 58,
              height: 58,
              fontSize: '1.85rem',
              background: '#facc15',
              cursor: 'pointer',
              boxShadow: '0 3px 0 #231810',
            }}
          >
            {currentAvatar}
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            {editingName ? (
              <div
                style={{
                  display: 'flex',
                  gap: 6,
                  alignItems: 'center',
                  marginBottom: 4,
                  flexWrap: 'wrap',
                }}
              >
                <input
                  type="text"
                  className="text-input"
                  value={nameDraft}
                  maxLength={24}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleSaveName();
                  }}
                  style={{
                    padding: '5px 9px',
                    fontSize: '0.92rem',
                    minWidth: 0,
                    flex: '1 1 120px',
                  }}
                  autoFocus
                />
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={savingName}
                  onClick={() => void handleSaveName()}
                  style={{ padding: '5px 10px', fontSize: '0.8rem', flexShrink: 0 }}
                >
                  {savingName ? '...' : 'Save'}
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h2 className="font-display" style={{ margin: 0, fontSize: '1.38rem' }}>
                  {profile?.display_name || userName}
                </h2>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setNameDraft(profile?.display_name || userName);
                    setEditingName(true);
                  }}
                  title="Edit Display Name"
                  style={{ padding: '3px 7px', fontSize: '0.74rem' }}
                >
                  <Pencil size={12} />
                </button>
              </div>
            )}
            {(profile?.email || userEmail) && (
              <div style={{ fontSize: '0.84rem', color: '#6b5344', fontWeight: 700 }}>
                {profile?.email || userEmail}
              </div>
            )}
            <button
              type="button"
              className="btn"
              onClick={() => setShowPicker((v) => !v)}
              style={{ marginTop: 6, padding: '4px 10px', fontSize: '0.78rem' }}
            >
              {savingAvatar
                ? 'Saving...'
                : showPicker
                  ? 'Hide Avatars'
                  : 'Change Avatar'}
            </button>
          </div>
        </div>

        {/* 20-Emoji Avatar Grid (5 x 4) */}
        {showPicker && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(5, 1fr)',
              gap: 8,
              padding: 12,
              borderRadius: 16,
              background: '#ffffff',
              border: '2.5px solid #231810',
              marginBottom: 14,
            }}
          >
            {AVATAR_CHOICES.map((emoji) => {
              const selected = emoji === currentAvatar;
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => void handleSelectAvatar(emoji)}
                  disabled={savingAvatar}
                  style={{
                    position: 'relative',
                    height: 44,
                    fontSize: '1.45rem',
                    borderRadius: 12,
                    border: selected ? '3px solid #16a34a' : '2px solid #e5d5bc',
                    background: selected ? '#dcfce7' : '#fff8eb',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {emoji}
                  {selected && (
                    <Check
                      size={12}
                      color="#15803d"
                      style={{ position: 'absolute', top: 3, right: 3 }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {loading && (
          <div aria-label="Loading profile">
            <div className="stats-grid" style={{ margin: '0 0 10px' }}>
              {[0, 1, 2].map((i) => (
                <div key={i} className="stat-box" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                  <div className="skeleton" style={{ width: 52, height: 24 }} />
                  <div className="skeleton" style={{ width: 68, height: 10 }} />
                </div>
              ))}
            </div>
            <div className="stats-grid" style={{ margin: '0 0 16px' }}>
              {[0, 1, 2].map((i) => (
                <div key={i} className="stat-box" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                  <div className="skeleton" style={{ width: 44, height: 18 }} />
                  <div className="skeleton" style={{ width: 72, height: 10 }} />
                </div>
              ))}
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: 7,
                marginBottom: 14,
              }}
            >
              {[0, 1, 2].map((i) => (
                <div key={i} className="skeleton" style={{ height: 42 }} />
              ))}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[0, 1, 2].map((i) => (
                <div key={i} className="player-row">
                  <div className="skeleton skeleton-circle" style={{ width: 38, height: 38, flexShrink: 0 }} />
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div className="skeleton" style={{ width: '50%', height: 13 }} />
                    <div className="skeleton" style={{ width: '72%', height: 10 }} />
                  </div>
                  <div className="skeleton" style={{ width: 42, height: 18 }} />
                </div>
              ))}
            </div>
          </div>
        )}
        {error && <p style={{ fontWeight: 700, color: '#b91c1c' }}>{error}</p>}

        {!loading && !error && (
          <>
            {/* Primary Stats */}
            <div className="stats-grid" style={{ margin: '0 0 10px' }}>
              <div className="stat-box">
                <div className="stat-value">{profile?.total_score ?? 0}</div>
                <div className="stat-label">Total Score</div>
              </div>
              <div className="stat-box">
                <div className="stat-value" style={{ color: '#16a34a' }}>
                  {profile?.total_wins ?? 0}/{profile?.total_games ?? 0}
                </div>
                <div className="stat-label">Wins ({winRate}%)</div>
              </div>
              <div className="stat-box">
                <div className="stat-value" style={{ color: '#d97706' }}>
                  {profile?.best_score ?? 0}
                </div>
                <div className="stat-label">Best Score</div>
              </div>
            </div>

            {/* Secondary Breakdown */}
            <div className="stats-grid" style={{ margin: '0 0 16px' }}>
              <div className="stat-box">
                <div className="stat-value" style={{ fontSize: '1.15rem', color: '#0284c7' }}>
                  {profile?.bot_wins ?? 0}/{profile?.bot_games ?? 0}
                </div>
                <div className="stat-label">vs Bot Wins</div>
              </div>
              <div className="stat-box">
                <div className="stat-value" style={{ fontSize: '1.15rem', color: '#7c3aed' }}>
                  {profile?.human_wins ?? 0}/{profile?.human_games ?? 0}
                </div>
                <div className="stat-label">Pass &amp; Play Wins</div>
              </div>
              <div className="stat-box">
                <div className="stat-value" style={{ fontSize: '1.15rem', color: '#3a2618' }}>
                  {profile?.total_shortcuts ?? 0} / {profile?.total_hazards ?? 0}
                </div>
                <div className="stat-label">Shortcuts / Traps</div>
              </div>
            </div>

            {/* Achievements & Badges */}
            <h3 className="panel-title" style={{ marginBottom: 8 }}>
              <span>Achievements &amp; Badges</span>
              <span style={{ fontSize: '0.78rem', color: '#6b5344' }}>
                {(profile?.achievements ?? []).length} / {ACHIEVEMENT_DEFS.length}
              </span>
            </h3>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(135px, 1fr))',
                gap: 7,
                marginBottom: 14,
              }}
            >
              {ACHIEVEMENT_DEFS.map((ach) => {
                const unlocked = (profile?.achievements ?? []).includes(ach.id);
                return (
                  <div
                    key={ach.id}
                    title={ach.hint}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 7,
                      padding: '7px 9px',
                      borderRadius: 12,
                      border: unlocked ? '2px solid #d97706' : '1.5px dashed #d6c4a4',
                      background: unlocked ? '#fef9c3' : '#faf5eb',
                      opacity: unlocked ? 1 : 0.55,
                    }}
                  >
                    <span style={{ fontSize: '1.25rem' }}>{ach.icon}</span>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: '0.76rem',
                          fontWeight: 800,
                          color: unlocked ? '#231810' : '#6b5344',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {ach.label}
                      </div>
                      <div style={{ fontSize: '0.67rem', color: '#6b5344', fontWeight: 700 }}>
                        {unlocked ? 'Unlocked!' : ach.hint}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Recent Matches */}
            <h3 className="panel-title" style={{ marginBottom: 8 }}>
              Recent Matches
            </h3>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                maxHeight: 200,
                overflowY: 'auto',
              }}
            >
              {matches.length === 0 ? (
                <p style={{ margin: 0, fontWeight: 700, color: '#6b5344', fontSize: '0.88rem' }}>
                  No games recorded yet. Finish a match to start building your record!
                </p>
              ) : (
                matches.map((m) => (
                  <div key={m.id} className="player-row">
                    <div
                      className="player-avatar"
                      style={{ background: m.did_win ? '#dcfce7' : '#fee2e2' }}
                    >
                      {m.did_win ? '🏆' : '🎲'}
                    </div>
                    <div className="player-info">
                      <div className="player-name-line">
                        <span>{m.did_win ? 'Victory!' : `Winner: ${m.winner_name}`}</span>
                        <span
                          className="badge badge-bot"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
                        >
                          {m.vs_bot ? <Bot size={11} /> : <User size={11} />}
                          {m.vs_bot ? 'vs Bot' : 'Pass & Play'}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#6b5344', fontWeight: 700 }}>
                        {m.rolls} rolls • {m.shortcuts_taken} shortcuts • {m.hazards_hit} traps
                      </div>
                    </div>
                    <div className="font-display" style={{ fontWeight: 700, color: '#15803d' }}>
                      +{m.score}
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
          <button
            type="button"
            className="btn btn-danger"
            disabled={isSigningOut}
            onClick={() => {
              onSignOut();
            }}
          >
            {isSigningOut ? (
              <Loader2 size={15} className="spin" />
            ) : (
              <LogOut size={15} />
            )}
            {isSigningOut ? 'Signing out...' : 'Sign Out'}
          </button>
        </div>
      </div>
    </div>
  );
}
