import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  CloudOff,
  Loader2,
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
  viewer: PlayerState;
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

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  startY: number,
  maxWidth: number,
  lineHeight: number
) {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  const offsetY = lines.length > 1 ? -((lines.length - 1) * lineHeight) / 2 : 0;
  lines.forEach((line, idx) => {
    ctx.fillText(line, centerX, startY + offsetY + idx * lineHeight);
  });
}

async function generateResultCardPng(
  viewer: PlayerState,
  winner: PlayerState,
  didWin: boolean
): Promise<Blob | null> {
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const width = 1080;
  const height = 820;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Warm dark radial backdrop
  const bg = ctx.createRadialGradient(width / 2, 120, 40, width / 2, height / 2, 780);
  bg.addColorStop(0, didWin ? '#463020' : '#35261d');
  bg.addColorStop(1, '#1b130d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Decorative confetti dots only when victorious
  if (didWin) {
    const dots = ['#FACC15', '#EF4444', '#22C55E', '#38BDF8', '#FB923C'];
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = dots[i % dots.length];
      ctx.globalAlpha = 0.28;
      const dx = ((i * 197) % (width - 80)) + 40;
      const dy = ((i * 131) % (height - 80)) + 40;
      ctx.beginPath();
      ctx.arc(dx, dy, 6 + (i % 6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Outer card drop shadow + main cream card
  const cx = 68;
  const cy = 56;
  const cw = width - 136;
  const ch = height - 112;

  ctx.fillStyle = '#231810';
  drawRoundedRect(ctx, cx, cy + 14, cw, ch, 40);
  ctx.fill();

  ctx.fillStyle = '#FFF8EB';
  ctx.strokeStyle = '#231810';
  ctx.lineWidth = 8;
  drawRoundedRect(ctx, cx, cy, cw, ch, 40);
  ctx.fill();
  ctx.stroke();

  // Top YALE crimson badge
  const badgeW = 220;
  const badgeH = 60;
  const badgeX = (width - badgeW) / 2;
  const badgeY = cy + 34;
  ctx.fillStyle = '#231810';
  drawRoundedRect(ctx, badgeX, badgeY + 5, badgeW, badgeH, 16);
  ctx.fill();
  ctx.fillStyle = '#B91C1C';
  ctx.strokeStyle = '#231810';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FDE047';
  ctx.font = '400 36px "Bangers", "Fredoka", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🎓 YALE', width / 2, badgeY + badgeH / 2 + 2);

  // Header emojis
  ctx.font = '56px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.fillText(didWin ? '🎉 🏆 🎊' : '😅 🎲', width / 2, cy + 150);

  // Personalized Headline (auto-scaled Bangers font to fit cleanly inside card)
  const headline = didWin
    ? `${viewer.name.toUpperCase()} WINS!`
    : 'BETTER LUCK NEXT TIME!';
  let headlineSize = 72;
  const maxHeadlineWidth = cw - 110;
  ctx.font = `400 ${headlineSize}px "Bangers", "Fredoka", sans-serif`;
  while (ctx.measureText(headline).width > maxHeadlineWidth && headlineSize > 42) {
    headlineSize -= 4;
    ctx.font = `400 ${headlineSize}px "Bangers", "Fredoka", sans-serif`;
  }
  ctx.fillStyle = didWin ? '#FDE047' : '#FDE68A';
  ctx.fillText(headline, width / 2 + 4, cy + 236 + 4);
  ctx.fillStyle = didWin ? '#B91C1C' : '#573B26';
  ctx.fillText(headline, width / 2, cy + 236);

  // Word-wrapped Subtitle (strictly inside card margins)
  ctx.fillStyle = '#573B26';
  ctx.font = '700 26px "Nunito", "Fredoka", sans-serif';
  const subtitle = didWin
    ? `${viewer.avatar} You conquered the YALE trail and entered the Stone Fortress!`
    : `${viewer.avatar} ${viewer.name} — ${winner.name} reached the Fortress first. Shake it off and do better next round!`;
  drawWrappedText(ctx, subtitle, width / 2, cy + 318, cw - 128, 36);

  // Viewer's own 3 Stat Boxes
  const stats = [
    { value: String(viewer.stats.rolls), label: 'Your Rolls', color: '#B91C1C' },
    { value: String(viewer.stats.shortcutsTaken), label: 'Your Shortcuts', color: '#16A34A' },
    { value: String(viewer.stats.hazardsHit), label: 'Traps Survived', color: '#D97706' },
  ];
  const boxGap = 24;
  const boxW = (cw - 112 - boxGap * 2) / 3;
  const boxH = 160;
  const startX = cx + 56;
  const boxY = cy + 394;

  stats.forEach((st, idx) => {
    const bx = startX + idx * (boxW + boxGap);
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#231810';
    ctx.lineWidth = 4.5;
    drawRoundedRect(ctx, bx, boxY, boxW, boxH, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = st.color;
    ctx.font = '700 62px "Fredoka", "Nunito", sans-serif';
    ctx.fillText(st.value, bx + boxW / 2, boxY + 66);

    ctx.fillStyle = '#6B5344';
    ctx.font = '700 22px "Nunito", sans-serif';
    ctx.fillText(st.label, bx + boxW / 2, boxY + 122);
  });

  // Clean Footer
  ctx.fillStyle = '#6B5344';
  ctx.font = '700 24px "Nunito", "Fredoka", sans-serif';
  ctx.fillText(
    didWin
      ? `🏆 Champion of Sweetland Fortress  •  ${window.location.host}`
      : `🎲 YALE Board Game  •  ${window.location.host}`,
    width / 2,
    cy + ch - 48
  );

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

export function VictoryModal({
  winner,
  viewer,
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
  const [sharing, setSharing] = useState(false);
  const [sharedLabel, setSharedLabel] = useState<string | null>(null);

  const didViewerWin = viewer.id === winner.id;

  const handleShareResult = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const blob = await generateResultCardPng(viewer, winner, didViewerWin);
      const caption = didViewerWin
        ? `🏆 ${viewer.name} conquered the YALE trail in ${viewer.stats.rolls} rolls! Play YALE: ${window.location.origin}`
        : `🎲 ${viewer.name} finished a YALE match (${winner.name} won this round — rematch time!). Play YALE: ${window.location.origin}`;

      if (blob) {
        const file = new File([blob], 'yale-result.png', { type: 'image/png' });
        if (
          navigator.share &&
          navigator.canShare &&
          navigator.canShare({ files: [file] })
        ) {
          await navigator.share({
            title: didViewerWin ? 'YALE Board Game Victory!' : 'YALE Board Game Match',
            text: caption,
            files: [file],
          });
          setSharedLabel('Result Card Shared!');
        } else {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'yale-result.png';
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
          setSharedLabel('Result Card Saved!');
        }
      } else {
        await navigator.clipboard.writeText(caption);
        setSharedLabel('Result Copied!');
      }
      window.setTimeout(() => setSharedLabel(null), 2600);
    } catch {
      // user cancelled share sheet
    } finally {
      setSharing(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Only celebrate with confetti if THIS viewer won! */}
      {didViewerWin && <ConfettiCanvas />}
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

        <div className={didViewerWin ? 'confetti-row' : undefined} style={{ fontSize: '2.2rem' }}>
          {didViewerWin ? '🎉 🏆 🎊' : '😅 🎲'}
        </div>

        <h2
          className="font-comic"
          style={{
            fontSize: didViewerWin ? '2.5rem' : '2.1rem',
            margin: '6px 0',
            color: didViewerWin ? '#b91c1c' : '#573b26',
            textShadow: didViewerWin ? '2px 2px 0 #fde047' : '2px 2px 0 #fde68a',
          }}
        >
          {didViewerWin ? `${viewer.name} Wins!` : 'Better Luck Next Time!'}
        </h2>

        <p style={{ margin: '0 0 14px 0', fontWeight: 700, color: '#573b26' }}>
          {didViewerWin
            ? `${viewer.avatar} You conquered the YALE trail and entered the Stone Fortress!`
            : `${winner.avatar} ${winner.name} reached the Fortress first. Shake it off and do better next round!`}
        </p>

        {/* Viewer's Own Stats */}
        <div className="stats-grid">
          <div className="stat-box">
            <div className="stat-value">{viewer.stats.rolls}</div>
            <div className="stat-label">Your Rolls</div>
          </div>
          <div className="stat-box">
            <div className="stat-value" style={{ color: '#16a34a' }}>
              {viewer.stats.shortcutsTaken}
            </div>
            <div className="stat-label">Your Shortcuts</div>
          </div>
          <div className="stat-box">
            <div className="stat-value" style={{ color: '#d97706' }}>
              {viewer.stats.hazardsHit}
            </div>
            <div className="stat-label">Traps Survived</div>
          </div>
        </div>

        {/* Cloud Score Sync Notice (shown in modal, excluded from shared image card) */}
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
                : 'Your score synced & saved to your account!'}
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
                {didViewerWin ? 'Play Again' : 'Try Again'}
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
          disabled={sharing}
          style={{ width: '100%', marginTop: 10, padding: '9px 14px', fontSize: '0.9rem' }}
          onClick={() => void handleShareResult()}
        >
          {sharing ? (
            <Loader2 size={16} className="spin" />
          ) : sharedLabel ? (
            <Check size={16} color="#16a34a" />
          ) : (
            <Share2 size={16} />
          )}
          {sharing ? 'Creating Card...' : sharedLabel || 'Share Score Card'}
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
          <Trophy size={14} />
          {didViewerWin
            ? 'Champion of Sweetland Fortress'
            : 'Keep rolling — the Fortress awaits!'}
        </div>
      </div>
    </div>
  );
}
