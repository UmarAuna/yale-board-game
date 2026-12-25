import { randomBytes } from 'node:crypto';
import { Hono } from 'hono';
import type { Pool } from 'pg';

const MAX_ROOM_PLAYERS = 10;
const FINISH_TILE = 33;

const ROOM_COLORS = [
  { color: '#E53935', accent: '#FFCDD2' },
  { color: '#1E88E5', accent: '#BBDEFB' },
  { color: '#43A047', accent: '#C8E6C9' },
  { color: '#8E24AA', accent: '#E1BEE7' },
  { color: '#FB8C00', accent: '#FFE0B2' },
  { color: '#D81B60', accent: '#F8BBD0' },
  { color: '#00897B', accent: '#B2DFDB' },
  { color: '#D97706', accent: '#FEF3C7' },
  { color: '#3949AB', accent: '#C5CAE9' },
  { color: '#263238', accent: '#CFD8DC' },
];

const BOT_PRESETS = [
  { name: 'Tunde Bot', avatar: '🤖' },
  { name: 'Amaka Bot', avatar: '⭐' },
  { name: 'Chidi Bot', avatar: '🦁' },
  { name: 'Zainab Bot', avatar: '👑' },
  { name: 'Seyi Bot', avatar: '🚀' },
  { name: 'Ngozi Bot', avatar: '🔥' },
  { name: 'Bola Bot', avatar: '⚡' },
  { name: 'Musa Bot', avatar: '🎯' },
  { name: 'Kemi Bot', avatar: '🏆' },
];

interface SpecialEffectDef {
  kind:
    | 'roadblock'
    | 'bridge'
    | 'banana'
    | 'tunnel'
    | 'vine'
    | 'milkWave'
    | 'bees'
    | 'alligator'
    | 'finish';
  targetTile?: number;
  missTurn?: boolean;
  title: string;
  description: string;
}

const SPECIAL_TILES: Record<number, SpecialEffectDef> = {
  3: {
    kind: 'roadblock',
    title: "Viki's Roadblock!",
    description: 'Viki has blocked the road! Roll a 3 to move ahead.',
  },
  8: {
    kind: 'bridge',
    targetTile: 13,
    title: 'Bridge Bonus!',
    description: 'Bonus!! Cross the wooden bridge straight to 13.',
  },
  11: {
    kind: 'banana',
    missTurn: true,
    title: 'Banana Peel!',
    description: 'Viki dropped a banana peel! Slip and miss a turn.',
  },
  14: {
    kind: 'tunnel',
    targetTile: 19,
    title: 'Secret Tunnel!',
    description: 'Cross the secret Sweetland tunnel to 19!',
  },
  16: {
    kind: 'vine',
    targetTile: 24,
    title: 'Climb the Vine!',
    description: 'Grab the jungle vine and climb up to 24!',
  },
  20: {
    kind: 'milkWave',
    targetTile: 22,
    title: 'Ride the Milk Wave!',
    description: 'Splash! Ride the fresh milk wave up to 22.',
  },
  29: {
    kind: 'bees',
    targetTile: 26,
    missTurn: true,
    title: 'Attacked by Honey Bees!',
    description: 'Oops! Stung by honey bees! Drop to 26 and miss a turn.',
  },
  32: {
    kind: 'alligator',
    targetTile: 22,
    title: 'Alligator Attack!',
    description: 'Oh no! Attacked by an alligator! Slide all the way down to 22.',
  },
  33: {
    kind: 'finish',
    title: 'Sweetland Fortress!',
    description: 'Reached the Sweetland Cabin Fortress!',
  },
};

function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

function generateToken(): string {
  return randomBytes(20).toString('hex');
}

interface VerifiedUser {
  id: string;
  email?: string;
  name?: string;
}

interface RoomDeps {
  pool: Pool;
  ensureSchema: () => Promise<void>;
  verifyBearerToken: (authHeader: string | undefined) => Promise<VerifiedUser | null>;
  computeMatchScore: (params: {
    didWin: boolean;
    rolls: number;
    shortcutsTaken: number;
    hazardsHit: number;
  }) => number;
  evaluateAchievements: (params: {
    existing: string[];
    didWin: boolean;
    rolls: number;
    score: number;
    totalGames: number;
    totalWins: number;
    botWins: number;
    totalShortcuts: number;
    totalHazards: number;
  }) => string[];
}

async function fetchRoomPayload(pool: Pool, code: string) {
  const [roomRes, playersRes, messagesRes] = await Promise.all([
    pool.query('SELECT * FROM game_rooms WHERE code = $1', [code]),
    pool.query(
      `
        SELECT
          id, room_code, seat_index, user_id, display_name, color, accent, avatar,
          is_bot, is_host, has_left, position, skip_next_turn, trapped_at_roadblock,
          rolls, shortcuts_taken, hazards_hit, turns_missed, joined_at
        FROM room_players
        WHERE room_code = $1
        ORDER BY seat_index ASC
      `,
      [code]
    ),
    pool.query(
      `
        SELECT id, player_id, player_name, player_color, message, created_at
        FROM room_messages
        WHERE room_code = $1
        ORDER BY id DESC
        LIMIT 30
      `,
      [code]
    ),
  ]);
  if (!roomRes.rows[0]) return null;
  return {
    room: roomRes.rows[0],
    players: playersRes.rows,
    messages: messagesRes.rows.reverse(),
  };
}

