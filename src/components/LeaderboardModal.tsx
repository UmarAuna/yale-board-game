import { useEffect, useState } from 'react';
import { Bot, Trophy, User, X } from 'lucide-react';
import {
  fetchLeaderboard,
  fetchMyProfile,
  type LeaderboardEntry,
  type MatchRecord,
  type UserProfile,
} from '../lib/api';

interface LeaderboardModalProps {
  isSignedIn: boolean;
  onClose: () => void;
}

export function LeaderboardModal({ isSignedIn, onClose }: LeaderboardModalProps) {
  const [tab, setTab] = useState<'global' | 'mine'>('global');
  const [leaders, setLeaders] = useState<LeaderboardEntry[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [myMatches, setMyMatches] = useState<MatchRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([
      fetchLeaderboard(),
      isSignedIn
        ? fetchMyProfile()
        : Promise.resolve({ profile: null, matches: [] }),
    ])
      .then(([lb, me]) => {
        if (!active) return;
        setLeaders(lb.leaders);
        setProfile(me.profile);
        setMyMatches(me.matches);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load stats');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isSignedIn]);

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
          <Trophy size={22} color="#d97706" /> Leaderboard
        </h2>

        <div className="segment-row" style={{ marginBottom: 14 }}>
          <button
            type="button"
            className={`btn segment-btn ${tab === 'global' ? 'btn-primary' : ''}`}
            onClick={() => setTab('global')}
          >
            Top Players
          </button>
          <button
            type="button"
            className={`btn segment-btn ${tab === 'mine' ? 'btn-primary' : ''}`}
            onClick={() => setTab('mine')}
          >
            My Profile &amp; History
          </button>
        </div>

        {loading && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }} aria-label="Loading leaderboard">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="player-row">
                <div className="skeleton skeleton-circle" style={{ width: 38, height: 38, flexShrink: 0 }} />
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div className="skeleton" style={{ width: '48%', height: 14 }} />
                  <div className="skeleton" style={{ width: '70%', height: 10 }} />
                </div>
                <div className="skeleton" style={{ width: 58, height: 22 }} />
              </div>
            ))}
          </div>
        )}
        {error && <p style={{ fontWeight: 700, color: '#b91c1c' }}>{error}</p>}

        {!loading && !error && tab === 'global' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {leaders.length === 0 ? (
              <p style={{ fontWeight: 700, color: '#6b5344' }}>
                {isSignedIn
                  ? 'No scores recorded yet. Finish a game to claim #1!'
                  : 'No scores recorded yet. Sign in and finish a game to claim #1!'}
              </p>
            ) : (
              leaders.map((row, idx) => (
                <div key={row.user_id} className="player-row">
                  <div
                    className="player-avatar"
                    style={{
                      background: idx === 0 ? '#facc15' : '#fde68a',
                      fontSize: '0.92rem',
                      fontWeight: 800,
                    }}
                  >
                    #{idx + 1}
                  </div>
                  <div className="player-info">
                    <div className="player-name-line">
                      <span>{row.avatar}</span>
                      <span>{row.display_name}</span>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#6b5344', fontWeight: 700 }}>
                      {row.wins}W / {row.games_played}G ({row.win_rate}%) • {row.bot_wins} Bot Wins
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="font-display" style={{ fontWeight: 700, color: '#b91c1c', fontSize: '1.05rem' }}>
                      {row.total_score} pts
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#6b5344', fontWeight: 700 }}>
                      Best: {row.best_score}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {!loading && !error && tab === 'mine' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {!isSignedIn ? (
              <p style={{ fontWeight: 700, color: '#6b5344' }}>
                Sign in with Google or Email to track your profile, scores, and bot matches.
              </p>
            ) : (
              <>
                {profile && (
                  <div className="stats-grid" style={{ margin: '0 0 6px' }}>
                    <div className="stat-box">
                      <div className="stat-value">{profile.total_score}</div>
                      <div className="stat-label">Total Score</div>
                    </div>
                    <div className="stat-box">
                      <div className="stat-value" style={{ color: '#16a34a' }}>
                        {profile.total_wins}/{profile.total_games}
                      </div>
                      <div className="stat-label">Wins / Games</div>
                    </div>
                    <div className="stat-box">
                      <div className="stat-value" style={{ color: '#0284c7' }}>
                        {profile.bot_wins}/{profile.bot_games}
                      </div>
                      <div className="stat-label">vs Bot Wins</div>
                    </div>
                  </div>
                )}

                {myMatches.length === 0 ? (
                  <p style={{ fontWeight: 700, color: '#6b5344' }}>
                    Finish a game while signed in to record your first match!
                  </p>
                ) : (
                  myMatches.map((m) => (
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
                          <span className="badge badge-bot" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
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
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
