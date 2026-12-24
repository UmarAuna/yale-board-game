import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  CloudOff,
  LogIn,
  LogOut,
  RotateCcw,
  Settings,
  Share2,
  Trophy,
  X,
} from 'lucide-react';
import type { PlayerState } from '../game/types';
import { ConfettiCanvas } from './ConfettiCanvas';

interface VictoryModalProps {
  winner: PlayerState;
  isSignedIn: boolean;
  isOnlineRoom?: boolean;
  isRoomHost?: boolean;
  scoreSyncStatus: 'idle' | 'saving' | 'saved' | 'error';
  onSignIn: () => void;
  onPlayAgain: () => void;
  onBackToLobby: () => void;
  onLeaveRoom?: () => void;
  onClose: () => void;
}

export function VictoryModal({
  winner,
  isSignedIn,
  isOnlineRoom = false,
  isRoomHost = false,
  scoreSyncStatus,
  onSignIn,
  onPlayAgain,
  onBackToLobby,
  onLeaveRoom,
  onClose,
}: VictoryModalProps) {
  const [shared, setShared] = useState(false);

  const handleShareResult = async () => {
    const shareText = `🏆 ${winner.name} conquered the YALE trail & reached Sweetland Fortress in ${winner.stats.rolls} rolls (${winner.stats.shortcutsTaken} shortcut${winner.stats.shortcutsTaken === 1 ? '' : 's'}, ${winner.stats.hazardsHit} trap${winner.stats.hazardsHit === 1 ? '' : 's'} survived)! Play YALE: ${window.location.origin}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'YALE Board Game Victory!',
          text: shareText,
        });
      } else {
        await navigator.clipboard.writeText(shareText);
      }
      setShared(true);
      window.setTimeout(() => setShared(false), 2400);
    } catch {
      // user cancelled native share sheet or clipboard denied
    }
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <ConfettiCanvas />
      <div className="modal-card" style={{ textAlign: 'center', position: 'relative' }}>
        <button
          type="button"
          className="btn"
          onClick={onClose}
          aria-label="Close"
          style={{ position: 'absolute', top: 14, right: 14, padding: '6px 8px', zIndex: 10 }}
        >
          <X size={16} />
        </button>
        <div className="confetti-row">🎉 🏆 🎊</div>
        <h2
          className="font-comic"
          style={{
            fontSize: '2.5rem',
            margin: '6px 0',
            color: '#b91c1c',
            textShadow: '2px 2px 0 #fde047',
          }}
        >
          {winner.name} Wins!
        </h2>
        <p style={{ margin: '0 0 14px 0', fontWeight: 700, color: '#573b26' }}>
          {winner.avatar} Conquered the YALE trail and entered the Stone Fortress!
        </p>

        <div className="stats-grid">
          <div className="stat-box">
            <div className="stat-value">{winner.stats.rolls}</div>
            <div className="stat-label">Dice Rolls</div>
          </div>
          <div className="stat-box">
            <div className="stat-value" style={{ color: '#16a34a' }}>
              {winner.stats.shortcutsTaken}
            </div>
            <div className="stat-label">Shortcuts</div>
          </div>
          <div className="stat-box">
            <div className="stat-value" style={{ color: '#d97706' }}>
              {winner.stats.hazardsHit}
            </div>
            <div className="stat-label">Traps Survived</div>
          </div>
        </div>

        {/* Cloud Score Sync Notice */}
        {isSignedIn ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              padding: '10px 14px',
              borderRadius: 14,
              background: scoreSyncStatus === 'error' ? '#fee2e2' : '#dcfce7',
              border: `2px solid ${scoreSyncStatus === 'error' ? '#dc2626' : '#16a34a'}`,
              color: scoreSyncStatus === 'error' ? '#7f1d1d' : '#14532d',
              fontSize: '0.86rem',
              fontWeight: 700,
              marginTop: 12,
            }}
          >
            <CheckCircle2 size={17} />
            {scoreSyncStatus === 'saving'
              ? 'Syncing your score to the leaderboard...'
              : scoreSyncStatus === 'error'
                ? 'Could not sync score right now.'
                : 'Score synced & saved to your account!'}
          </div>
        ) : (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 14,
              background: '#fef9c3',
              border: '2px dashed #b45309',
              color: '#451a03',
              fontSize: '0.86rem',
              fontWeight: 700,
              marginTop: 12,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <CloudOff size={16} />
              <span>Playing as Guest — score not saved yet.</span>
            </div>
            <span style={{ fontSize: '0.8rem', color: '#6b5344' }}>
              Sign in to sync and store your scores on the leaderboard!
            </span>
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '7px 14px', fontSize: '0.85rem' }}
              onClick={onSignIn}
            >
              <LogIn size={15} />
              Sign In to Save Score
            </button>
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
          {isOnlineRoom ? (
            <>
              {isRoomHost && (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ flex: 1, padding: '12px' }}
                  onClick={onPlayAgain}
                >
                  <RotateCcw size={18} />
                  Play Again
                </button>
              )}
              <button
                type="button"
                className="btn btn-danger"
                style={{ flex: 1, padding: '12px' }}
                onClick={onLeaveRoom ?? onBackToLobby}
              >
                <LogOut size={18} />
                {isRoomHost ? 'Leave & End Room' : 'Leave Room'}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1, padding: '12px' }}
                onClick={onPlayAgain}
              >
                <RotateCcw size={18} />
                Play Again
              </button>
              <button
                type="button"
                className="btn"
                style={{ flex: 1, padding: '12px' }}
                onClick={onBackToLobby}
              >
                <Settings size={18} />
                Change Setup
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          className="btn"
          style={{ width: '100%', marginTop: 10, padding: '9px 14px', fontSize: '0.9rem' }}
          onClick={() => void handleShareResult()}
        >
          {shared ? <Check size={16} color="#16a34a" /> : <Share2 size={16} />}
          {shared ? 'Result Copied — Ready to Paste!' : 'Share Score'}
        </button>

        <div
          style={{
            marginTop: 12,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontSize: '0.82rem',
            color: '#6b5344',
            fontWeight: 700,
          }}
        >
          <Trophy size={14} /> Champion of Sweetland Fortress
        </div>
      </div>
    </div>
  );
}