export function createRoomsRouter({
  pool,
  ensureSchema,
  verifyBearerToken,
  computeMatchScore,
  evaluateAchievements,
}: RoomDeps) {
  const rooms = new Hono();

  // 1. Create a Room (Signed-in users ONLY)
  rooms.post('/', async (c) => {
    const user = await verifyBearerToken(c.req.header('Authorization'));
    if (!user) {
      return c.json(
        { error: 'Please sign in to create a multiplayer room.' },
        401
      );
    }

    try {
      await ensureSchema();
      const activeCheck = await pool.query(
        `
          SELECT rp.room_code
          FROM room_players rp
          JOIN game_rooms gr ON gr.code = rp.room_code
          WHERE rp.user_id = $1 AND rp.has_left = FALSE AND gr.status = 'playing'
          LIMIT 1
        `,
        [user.id]
      );
      if (activeCheck.rows[0]) {
        return c.json(
          {
            error: `You are currently in an active match in Room ${activeCheck.rows[0].room_code}. Finish or leave it first.`,
          },
          409
        );
      }

      const body = await c.req
        .json<{
          displayName?: string;
          avatar?: string;
          color?: string;
          accent?: string;
          boardArt?: string;
          requireSixToStart?: boolean;
          exactRollToWin?: boolean;
        }>()
        .catch(() => ({} as Record<string, unknown>));

      const code = generateRoomCode();
      const playerId = `rp_${randomBytes(6).toString('hex')}`;
      const memberToken = generateToken();
      const displayName = String(
        body.displayName || user.name || user.email?.split('@')[0] || 'Host'
      ).slice(0, 32);
      const avatar = String(body.avatar || '🏍️').slice(0, 8);
      const colorEntry =
        ROOM_COLORS.find((c) => c.color === body.color) ?? ROOM_COLORS[0];
      const boardArt = body.boardArt === 'hd' ? 'hd' : 'vintage';
      const requireSixToStart = Boolean(body.requireSixToStart);
      const exactRollToWin = Boolean(body.exactRollToWin);

      await pool.query(
        `
          INSERT INTO game_rooms (
            code, host_user_id, status, board_art, require_six_to_start, exact_roll_to_win
          )
          VALUES ($1, $2, 'waiting', $3, $4, $5)
        `,
        [code, user.id, boardArt, requireSixToStart, exactRollToWin]
      );

      await pool.query(
        `
          INSERT INTO room_players (
            id, room_code, seat_index, user_id, member_token,
            display_name, color, accent, avatar, is_bot, is_host, position
          )
          VALUES ($1, $2, 0, $3, $4, $5, $6, $7, $8, FALSE, TRUE, $9)
        `,
        [
          playerId,
          code,
          user.id,
          memberToken,
          displayName,
          colorEntry.color,
          colorEntry.accent,
          avatar,
          requireSixToStart ? 0 : 1,
        ]
      );

      const payload = await fetchRoomPayload(pool, code);
      return c.json({ ...payload, playerId, memberToken }, 201);
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : 'Failed to create room' },
        500
      );
    }
  });

  // 2. Get Room State (Public read so guests & invited players can view lobby/game)
  rooms.get('/:code', async (c) => {
    try {
      await ensureSchema();
      const code = c.req.param('code').toUpperCase().trim();
      const payload = await fetchRoomPayload(pool, code);
      if (!payload) {
        return c.json({ error: 'Room not found. Check the code and try again.' }, 404);
      }
      return c.json(payload);
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : 'Failed to load room' },
        500
      );
    }
  });

  // 3. Join Room (Guests OR Signed-in users, up to 10 total)
  rooms.post('/:code/join', async (c) => {
    try {
      await ensureSchema();
      const code = c.req.param('code').toUpperCase().trim();
      const user = await verifyBearerToken(c.req.header('Authorization'));
      const body = await c.req
        .json<{
          displayName?: string;
          avatar?: string;
          color?: string;
        }>()
        .catch(() => ({} as Record<string, unknown>));

      const existing = await fetchRoomPayload(pool, code);
      if (!existing) {
        return c.json({ error: 'Room not found.' }, 404);
      }
      if (existing.room.status === 'ended' || existing.room.status === 'finished') {
        return c.json({ error: 'This room match has already ended.' }, 400);
      }

      // If signed-in user is already actively playing in another room, block joining
      if (user) {
        const activeOther = await pool.query(
          `
            SELECT rp.room_code
            FROM room_players rp
            JOIN game_rooms gr ON gr.code = rp.room_code
            WHERE rp.user_id = $1 AND rp.has_left = FALSE AND gr.status = 'playing' AND rp.room_code <> $2
            LIMIT 1
          `,
          [user.id, code]
        );
        if (activeOther.rows[0]) {
          return c.json(
            {
              error: `You are currently in an active match in Room ${activeOther.rows[0].room_code}. Finish or leave it first.`,
            },
            409
          );
        }
      }

      const incomingName = String(
        body.displayName || user?.name || user?.email?.split('@')[0] || ''
      )
        .trim()
        .slice(0, 32);

      // Rejoin support (works even if status === 'playing'!)
      // Matches signed-in user_id OR returning guest with the same nickname (keeps exact seat, color & position!)
      const returningPlayer = existing.players.find(
        (p) =>
          !p.is_bot &&
          ((Boolean(user) && p.user_id === user?.id) ||
            (Boolean(incomingName) &&
              p.display_name.toLowerCase() === incomingName.toLowerCase() &&
              p.has_left))
      );

      if (returningPlayer) {
        const freshToken = generateToken();
        const wasAway = Boolean(returningPlayer.has_left);
        await pool.query(
          'UPDATE room_players SET member_token = $1, has_left = FALSE WHERE id = $2',
          [freshToken, returningPlayer.id]
        );

        if (wasAway) {
          const rejoinEvent = {
            seq: existing.room.version + 1,
            playerId: returningPlayer.id,
            playerName: returningPlayer.display_name,
            roll: null,
            stepPath: [],
            finalTile: returningPlayer.position,
            rejoined: true,
            summary: `${returningPlayer.display_name} has rejoined the room!`,
            tone: 'positive',
          };
          await pool.query(
            `
              UPDATE game_rooms
              SET last_event_json = $1, version = version + 1, updated_at = NOW()
              WHERE code = $2
            `,
            [JSON.stringify(rejoinEvent), code]
          );
        }

        const refreshed = await fetchRoomPayload(pool, code);
        return c.json({
          ...refreshed,
          playerId: returningPlayer.id,
          memberToken: freshToken,
        });
      }

      if (existing.room.status !== 'waiting') {
        return c.json(
          {
            error:
              'This game has already started. Returning players can rejoin using their exact previous name.',
          },
          400
        );
      }

      if (existing.players.length >= MAX_ROOM_PLAYERS) {
        return c.json({ error: 'This room is full (max 10 players).' }, 400);
      }

      const usedColors = new Set(existing.players.map((p) => p.color));
      const requestedColor = ROOM_COLORS.find(
        (c) => c.color === body.color && !usedColors.has(c.color)
      );
      const chosenColor =
        requestedColor ??
        ROOM_COLORS.find((c) => !usedColors.has(c.color)) ??
        ROOM_COLORS[0];

      const seatIndex =
        existing.players.reduce((max, p) => Math.max(max, p.seat_index), -1) + 1;
      const playerId = `rp_${randomBytes(6).toString('hex')}`;
      const memberToken = generateToken();
      const displayName = String(
        body.displayName ||
          user?.name ||
          user?.email?.split('@')[0] ||
          `Guest ${existing.players.length + 1}`
      )
        .trim()
        .slice(0, 32);
      const avatar = String(body.avatar || '🎓').slice(0, 8);

      await pool.query(
        `
          INSERT INTO room_players (
            id, room_code, seat_index, user_id, member_token,
            display_name, color, accent, avatar, is_bot, is_host, position
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, FALSE, FALSE, $10)
        `,
        [
          playerId,
          code,
          seatIndex,
          user?.id ?? null,
          memberToken,
          displayName || `Guest ${existing.players.length + 1}`,
          chosenColor.color,
          chosenColor.accent,
          avatar,
          existing.room.require_six_to_start ? 0 : 1,
        ]
      );

      await pool.query(
        'UPDATE game_rooms SET version = version + 1, updated_at = NOW() WHERE code = $1',
        [code]
      );

      const updated = await fetchRoomPayload(pool, code);
      return c.json({ ...updated, playerId, memberToken }, 201);
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : 'Failed to join room' },
        500
      );
    }
  });

  // 4. Add AI Bot (Host only, up to 10 total players)
  rooms.post('/:code/bots', async (c) => {
    const user = await verifyBearerToken(c.req.header('Authorization'));
    if (!user) return c.json({ error: 'Unauthorized' }, 401);

    try {
      await ensureSchema();
      const code = c.req.param('code').toUpperCase().trim();
      const existing = await fetchRoomPayload(pool, code);
      if (!existing) return c.json({ error: 'Room not found' }, 404);
      if (existing.room.host_user_id !== user.id) {
        return c.json({ error: 'Only the host can add bots.' }, 403);
      }
      if (existing.room.status !== 'waiting') {
        return c.json({ error: 'Cannot add bots after game starts.' }, 400);
      }
      if (existing.players.length >= MAX_ROOM_PLAYERS) {
        return c.json({ error: 'Room is already at max 10 players.' }, 400);
      }

      const usedColors = new Set(existing.players.map((p) => p.color));
      const freeColor =
        ROOM_COLORS.find((c) => !usedColors.has(c.color)) ?? ROOM_COLORS[0];
      const botCount = existing.players.filter((p) => p.is_bot).length;
      const preset = BOT_PRESETS[botCount % BOT_PRESETS.length];
      const seatIndex =
        existing.players.reduce((max, p) => Math.max(max, p.seat_index), -1) + 1;
      const playerId = `bot_${randomBytes(6).toString('hex')}`;

      await pool.query(
        `
          INSERT INTO room_players (
            id, room_code, seat_index, user_id, member_token,
            display_name, color, accent, avatar, is_bot, is_host, position
          )
          VALUES ($1, $2, $3, NULL, NULL, $4, $5, $6, $7, TRUE, FALSE, $8)
        `,
        [
          playerId,
          code,
          seatIndex,
          preset.name,
          freeColor.color,
          freeColor.accent,
          preset.avatar,
          existing.room.require_six_to_start ? 0 : 1,
        ]
      );

      await pool.query(
        'UPDATE game_rooms SET version = version + 1, updated_at = NOW() WHERE code = $1',
        [code]
      );

      const updated = await fetchRoomPayload(pool, code);
      return c.json(updated, 201);
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : 'Failed to add bot' },
        500
      );
    }
  });

  // 5. Remove Player/Bot from Waiting Room (Host only; cannot remove host)
  rooms.delete('/:code/players/:playerId', async (c) => {
    const user = await verifyBearerToken(c.req.header('Authorization'));
    if (!user) return c.json({ error: 'Unauthorized' }, 401);

    try {
      await ensureSchema();
      const code = c.req.param('code').toUpperCase().trim();
      const playerId = c.req.param('playerId');
      const existing = await fetchRoomPayload(pool, code);
      if (!existing) return c.json({ error: 'Room not found' }, 404);
      if (existing.room.host_user_id !== user.id) {
        return c.json({ error: 'Only the host can remove players.' }, 403);
      }
      if (existing.room.status !== 'waiting') {
        return c.json({ error: 'Cannot remove players after game starts.' }, 400);
      }

      const target = existing.players.find((p) => p.id === playerId);
      if (!target) return c.json({ error: 'Player not found' }, 404);
      if (target.is_host) {
        return c.json({ error: 'Cannot remove the room host.' }, 400);
      }

      await pool.query('DELETE FROM room_players WHERE id = $1 AND room_code = $2', [
        playerId,
        code,
      ]);
      await pool.query(
        'UPDATE game_rooms SET version = version + 1, updated_at = NOW() WHERE code = $1',
        [code]
      );

      const updated = await fetchRoomPayload(pool, code);
      return c.json(updated);
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : 'Failed to remove player' },
        500
      );
    }
  });

  // 6. Start Match (Host only, requires 2..10 players)
  rooms.post('/:code/start', async (c) => {
    const user = await verifyBearerToken(c.req.header('Authorization'));
    if (!user) return c.json({ error: 'Unauthorized' }, 401);

    try {
      await ensureSchema();
      const code = c.req.param('code').toUpperCase().trim();
      const existing = await fetchRoomPayload(pool, code);
      if (!existing) return c.json({ error: 'Room not found' }, 404);
      if (existing.room.host_user_id !== user.id) {
        return c.json({ error: 'Only the host can start the game.' }, 403);
      }
      if (existing.players.length < 2) {
        return c.json(
          { error: 'Need at least 2 players (invite a friend or add a bot).' },
          400
        );
      }

      const startPos = existing.room.require_six_to_start ? 0 : 1;
      await pool.query(
        `
          UPDATE room_players
          SET position = $1, skip_next_turn = FALSE, trapped_at_roadblock = FALSE,
              rolls = 0, shortcuts_taken = 0, hazards_hit = 0, turns_missed = 0
          WHERE room_code = $2
        `,
        [startPos, code]
      );
      await pool.query(
        `
          UPDATE game_rooms
          SET status = 'playing', current_player_index = 0, last_roll = NULL,
              last_event_json = NULL, winner_player_id = NULL, turn_number = 1,
              turn_started_at = NOW(), version = version + 1, updated_at = NOW()
          WHERE code = $1
        `,
        [code]
      );

      const updated = await fetchRoomPayload(pool, code);
      return c.json(updated);
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : 'Failed to start game' },
        500
      );
    }
  });

  // 6b. Leave Room
  // - If HOST leaves: game automatically ends for all players (status = 'ended').
  // - If NON-HOST leaves: marks has_left = TRUE so their exact seat, color & position remain reserved to rejoin anytime!
  rooms.post('/:code/leave', async (c) => {
    try {
      await ensureSchema();
      const code = c.req.param('code').toUpperCase().trim();
      const memberToken = c.req.header('X-Member-Token')?.trim() || '';
      const user = await verifyBearerToken(c.req.header('Authorization'));

      const roomRes = await pool.query('SELECT * FROM game_rooms WHERE code = $1', [
        code,
      ]);
      const room = roomRes.rows[0];
      if (!room) return c.json({ ok: true });

      const playersRes = await pool.query(
        'SELECT * FROM room_players WHERE room_code = $1 ORDER BY seat_index ASC',
        [code]
      );
      const players = playersRes.rows;
      const leavingIdx = players.findIndex(
        (p) =>
          (Boolean(memberToken) && p.member_token === memberToken) ||
          (Boolean(user) && p.user_id === user.id)
      );
      if (leavingIdx === -1) return c.json({ ok: true });

      const leaving = players[leavingIdx];

      // Host leaving immediately ends the match for all players in the room
      if (leaving.is_host) {
        const endEvent = {
          seq: room.version + 1,
          playerId: leaving.id,
          playerName: leaving.display_name,
          roll: null,
          stepPath: [],
          finalTile: leaving.position,
          left: true,
          hostEnded: true,
          summary: `Host (${leaving.display_name}) has left the room — game ended.`,
          tone: 'negative',
        };
        await pool.query(
          'UPDATE room_players SET has_left = TRUE WHERE id = $1',
          [leaving.id]
        );
        await pool.query(
          `
            UPDATE game_rooms
            SET status = 'ended',
                last_event_json = $1,
                version = version + 1,
                updated_at = NOW()
            WHERE code = $2
          `,
          [JSON.stringify(endEvent), code]
        );
        return c.json({ ok: true, hostEnded: true, event: endEvent });
      }

      // Non-host in waiting lobby: remove cleanly so seat opens up
      if (room.status === 'waiting') {
        await pool.query('DELETE FROM room_players WHERE id = $1 AND room_code = $2', [
          leaving.id,
          code,
        ]);
      } else {
        // Non-host in active game: reserve seat/color/position so they can rejoin!
        await pool.query(
          'UPDATE room_players SET has_left = TRUE WHERE id = $1 AND room_code = $2',
          [leaving.id, code]
        );
      }

      // Find next active (non-left) player if it was the leaving player's turn
      let nextTurnIdx = room.current_player_index;
      if (room.status === 'playing' && leavingIdx === room.current_player_index) {
        for (let step = 1; step <= players.length; step++) {
          const candidateIdx = (room.current_player_index + step) % players.length;
          const candidate = players[candidateIdx];
          if (candidate.id !== leaving.id && !candidate.has_left) {
            nextTurnIdx = candidateIdx;
            break;
          }
        }
      }

      const leaveEvent = {
        seq: room.version + 1,
        playerId: leaving.id,
        playerName: leaving.display_name,
        roll: null,
        stepPath: [],
        finalTile: leaving.position,
        left: true,
        summary: `${leaving.display_name} has left the room.`,
        tone: 'negative',
      };

      await pool.query(
        `
          UPDATE game_rooms
          SET current_player_index = $1,
              last_event_json = $2,
              turn_started_at = NOW(),
              version = version + 1,
              updated_at = NOW()
          WHERE code = $3
        `,
        [nextTurnIdx, JSON.stringify(leaveEvent), code]
      );

      return c.json({ ok: true, event: leaveEvent });
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : 'Failed to leave room' },
        500
      );
    }
  });

  // 6c. Quick Emoji Reaction in Room
  rooms.post('/:code/react', async (c) => {
    try {
      await ensureSchema();
      const code = c.req.param('code').toUpperCase().trim();
      const memberToken = c.req.header('X-Member-Token')?.trim() || '';
      const user = await verifyBearerToken(c.req.header('Authorization'));
      const body = await c.req
        .json<{ emoji?: string; id?: string }>()
        .catch(() => ({} as { emoji?: string; id?: string }));

      const allowed = new Set(['😂', '🔥', '😱', '👏', '💀', '🎉']);
      const emoji = body.emoji && allowed.has(body.emoji) ? body.emoji : '👏';
      const clientId =
        typeof body.id === 'string' && body.id.trim().length > 0
          ? body.id.trim().slice(0, 48)
          : `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      const playersRes = await pool.query(
        'SELECT id, display_name, member_token, user_id FROM room_players WHERE room_code = $1',
        [code]
      );
      const sender = playersRes.rows.find(
        (p) =>
          (Boolean(memberToken) && p.member_token === memberToken) ||
          (Boolean(user) && p.user_id === user.id)
      );
      if (!sender) {
        return c.json({ error: 'Join the room to react.' }, 403);
      }

      const reaction = {
        id: clientId,
        playerId: sender.id,
        playerName: sender.display_name,
        emoji,
        sentAt: Date.now(),
      };

      await pool.query(
        'UPDATE game_rooms SET last_reaction_json = $1, updated_at = NOW() WHERE code = $2',
        [JSON.stringify(reaction), code]
      );

      return c.json({ ok: true, reaction });
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : 'Failed to send reaction' },
        500
      );
    }
  });

  // 6c-2. In-Room Quick Chat Message
  rooms.post('/:code/chat', async (c) => {
    try {
      await ensureSchema();
      const code = c.req.param('code').toUpperCase().trim();
      const memberToken = c.req.header('X-Member-Token')?.trim() || '';
      const user = await verifyBearerToken(c.req.header('Authorization'));
      const body = await c.req
        .json<{ message?: string }>()
        .catch(() => ({} as { message?: string }));

      const text = String(body.message || '').trim().slice(0, 140);
      if (!text) return c.json({ error: 'Message cannot be empty.' }, 400);

      const playersRes = await pool.query(
        'SELECT id, display_name, color, member_token, user_id FROM room_players WHERE room_code = $1',
        [code]
      );
      const sender = playersRes.rows.find(
        (p) =>
          (Boolean(memberToken) && p.member_token === memberToken) ||
          (Boolean(user) && p.user_id === user.id)
      );
      if (!sender) {
        return c.json({ error: 'Join the room to chat.' }, 403);
      }

      const { rows } = await pool.query(
        `
          INSERT INTO room_messages (room_code, player_id, player_name, player_color, message)
          VALUES ($1, $2, $3, $4, $5)
          RETURNING id, player_id, player_name, player_color, message, created_at
        `,
        [code, sender.id, sender.display_name, sender.color, text]
      );

      return c.json({ ok: true, chatMessage: rows[0] }, 201);
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : 'Failed to send chat message' },
        500
      );
    }
  });

  // 6d. Claim Online Guest Match Score after Signing In
  rooms.post('/:code/claim', async (c) => {
    const user = await verifyBearerToken(c.req.header('Authorization'));
    if (!user) return c.json({ error: 'Sign in required to claim score.' }, 401);

    try {
      await ensureSchema();
      const code = c.req.param('code').toUpperCase().trim();
      const memberToken = c.req.header('X-Member-Token')?.trim() || '';

      const roomRes = await pool.query('SELECT * FROM game_rooms WHERE code = $1', [
        code,
      ]);
      const room = roomRes.rows[0];
      if (!room || room.status !== 'finished') {
        return c.json({ error: 'Finished match not found.' }, 404);
      }

      const playersRes = await pool.query(
        'SELECT * FROM room_players WHERE room_code = $1 ORDER BY seat_index ASC',
        [code]
      );
      const allPlayers = playersRes.rows;
      const target = allPlayers.find(
        (p) => Boolean(memberToken) && p.member_token === memberToken
      );
      if (!target) {
        return c.json({ error: 'Room seat not found for this session.' }, 404);
      }
      // Idempotent: already linked & saved
      if (target.user_id) {
        return c.json({ ok: true, alreadyClaimed: true });
      }

      await pool.query('UPDATE room_players SET user_id = $1 WHERE id = $2', [
        user.id,
        target.id,
      ]);

      const winner = allPlayers.find((p) => p.id === room.winner_player_id);
      const playerWon = target.id === room.winner_player_id;
      const hasBot = allPlayers.some((p) => p.is_bot);
      const score = computeMatchScore({
        didWin: playerWon,
        rolls: target.rolls,
        shortcutsTaken: target.shortcuts_taken,
        hazardsHit: target.hazards_hit,
      });
      const displayName = (
        user.name ||
        target.display_name ||
        user.email?.split('@')[0] ||
        'Player'
      ).slice(0, 40);
      const opponents = allPlayers
        .filter((o) => o.id !== target.id)
        .map((o) => o.display_name)
        .join(', ')
        .slice(0, 120);

      const profRes = await pool.query(
        `
          INSERT INTO user_profiles (
            user_id, display_name, email, avatar,
            total_games, total_wins, total_losses,
            bot_games, bot_wins, human_games, human_wins,
            total_rolls, total_shortcuts, total_hazards,
            total_score, best_score, last_played_at, updated_at
          )
          VALUES (
            $1, $2, $3, $4,
            1, $5, $6,
            $7, $8, $9, $10,
            $11, $12, $13,
            $14, $14, NOW(), NOW()
          )
          ON CONFLICT (user_id) DO UPDATE SET
            display_name = COALESCE(user_profiles.display_name, EXCLUDED.display_name),
            email = COALESCE(EXCLUDED.email, user_profiles.email),
            avatar = COALESCE(user_profiles.avatar, EXCLUDED.avatar),
            total_games = user_profiles.total_games + 1,
            total_wins = user_profiles.total_wins + $5,
            total_losses = user_profiles.total_losses + $6,
            bot_games = user_profiles.bot_games + $7,
            bot_wins = user_profiles.bot_wins + $8,
            human_games = user_profiles.human_games + $9,
            human_wins = user_profiles.human_wins + $10,
            total_rolls = user_profiles.total_rolls + $11,
            total_shortcuts = user_profiles.total_shortcuts + $12,
            total_hazards = user_profiles.total_hazards + $13,
            total_score = user_profiles.total_score + $14,
            best_score = GREATEST(user_profiles.best_score, $14),
            last_played_at = NOW(),
            updated_at = NOW()
          RETURNING *
        `,
        [
          user.id,
          displayName,
          user.email ?? null,
          target.avatar,
          playerWon ? 1 : 0,
          playerWon ? 0 : 1,
          hasBot ? 1 : 0,
          hasBot && playerWon ? 1 : 0,
          hasBot ? 0 : 1,
          !hasBot && playerWon ? 1 : 0,
          target.rolls,
          target.shortcuts_taken,
          target.hazards_hit,
          score,
        ]
      );
      const prof = profRes.rows[0];
      const nextAch = evaluateAchievements({
        existing: prof.achievements || [],
        didWin: playerWon,
        rolls: target.rolls,
        score,
        totalGames: prof.total_games,
        totalWins: prof.total_wins,
        botWins: prof.bot_wins,
        totalShortcuts: prof.total_shortcuts,
        totalHazards: prof.total_hazards,
      });
      if (nextAch.length !== (prof.achievements || []).length) {
        await pool.query(
          'UPDATE user_profiles SET achievements = $1 WHERE user_id = $2',
          [nextAch, user.id]
        );
      }
      const winRate =
        prof.total_games > 0
          ? Math.round((prof.total_wins / prof.total_games) * 100)
          : 0;

      await pool.query(
        `
          INSERT INTO game_matches (
            user_id, player_name, opponent_names, vs_bot, winner_name,
            did_win, score, rolls, shortcuts_taken, hazards_hit, board_art
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        `,
        [
          user.id,
          displayName,
          opponents,
          hasBot,
          winner?.display_name || 'Winner',
          playerWon,
          score,
          target.rolls,
          target.shortcuts_taken,
          target.hazards_hit,
          room.board_art,
        ]
      );

      await pool.query(
        `
          INSERT INTO leaderboard (
            user_id, display_name, avatar, total_score, best_score,
            wins, games_played, bot_wins, win_rate, total_shortcuts, updated_at
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
          ON CONFLICT (user_id) DO UPDATE SET
            display_name = EXCLUDED.display_name,
            avatar = EXCLUDED.avatar,
            total_score = EXCLUDED.total_score,
            best_score = EXCLUDED.best_score,
            wins = EXCLUDED.wins,
            games_played = EXCLUDED.games_played,
            bot_wins = EXCLUDED.bot_wins,
            win_rate = EXCLUDED.win_rate,
            total_shortcuts = EXCLUDED.total_shortcuts,
            updated_at = NOW()
        `,
        [
          user.id,
          prof.display_name,
          prof.avatar,
          prof.total_score,
          prof.best_score,
          prof.total_wins,
          prof.total_games,
          prof.bot_wins,
          winRate,
          prof.total_shortcuts,
        ]
      );

      return c.json({ ok: true, score });
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : 'Failed to claim score' },
        500
      );
    }
  });

  // 7. Server-Authoritative Roll Turn (supports 30s AFK auto-roll!)
  rooms.post('/:code/roll', async (c) => {
    try {
      await ensureSchema();
      const code = c.req.param('code').toUpperCase().trim();
      const memberToken = c.req.header('X-Member-Token')?.trim() || '';
      const user = await verifyBearerToken(c.req.header('Authorization'));
      const body = await c.req
        .json<{ autoTimeout?: boolean }>()
        .catch(() => ({} as { autoTimeout?: boolean }));

      const roomRes = await pool.query('SELECT * FROM game_rooms WHERE code = $1', [
        code,
      ]);
      const room = roomRes.rows[0];
      if (!room) return c.json({ error: 'Room not found' }, 404);
      if (room.status !== 'playing') {
        return c.json({ error: 'Room is not currently playing.' }, 400);
      }

      const playersRes = await pool.query(
        'SELECT * FROM room_players WHERE room_code = $1 ORDER BY seat_index ASC',
        [code]
      );
      const players = playersRes.rows;
      const current = players[room.current_player_index];
      if (!current) return c.json({ error: 'Invalid turn state' }, 500);

      const isHostCaller = Boolean(user && user.id === room.host_user_id);
      const isActivePlayer =
        (Boolean(memberToken) && current.member_token === memberToken) ||
        (Boolean(user) && current.user_id === user.id);
      const isRoomMember = players.some(
        (p) =>
          (Boolean(memberToken) && p.member_token === memberToken) ||
          (Boolean(user) && p.user_id === user.id)
      );

      const turnElapsedSec = room.turn_started_at
        ? (Date.now() - new Date(room.turn_started_at).getTime()) / 1000
        : 0;
      const isTimedOutAutoRoll =
        Boolean(body.autoTimeout) && isRoomMember && turnElapsedSec >= 29;

      // Bot turns, skipped turns, or 30s AFK timeouts can advance cleanly
      if (current.is_bot) {
        if (!isHostCaller) {
          return c.json({ error: 'Waiting for host to advance bot turn.' }, 403);
        }
      } else if (
        !isActivePlayer &&
        !(current.skip_next_turn && isHostCaller) &&
        !isTimedOutAutoRoll
      ) {
        return c.json({ error: `It is ${current.display_name}'s turn!` }, 403);
      }

      // Pick the next active (non-left) player in turn order
      let nextIndex = (room.current_player_index + 1) % players.length;
      for (let step = 1; step <= players.length; step++) {
        const idx = (room.current_player_index + step) % players.length;
        if (!players[idx].has_left) {
          nextIndex = idx;
          break;
        }
      }

      // Handle skipped turn
      if (current.skip_next_turn) {
        const event = {
          seq: room.version + 1,
          playerId: current.id,
          playerName: current.display_name,
          roll: null,
          stepPath: [],
          finalTile: current.position,
          skipped: true,
          summary: `${current.display_name} missed this turn!`,
          tone: 'negative',
        };
        await pool.query(
          'UPDATE room_players SET skip_next_turn = FALSE, turns_missed = turns_missed + 1 WHERE id = $1',
          [current.id]
        );
        await pool.query(
          `
            UPDATE game_rooms
            SET current_player_index = $1, last_event_json = $2,
                turn_number = turn_number + 1, turn_started_at = NOW(),
                version = version + 1, updated_at = NOW()
            WHERE code = $3
          `,
          [nextIndex, JSON.stringify(event), code]
        );
        const updated = await fetchRoomPayload(pool, code);
        return c.json({ ...updated, event });
      }

      const roll = Math.floor(Math.random() * 6) + 1;
      let stepPath: number[] = [];
      let jumpToTile: number | undefined;
      let triggeredKind: string | undefined;
      let triggeredTitle: string | undefined;
      let triggeredDesc: string | undefined;
      let finalTile: number = current.position;
      let didWin = false;
      let newTrapped = Boolean(current.trapped_at_roadblock);
      let newSkip = false;
      let isShortcut = false;
      let isHazard = false;
      let summary = '';
      let tone: 'neutral' | 'positive' | 'negative' | 'win' = 'neutral';

      if (current.position === 0) {
        if (roll === 6) {
          stepPath = [1];
          finalTile = 1;
          summary = `${current.display_name} rolled a 6 and zoomed onto Tile 1!`;
          tone = 'positive';
        } else {
          summary = `${current.display_name} rolled ${roll} — needs a 6 to start!`;
          tone = 'neutral';
        }
      } else if (current.trapped_at_roadblock && current.position === 3) {
        if (roll !== 3) {
          summary = `${current.display_name} rolled ${roll}, still blocked at Tile 3 (needs a 3)!`;
          tone = 'negative';
        } else {
          stepPath = [4, 5, 6];
          finalTile = 6;
          newTrapped = false;
          summary = `${current.display_name} rolled a 3 and broke through the roadblock to Tile 6!`;
          tone = 'positive';
        }
      } else {
        let cursor: number = current.position;
        let dir = 1;
        let bounced = false;
        for (let i = 0; i < roll; i++) {
          if (cursor === FINISH_TILE) {
            if (room.exact_roll_to_win) {
              dir = -1;
              bounced = true;
            } else {
              break;
            }
          }
          cursor += dir;
          stepPath.push(cursor);
          if (cursor === FINISH_TILE && !room.exact_roll_to_win) break;
        }
        const landed = stepPath[stepPath.length - 1] ?? current.position;
        finalTile = landed;
        const effect = SPECIAL_TILES[landed];

        if (landed === FINISH_TILE) {
          didWin = true;
          triggeredKind = 'finish';
          triggeredTitle = effect.title;
          triggeredDesc = effect.description;
          summary = `${current.display_name} reached the Fortress and won!`;
          tone = 'win';
        } else if (effect) {
          triggeredKind = effect.kind;
          triggeredTitle = effect.title;
          triggeredDesc = effect.description;
          if (effect.kind === 'roadblock') {
            newTrapped = true;
            isHazard = true;
            summary = `${current.display_name} hit Tile 3 — ${effect.description}`;
            tone = 'negative';
          } else if (effect.targetTile !== undefined) {
            jumpToTile = effect.targetTile;
            finalTile = effect.targetTile;
            isShortcut = effect.targetTile > landed;
            isHazard = !isShortcut;
            newSkip = Boolean(effect.missTurn);
            summary = `${current.display_name} landed on ${landed}: ${effect.description}`;
            tone = isShortcut ? 'positive' : 'negative';
          } else if (effect.missTurn) {
            newSkip = true;
            isHazard = true;
            summary = `${current.display_name} landed on ${landed}: ${effect.description}`;
            tone = 'negative';
          }
        } else {
          summary = `${current.display_name} rolled ${roll} and moved to Tile ${landed}${
            bounced ? ` (bounced off Fortress)` : ''
          }.`;
        }
      }

      await pool.query(
        `
          UPDATE room_players
          SET position = $1,
              trapped_at_roadblock = $2,
              skip_next_turn = $3,
              rolls = rolls + 1,
              shortcuts_taken = shortcuts_taken + $4,
              hazards_hit = hazards_hit + $5
          WHERE id = $6
        `,
        [
          finalTile,
          newTrapped,
          newSkip,
          isShortcut ? 1 : 0,
          isHazard ? 1 : 0,
          current.id,
        ]
      );

      const event = {
        seq: room.version + 1,
        playerId: current.id,
        playerName: current.display_name,
        roll,
        stepPath,
        jumpToTile,
        triggeredKind,
        triggeredTitle,
        triggeredDesc,
        finalTile,
        didWin,
        summary,
        tone,
      };

      await pool.query(
        `
          UPDATE game_rooms
          SET status = $1,
              current_player_index = $2,
              last_roll = $3,
              last_event_json = $4,
              winner_player_id = $5,
              turn_number = turn_number + 1,
              turn_started_at = NOW(),
              version = version + 1,
              updated_at = NOW()
          WHERE code = $6
        `,
        [
          didWin ? 'finished' : 'playing',
          didWin ? room.current_player_index : nextIndex,
          roll,
          JSON.stringify(event),
          didWin ? current.id : null,
          code,
        ]
      );

      // If match finished, save scores to user_profiles, leaderboard & game_matches for all signed-in players
      if (didWin) {
        const finalPlayersRes = await pool.query(
          'SELECT * FROM room_players WHERE room_code = $1 ORDER BY seat_index ASC',
          [code]
        );
        const finalPlayers = finalPlayersRes.rows;
        const hasBot = finalPlayers.some((p) => p.is_bot);

        for (const fp of finalPlayers) {
          if (!fp.user_id) continue;
          const playerWon = fp.id === current.id;
          const score = computeMatchScore({
            didWin: playerWon,
            rolls: fp.rolls,
            shortcutsTaken: fp.shortcuts_taken,
            hazardsHit: fp.hazards_hit,
          });
          const opponents = finalPlayers
            .filter((o) => o.id !== fp.id)
            .map((o) => o.display_name)
            .join(', ')
            .slice(0, 120);

          const profRes = await pool.query(
            `
              INSERT INTO user_profiles (
                user_id, display_name, avatar,
                total_games, total_wins, total_losses,
                bot_games, bot_wins, human_games, human_wins,
                total_rolls, total_shortcuts, total_hazards,
                total_score, best_score, last_played_at, updated_at
              )
              VALUES (
                $1, $2, $3,
                1, $4, $5,
                $6, $7, $8, $9,
                $10, $11, $12,
                $13, $13, NOW(), NOW()
              )
              ON CONFLICT (user_id) DO UPDATE SET
                display_name = COALESCE(user_profiles.display_name, EXCLUDED.display_name),
                avatar = COALESCE(user_profiles.avatar, EXCLUDED.avatar),
                total_games = user_profiles.total_games + 1,
                total_wins = user_profiles.total_wins + $4,
                total_losses = user_profiles.total_losses + $5,
                bot_games = user_profiles.bot_games + $6,
                bot_wins = user_profiles.bot_wins + $7,
                human_games = user_profiles.human_games + $8,
                human_wins = user_profiles.human_wins + $9,
                total_rolls = user_profiles.total_rolls + $10,
                total_shortcuts = user_profiles.total_shortcuts + $11,
                total_hazards = user_profiles.total_hazards + $12,
                total_score = user_profiles.total_score + $13,
                best_score = GREATEST(user_profiles.best_score, $13),
                last_played_at = NOW(),
                updated_at = NOW()
              RETURNING *
            `,
            [
              fp.user_id,
              fp.display_name,
              fp.avatar,
              playerWon ? 1 : 0,
              playerWon ? 0 : 1,
              hasBot ? 1 : 0,
              hasBot && playerWon ? 1 : 0,
              hasBot ? 0 : 1,
              !hasBot && playerWon ? 1 : 0,
              fp.rolls,
              fp.shortcuts_taken,
              fp.hazards_hit,
              score,
            ]
          );
          const prof = profRes.rows[0];
          const nextAch = evaluateAchievements({
            existing: prof.achievements || [],
            didWin: playerWon,
            rolls: fp.rolls,
            score,
            totalGames: prof.total_games,
            totalWins: prof.total_wins,
            botWins: prof.bot_wins,
            totalShortcuts: prof.total_shortcuts,
            totalHazards: prof.total_hazards,
          });
          if (nextAch.length !== (prof.achievements || []).length) {
            await pool.query(
              'UPDATE user_profiles SET achievements = $1 WHERE user_id = $2',
              [nextAch, fp.user_id]
            );
          }
          const winRate =
            prof.total_games > 0
              ? Math.round((prof.total_wins / prof.total_games) * 100)
              : 0;

          await pool.query(
            `
              INSERT INTO game_matches (
                user_id, player_name, opponent_names, vs_bot, winner_name,
                did_win, score, rolls, shortcuts_taken, hazards_hit, board_art
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
            `,
            [
              fp.user_id,
              fp.display_name,
              opponents,
              hasBot,
              current.display_name,
              playerWon,
              score,
              fp.rolls,
              fp.shortcuts_taken,
              fp.hazards_hit,
              room.board_art,
            ]
          );

          await pool.query(
            `
              INSERT INTO leaderboard (
                user_id, display_name, avatar, total_score, best_score,
                wins, games_played, bot_wins, win_rate, total_shortcuts, updated_at
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
              ON CONFLICT (user_id) DO UPDATE SET
                display_name = COALESCE(user_profiles.display_name, EXCLUDED.display_name),
                avatar = COALESCE(user_profiles.avatar, EXCLUDED.avatar),
                total_score = EXCLUDED.total_score,
                best_score = EXCLUDED.best_score,
                wins = EXCLUDED.wins,
                games_played = EXCLUDED.games_played,
                bot_wins = EXCLUDED.bot_wins,
                win_rate = EXCLUDED.win_rate,
                total_shortcuts = EXCLUDED.total_shortcuts,
                updated_at = NOW()
            `,
            [
              fp.user_id,
              prof.display_name,
              prof.avatar,
              prof.total_score,
              prof.best_score,
              prof.total_wins,
              prof.total_games,
              prof.bot_wins,
              winRate,
              prof.total_shortcuts,
            ]
          );
        }
      }

      const updated = await fetchRoomPayload(pool, code);
      return c.json({ ...updated, event });
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : 'Failed to roll in room' },
        500
      );
    }
  });

  return rooms;
}
