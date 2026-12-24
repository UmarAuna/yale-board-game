import { useState } from 'react';
import {
  BOARD_ART_OPTIONS,
  BOARD_TILES,
  getEffectCopy,
  getTileById,
  getTileCoord,
} from '../game/boardData';
import type {
  BoardArtStyle,
  BoardTheme,
  BoardTile,
  PlayerState,
} from '../game/types';

interface YaleBoardProps {
  players: PlayerState[];
  currentPlayerId: string;
  animatedPositions: Record<string, number>;
  theme: BoardTheme;
  boardArt: BoardArtStyle;
  onSelectTile?: (tile: BoardTile) => void;
}

// Compute compact offsets for up to 10 tokens sharing the same box
function getStackOffset(slotIdx: number, count: number): { dx: number; dy: number } {
  if (count <= 1) return { dx: 0, dy: 0 };
  if (count === 2) {
    return slotIdx === 0 ? { dx: -11, dy: -7 } : { dx: 11, dy: 7 };
  }
  const radius = count <= 4 ? 14 : 18;
  const angle = (slotIdx / count) * Math.PI * 2 - Math.PI / 2;
  return {
    dx: Math.round(Math.cos(angle) * radius),
    dy: Math.round(Math.sin(angle) * radius),
  };
}

export function YaleBoard({
  players,
  currentPlayerId,
  animatedPositions,
  theme,
  boardArt,
  onSelectTile,
}: YaleBoardProps) {
  const [hoveredTileId, setHoveredTileId] = useState<number | null>(null);

  const artOption = BOARD_ART_OPTIONS[boardArt] ?? BOARD_ART_OPTIONS.hd;

  // Group players by effective position for clean stacking
  const positionGroups = new Map<number, PlayerState[]>();
  players.forEach((p) => {
    const pos = animatedPositions[p.id] ?? p.position;
    const list = positionGroups.get(pos) ?? [];
    list.push(p);
    positionGroups.set(pos, list);
  });

  const hoveredTile = hoveredTileId ? getTileById(hoveredTileId) : undefined;
  const hoveredFromCoord = hoveredTile
    ? getTileCoord(hoveredTile.id, boardArt)
    : undefined;
  const hoveredTargetCoord =
    hoveredTile?.effect?.targetTile !== undefined
      ? getTileCoord(hoveredTile.effect.targetTile, boardArt)
      : undefined;

  const isShortcut =
    hoveredTile?.effect?.targetTile !== undefined &&
    hoveredTile.effect.targetTile > hoveredTile.id;
  const isHazard =
    hoveredTile?.effect?.kind === 'bees' ||
    hoveredTile?.effect?.kind === 'alligator' ||
    hoveredTile?.effect?.kind === 'banana' ||
    hoveredTile?.effect?.kind === 'roadblock';
  const accentColor = isShortcut
    ? '#22C55E'
    : isHazard
      ? '#EF4444'
      : '#FACC15';

  return (
    <svg
      viewBox="0 0 750 1000"
      className="board-svg"
      role="img"
      aria-label="YALE 33-tile adventure board game"
    >
      <defs>
        <filter id="tokenShadow" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow
            dx="0"
            dy="3"
            stdDeviation="3"
            floodColor="#140c06"
            floodOpacity="0.65"
          />
        </filter>
        <filter id="bannerShadow" x="-20%" y="-20%" width="140%" height="160%">
          <feDropShadow
            dx="0"
            dy="6"
            stdDeviation="6"
            floodColor="#000000"
            floodOpacity="0.65"
          />
        </filter>
        <marker
          id="arrow-green"
          viewBox="0 0 12 12"
          refX="8"
          refY="6"
          markerWidth="7"
          markerHeight="7"
          orient="auto"
        >
          <path d="M 1 1 L 11 6 L 1 11 z" fill="#22C55E" stroke="#140c06" strokeWidth="1.2" />
        </marker>
        <marker
          id="arrow-red"
          viewBox="0 0 12 12"
          refX="8"
          refY="6"
          markerWidth="7"
          markerHeight="7"
          orient="auto"
        >
          <path d="M 1 1 L 11 6 L 1 11 z" fill="#EF4444" stroke="#140c06" strokeWidth="1.2" />
        </marker>
      </defs>

      {/* Authentic Uploaded YALE Board Artwork Background */}
      <image
        href={artOption.src}
        x="0"
        y="0"
        width="750"
        height="1000"
        preserveAspectRatio="none"
      />

      {/* Interactive Hotspots over Special Tiles (generous radius so milk pitcher, tunnel, etc. are easy to hover) */}
      {BOARD_TILES.map((tile) => {
        if (!tile.effect) return null;
        const coord = getTileCoord(tile.id, boardArt);
        const isHovered = hoveredTileId === tile.id;
        const hitRadius = tile.id === 20 ? 54 : tile.id === 33 ? 42 : 44;
        return (
          <g
            key={tile.id}
            transform={`translate(${coord.x}, ${coord.y})`}
            style={{ cursor: 'pointer' }}
            onMouseEnter={() => setHoveredTileId(tile.id)}
            onMouseLeave={() => setHoveredTileId(null)}
            onClick={() => onSelectTile?.(tile)}
          >
            {/* Large invisible hit target */}
            <circle r={hitRadius} fill="rgba(255, 255, 255, 0.001)" />
            {/* Visible highlight ring on hover */}
            {isHovered && (
              <circle
                r="34"
                fill="rgba(250, 204, 21, 0.3)"
                stroke="#FACC15"
                strokeWidth="5.5"
                filter="url(#tokenShadow)"
              />
            )}
          </g>
        );
      })}

      {/* High-Visibility Animated Shortcut / Hazard Route Line */}
      {hoveredTile && hoveredFromCoord && hoveredTargetCoord && (
        <g pointerEvents="none">
          {/* Outer dark halo for maximum contrast against any board color */}
          <line
            x1={hoveredFromCoord.x}
            y1={hoveredFromCoord.y}
            x2={hoveredTargetCoord.x}
            y2={hoveredTargetCoord.y}
            stroke="#140c06"
            strokeWidth="15"
            strokeLinecap="round"
            opacity="0.82"
          />
          {/* Animated bright directional dashes */}
          <line
            x1={hoveredFromCoord.x}
            y1={hoveredFromCoord.y}
            x2={hoveredTargetCoord.x}
            y2={hoveredTargetCoord.y}
            stroke={isShortcut ? '#4ADE80' : '#F87171'}
            strokeWidth="8.5"
            strokeDasharray="13 8"
            strokeLinecap="round"
            className="route-dash-anim"
            markerEnd={isShortcut ? 'url(#arrow-green)' : 'url(#arrow-red)'}
          />
          {/* Destination target ring */}
          <circle
            cx={hoveredTargetCoord.x}
            cy={hoveredTargetCoord.y}
            r="34"
            fill={isShortcut ? 'rgba(34, 197, 94, 0.28)' : 'rgba(239, 68, 68, 0.28)'}
            stroke="#140c06"
            strokeWidth="8"
          />
          <circle
            cx={hoveredTargetCoord.x}
            cy={hoveredTargetCoord.y}
            r="34"
            fill="none"
            stroke={isShortcut ? '#4ADE80' : '#F87171'}
            strokeWidth="4.5"
          />
        </g>
      )}

      {/* Animated Player Tokens */}
      {players.map((player) => {
        const effectivePos = animatedPositions[player.id] ?? player.position;
        const baseCoord = getTileCoord(effectivePos, boardArt);

        const group = positionGroups.get(effectivePos) ?? [player];
        const slotIdx = Math.max(
          0,
          group.findIndex((p) => p.id === player.id)
        );
        const offset = getStackOffset(slotIdx, group.length);

        const isCurrent = player.id === currentPlayerId;
        const tx = baseCoord.x + offset.dx;
        const ty = baseCoord.y + offset.dy;

        return (
          <g
            key={player.id}
            className="token-group"
            style={{ transform: `translate(${tx}px, ${ty}px)` }}
          >
            {isCurrent && (
              <circle
                r="22"
                fill="none"
                stroke="#FACC15"
                strokeWidth="4.5"
                className="token-pulse"
              />
            )}
            <circle
              r="16.5"
              fill={player.color}
              stroke="#FFFFFF"
              strokeWidth="3.5"
              filter="url(#tokenShadow)"
            />
            <circle r="16.5" fill="none" stroke="#231810" strokeWidth="2" />
            <text y="5.5" textAnchor="middle" fontSize="15">
              {player.avatar}
            </text>
          </g>
        );
      })}

      {/* Bold, High-Contrast Explanation Banner (rendered on top of everything) */}
      {hoveredTile?.effect && (
        <g transform="translate(375, 18)" pointerEvents="none" filter="url(#bannerShadow)">
          <rect
            x="-265"
            y="0"
            width="530"
            height="78"
            rx="18"
            fill="#1A110A"
            stroke={accentColor}
            strokeWidth="4"
          />
          <text
            x="0"
            y="31"
            textAnchor="middle"
            fill={accentColor}
            fontFamily="Fredoka, sans-serif"
            fontSize="21"
            fontWeight="700"
          >
            Tile {hoveredTile.id}
            {hoveredTile.effect.targetTile !== undefined
              ? ` → ${hoveredTile.effect.targetTile}`
              : ''}
            : {getEffectCopy(hoveredTile.effect, theme).title}
          </text>
          <text
            x="0"
            y="59"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Nunito, sans-serif"
            fontSize="16"
            fontWeight="800"
          >
            {getEffectCopy(hoveredTile.effect, theme).description}
          </text>
        </g>
      )}
    </svg>
  );
}
