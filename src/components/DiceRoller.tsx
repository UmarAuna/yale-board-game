import { Dices, Timer } from 'lucide-react';
import type { PlayerState } from '../game/types';

interface DiceRollerProps {
  value: number;
  isRolling: boolean;
  disabled: boolean;
  currentPlayer: PlayerState;
  requireSixToStart: boolean;
  waitingForRemote?: boolean;
  turnSecondsLeft?: number | null;
  onRoll: () => void;
}

// 3x3 grid indices (0..8) for each die face
const PIP_MAP: Record<number, number[]> = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

// Exact 3D cube rotation that brings each face (1..6) cleanly to the front.
// Includes translateZ(-half) so the front face stays at Z=0 and never clips on mobile GPUs.
const FACE_ROTATION: Record<number, string> = {
  1: 'translateZ(calc(var(--dice-half) * -1)) rotateX(0.01deg) rotateY(0.01deg)',
  2: 'translateZ(calc(var(--dice-half) * -1)) rotateX(0.01deg) rotateY(-90deg)',
  3: 'translateZ(calc(var(--dice-half) * -1)) rotateX(-90deg) rotateY(0.01deg)',
  4: 'translateZ(calc(var(--dice-half) * -1)) rotateX(90deg) rotateY(0.01deg)',
  5: 'translateZ(calc(var(--dice-half) * -1)) rotateX(0.01deg) rotateY(90deg)',
  6: 'translateZ(calc(var(--dice-half) * -1)) rotateX(0.01deg) rotateY(180deg)',
};

function DieFace({ face, className }: { face: number; className: string }) {
  const pips = PIP_MAP[face] ?? PIP_MAP[1];
  return (
    <div className={`dice-face ${className}`}>
      {Array.from({ length: 9 }).map((_, idx) =>
        pips.includes(idx) ? (
          <span
            key={idx}
            className={`pip ${face === 1 || face === 6 ? 'red' : ''}`}
          />
        ) : (
          <span key={idx} />
        )
      )}
    </div>
  );
}

export function DiceRoller({
  value,
  isRolling,
  disabled,
  currentPlayer,
  requireSixToStart,
  waitingForRemote = false,
  turnSecondsLeft = null,
  onRoll,
}: DiceRollerProps) {
  let hint = 'Press Roll or Spacebar';
  if (currentPlayer.isBot) {
    hint = `${currentPlayer.name} (Bot) is thinking...`;
  } else if (waitingForRemote) {
    hint = `Waiting for ${currentPlayer.name} to roll...`;
  } else if (currentPlayer.skipNextTurn) {
    hint = 'Missing this turn...';
  } else if (currentPlayer.position === 0 && requireSixToStart) {
    hint = 'Roll a 6 to zoom onto Tile 1!';
  } else if (currentPlayer.trappedAtRoadblock) {
    hint = 'Blocked at Tile 3 — roll a 3 to break through!';
  }

  const canClickDie = !disabled && !currentPlayer.isBot;

  return (
    <div className="panel-card">
      <div className="panel-title">
        <span>
          {currentPlayer.avatar} {currentPlayer.name}&apos;s Turn
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {turnSecondsLeft !== null && (
            <span
              className="badge"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                background: turnSecondsLeft <= 8 ? '#fee2e2' : '#fef9c3',
                color: turnSecondsLeft <= 8 ? '#b91c1c' : '#451a03',
                fontSize: '0.76rem',
              }}
              title="Auto-rolls when timer reaches 0"
            >
              <Timer size={12} /> {turnSecondsLeft}s
            </span>
          )}
          <span
            style={{
              display: 'inline-block',
              width: 14,
              height: 14,
              borderRadius: '50%',
              background: currentPlayer.color,
              border: '2px solid #231810',
            }}
          />
        </div>
      </div>

      <div className="dice-area">
        <div
          className={`dice-scene ${canClickDie ? 'clickable' : ''}`}
          role="button"
          tabIndex={canClickDie ? 0 : -1}
          aria-label={`3D Die showing ${value}`}
          onClick={() => canClickDie && onRoll()}
          onKeyDown={(e) => {
            if (canClickDie && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              onRoll();
            }
          }}
        >
          <div
            className={`dice-cube-3d ${isRolling ? 'rolling' : ''}`}
            style={
              isRolling
                ? undefined
                : { transform: FACE_ROTATION[value] ?? FACE_ROTATION[1] }
            }
          >
            <DieFace face={1} className="face-front" />
            <DieFace face={6} className="face-back" />
            <DieFace face={2} className="face-right" />
            <DieFace face={5} className="face-left" />
            <DieFace face={3} className="face-top" />
            <DieFace face={4} className="face-bottom" />
          </div>
          <div className={`dice-shadow-3d ${isRolling ? 'rolling' : ''}`} />
        </div>

        <button
          type="button"
          className="btn btn-primary roll-button"
          disabled={disabled || currentPlayer.isBot}
          onClick={onRoll}
        >
          <Dices size={22} />
          {isRolling
            ? 'Rolling...'
            : currentPlayer.isBot
              ? 'Bot Turn'
              : waitingForRemote
                ? 'Wait...'
                : 'Roll Die'}
        </button>
      </div>

      <p
        style={{
          margin: '10px 0 0 0',
          fontSize: '0.85rem',
          fontWeight: 700,
          color: '#6b5344',
        }}
      >
        {hint}
      </p>
    </div>
  );
}
