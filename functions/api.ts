import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { Pool } from 'pg';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { attachDatabasePool } from '@neon/functions';
import { createRoomsRouter } from './rooms';
import { createSwaggerRouter } from './swagger';

const databaseUrl = process.env.DATABASE_URL;
const authBaseUrl = process.env.NEON_AUTH_BASE_URL;
const jwksUrl = process.env.NEON_AUTH_JWKS_URL;

const pool = new Pool({
  connectionString: databaseUrl,
  max: 5,
});
attachDatabasePool(pool);

const jwks = jwksUrl ? createRemoteJWKSet(new URL(jwksUrl)) : null;

let schemaReadyPromise: Promise<void> | null = null;
function ensureSchema(): Promise<void> {
  if (!schemaReadyPromise) {
    schemaReadyPromise = pool
      .query(`
        CREATE TABLE IF NOT EXISTS user_profiles (
          user_id TEXT PRIMARY KEY,
          display_name TEXT NOT NULL,
          email TEXT,
          avatar TEXT NOT NULL DEFAULT '🏍️',
          total_games INTEGER NOT NULL DEFAULT 0,
          total_wins INTEGER NOT NULL DEFAULT 0,
          total_losses INTEGER NOT NULL DEFAULT 0,
          bot_games INTEGER NOT NULL DEFAULT 0,
          bot_wins INTEGER NOT NULL DEFAULT 0,
          human_games INTEGER NOT NULL DEFAULT 0,
          human_wins INTEGER NOT NULL DEFAULT 0,
          total_rolls INTEGER NOT NULL DEFAULT 0,
          total_shortcuts INTEGER NOT NULL DEFAULT 0,
          total_hazards INTEGER NOT NULL DEFAULT 0,
          total_score INTEGER NOT NULL DEFAULT 0,
          best_score INTEGER NOT NULL DEFAULT 0,
          achievements TEXT[] NOT NULL DEFAULT '{}',
          last_played_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        ALTER TABLE user_profiles
          ADD COLUMN IF NOT EXISTS achievements TEXT[] NOT NULL DEFAULT '{}';

        CREATE TABLE IF NOT EXISTS leaderboard (
          user_id TEXT PRIMARY KEY REFERENCES user_profiles(user_id) ON DELETE CASCADE,
          display_name TEXT NOT NULL,
          avatar TEXT NOT NULL DEFAULT '🏍️',
          total_score INTEGER NOT NULL DEFAULT 0,
          best_score INTEGER NOT NULL DEFAULT 0,
          wins INTEGER NOT NULL DEFAULT 0,
          games_played INTEGER NOT NULL DEFAULT 0,
          bot_wins INTEGER NOT NULL DEFAULT 0,
          win_rate INTEGER NOT NULL DEFAULT 0,
          total_shortcuts INTEGER NOT NULL DEFAULT 0,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_leaderboard_rank
          ON leaderboard (total_score DESC, wins DESC, games_played DESC);

        CREATE TABLE IF NOT EXISTS game_matches (
          id BIGSERIAL PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES user_profiles(user_id) ON DELETE CASCADE,
          player_name TEXT NOT NULL,
          opponent_names TEXT NOT NULL DEFAULT '',
          vs_bot BOOLEAN NOT NULL DEFAULT TRUE,
          winner_name TEXT NOT NULL,
          did_win BOOLEAN NOT NULL DEFAULT FALSE,
          score INTEGER NOT NULL DEFAULT 0,
          rolls INTEGER NOT NULL DEFAULT 0,
          shortcuts_taken INTEGER NOT NULL DEFAULT 0,
          hazards_hit INTEGER NOT NULL DEFAULT 0,
          board_art TEXT NOT NULL DEFAULT 'vintage',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_game_matches_user_id
          ON game_matches (user_id, created_at DESC);

        CREATE TABLE IF NOT EXISTS game_rooms (
          code TEXT PRIMARY KEY,
          host_user_id TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'waiting',
          board_art TEXT NOT NULL DEFAULT 'vintage',
          require_six_to_start BOOLEAN NOT NULL DEFAULT FALSE,
          exact_roll_to_win BOOLEAN NOT NULL DEFAULT FALSE,
          current_player_index INTEGER NOT NULL DEFAULT 0,
          last_roll INTEGER,
          last_event_json JSONB,
          winner_player_id TEXT,
          turn_number INTEGER NOT NULL DEFAULT 1,
          turn_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          last_reaction_json JSONB,
          version INTEGER NOT NULL DEFAULT 1,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        ALTER TABLE game_rooms
          ADD COLUMN IF NOT EXISTS turn_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
        ALTER TABLE game_rooms
          ADD COLUMN IF NOT EXISTS last_reaction_json JSONB;

        CREATE TABLE IF NOT EXISTS room_players (
          id TEXT PRIMARY KEY,
          room_code TEXT NOT NULL REFERENCES game_rooms(code) ON DELETE CASCADE,
          seat_index INTEGER NOT NULL,
          user_id TEXT,
          member_token TEXT,
          display_name TEXT NOT NULL,
          color TEXT NOT NULL,
          accent TEXT NOT NULL,
          avatar TEXT NOT NULL DEFAULT '🏍️',
          is_bot BOOLEAN NOT NULL DEFAULT FALSE,
          is_host BOOLEAN NOT NULL DEFAULT FALSE,
          has_left BOOLEAN NOT NULL DEFAULT FALSE,
          position INTEGER NOT NULL DEFAULT 1,
          skip_next_turn BOOLEAN NOT NULL DEFAULT FALSE,
          trapped_at_roadblock BOOLEAN NOT NULL DEFAULT FALSE,
          rolls INTEGER NOT NULL DEFAULT 0,
          shortcuts_taken INTEGER NOT NULL DEFAULT 0,
          hazards_hit INTEGER NOT NULL DEFAULT 0,
          turns_missed INTEGER NOT NULL DEFAULT 0,
          joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        ALTER TABLE room_players
          ADD COLUMN IF NOT EXISTS has_left BOOLEAN NOT NULL DEFAULT FALSE;

        CREATE INDEX IF NOT EXISTS idx_room_players_code
          ON room_players (room_code, seat_index ASC);

        CREATE TABLE IF NOT EXISTS room_messages (
          id BIGSERIAL PRIMARY KEY,
          room_code TEXT NOT NULL REFERENCES game_rooms(code) ON DELETE CASCADE,
          player_id TEXT NOT NULL,
          player_name TEXT NOT NULL,
          player_color TEXT NOT NULL DEFAULT '#D97706',
          message TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_room_messages_code
          ON room_messages (room_code, id DESC);
      `)
      .then(() => undefined)
      .catch((err) => {
        schemaReadyPromise = null;
        throw err;
      });
  }
  return schemaReadyPromise;
}

interface VerifiedUser {
  id: string;
  email?: string;
  name?: string;
}

async function verifyBearerToken(
  authHeader: string | undefined
): Promise<VerifiedUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ') || !jwks) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  try {
    const issuer = authBaseUrl ? new URL(authBaseUrl).origin : undefined;
    const { payload } = await jwtVerify(
      token,
      jwks,
      issuer ? { issuer } : undefined
    );
    const sub = typeof payload.sub === 'string' ? payload.sub : null;
    if (!sub) return null;
    return {
      id: sub,
      email: typeof payload.email === 'string' ? payload.email : undefined,
      name: typeof payload.name === 'string' ? payload.name : undefined,
    };
  } catch {
    return null;
  }
}

function computeMatchScore(params: {
  didWin: boolean;
  rolls: number;
  shortcutsTaken: number;
  hazardsHit: number;
}): number {
  const base = params.didWin ? 100 : 25;
  const shortcutBonus = params.shortcutsTaken * 15;
  const speedBonus = params.didWin ? Math.max(0, 60 - params.rolls * 2) : 0;
  const resilienceBonus = params.hazardsHit * 5;
  return base + shortcutBonus + speedBonus + resilienceBonus;
}

function evaluateAchievements(params: {
  existing: string[];
  didWin: boolean;
  rolls: number;
  score: number;
  totalGames: number;
  totalWins: number;
  botWins: number;
  totalShortcuts: number;
  totalHazards: number;
}): string[] {
  const unlocked = new Set<string>(params.existing || []);
  if (params.totalWins >= 1) unlocked.add('first_win');
  if (params.didWin && params.rolls > 0 && params.rolls <= 10) unlocked.add('speedrunner');
  if (params.totalShortcuts >= 5) unlocked.add('shortcut_master');
  if (params.totalHazards >= 5) unlocked.add('survivor');
  if (params.botWins >= 3) unlocked.add('bot_slayer');
  if (params.score >= 150) unlocked.add('high_scorer');
  if (params.totalGames >= 5) unlocked.add('veteran');
  return Array.from(unlocked);
}

const ALLOWED_ORIGINS = new Set([
  'https://yale-game.vercel.app',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
]);

// Lightweight per-IP rate limiter for write endpoints (60 writes / minute)
const rateBucket = new Map<string, { count: number; resetAt: number }>();

const app = new Hono();

// Security headers & server fingerprint removal
app.use('*', async (c, next) => {
  await next();
  c.res.headers.delete('X-Powered-By');
  c.res.headers.delete('Server');
  c.header('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (c.req.path.startsWith('/me') || c.req.path.startsWith('/auth')) {
    c.header('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  }
});

// Strict origin allowlist CORS (no wildcard '*')
app.use(
  '*',
  cors({
    origin: (origin) => {
      if (!origin) return 'https://yale-game.vercel.app';
      return ALLOWED_ORIGINS.has(origin) ? origin : '';
    },
    allowMethods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', 'X-Member-Token'],
    credentials: true,
    maxAge: 86400,
  })
);

// Rate limiting on mutating requests
app.use('*', async (c, next) => {
  if (c.req.method === 'POST' || c.req.method === 'DELETE') {
    const ip =
      c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
      c.req.header('x-real-ip') ||
      'unknown';
    const now = Date.now();
    const entry = rateBucket.get(ip);
    if (!entry || now > entry.resetAt) {
      rateBucket.set(ip, { count: 1, resetAt: now + 60_000 });
    } else if (entry.count >= 90) {
      return c.json({ error: 'Too many requests. Please slow down.' }, 429);
    } else {
      entry.count += 1;
    }
  }
  await next();
});

app.route('/', createSwaggerRouter());

// Proxy Auth endpoints (/api/auth/*) so Swagger & API clients can call Sign Up, Sign In, Google OAuth, Session, Token & Sign Out through the Vercel domain
app.all('/auth/*', async (c) => {
  if (!authBaseUrl) {
    return c.json({ error: 'Authentication service is not configured.' }, 503);
  }
  const subPath = c.req.path.replace(/^\/auth/, '');
  const reqUrl = new URL(c.req.url);
  const targetUrl = `${authBaseUrl.replace(/\/+$/, '')}${subPath}${reqUrl.search}`;

  const forwardHeaders = new Headers();
  const contentType = c.req.header('content-type');
  if (contentType) forwardHeaders.set('content-type', contentType);
  const cookie = c.req.header('cookie');
  if (cookie) forwardHeaders.set('cookie', cookie);
  const authHeader = c.req.header('authorization');
  if (authHeader) forwardHeaders.set('authorization', authHeader);
  const reqOrigin = c.req.header('origin');
  forwardHeaders.set(
    'origin',
    reqOrigin && ALLOWED_ORIGINS.has(reqOrigin)
      ? reqOrigin
      : 'https://yale-game.vercel.app'
  );

  const method = c.req.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';
  const bodyBuffer = hasBody ? await c.req.arrayBuffer() : undefined;

  try {
    const upstream = await fetch(targetUrl, {
      method,
      headers: forwardHeaders,
      body: hasBody && bodyBuffer && bodyBuffer.byteLength > 0 ? bodyBuffer : undefined,
      redirect: 'manual',
    });

    const respHeaders = new Headers();
    const upstreamContentType = upstream.headers.get('content-type');
    if (upstreamContentType) respHeaders.set('content-type', upstreamContentType);
    const location = upstream.headers.get('location');
    if (location) respHeaders.set('location', location);
    respHeaders.set('cache-control', 'no-store, no-cache, must-revalidate, private');

    const setCookies =
      typeof (upstream.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie === 'function'
        ? (upstream.headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
        : upstream.headers.get('set-cookie')
          ? [upstream.headers.get('set-cookie') as string]
          : [];
    for (const sc of setCookies) {
      respHeaders.append('set-cookie', sc.replace(/;\s*Domain=[^;]+/gi, ''));
    }

    const respBody = await upstream.arrayBuffer();
    return new Response(respBody, {
      status: upstream.status,
      headers: respHeaders,
    });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : 'Auth proxy error' },
      502
    );
  }
});

app.route(
  '/rooms',
  createRoomsRouter({
    pool,
    ensureSchema,
    verifyBearerToken,
    computeMatchScore,
    evaluateAchievements,
  })
);

app.get('/health', async (c) => {
  try {
    await ensureSchema();
    const result = await pool.query('SELECT NOW() AS server_time');
    return c.json({
      ok: true,
      service: 'yale-game-api',
      db: 'connected',
      tables: [
        'user_profiles',
        'leaderboard',
        'game_matches',
        'game_rooms',
        'room_players',
      ],
      serverTime: result.rows[0]?.server_time,
    });
  } catch (err) {
    return c.json(
      { ok: false, error: err instanceof Error ? err.message : 'Database error' },
      500
    );
  }
});

app.get('/leaderboard', async (c) => {
  try {
    await ensureSchema();
    const [leaders, recent] = await Promise.all([
      pool.query(`
        SELECT
          lb.user_id,
          COALESCE(up.display_name, lb.display_name) AS display_name,
          COALESCE(up.avatar, lb.avatar) AS avatar,
          lb.total_score,
          lb.best_score,
          lb.wins,
          lb.games_played,
          lb.bot_wins,
          lb.win_rate,
          lb.total_shortcuts,
          lb.updated_at
        FROM leaderboard lb
        LEFT JOIN user_profiles up ON up.user_id = lb.user_id
        ORDER BY lb.total_score DESC, lb.wins DESC, lb.games_played DESC
        LIMIT 25
      `),
      pool.query(`
        SELECT id, player_name, opponent_names, vs_bot, winner_name, did_win, score, rolls, shortcuts_taken, hazards_hit, board_art, created_at
        FROM game_matches
        ORDER BY created_at DESC
        LIMIT 15
      `),
    ]);

    return c.json({
      leaders: leaders.rows,
      recentMatches: recent.rows,
    });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : 'Failed to load leaderboard' },
      500
    );
  }
});

app.post('/me/profile', async (c) => {
  const user = await verifyBearerToken(c.req.header('Authorization'));
  if (!user) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  try {
    await ensureSchema();
    const body = await c.req
      .json<{
        displayName?: string;
        email?: string;
        avatar?: string;
        forceUpdateName?: boolean;
      }>()
      .catch(
        () =>
          ({} as {
            displayName?: string;
            email?: string;
            avatar?: string;
            forceUpdateName?: boolean;
          })
      );

    const displayName = (
      body.displayName ||
      user.name ||
      user.email?.split('@')[0] ||
      'Player'
    ).slice(0, 40);
    const email = body.email || user.email || null;
    const incomingAvatar = body.avatar ? body.avatar.slice(0, 8) : null;
    const forceUpdateName = Boolean(body.forceUpdateName);

    const { rows } = await pool.query(
      `
        INSERT INTO user_profiles (user_id, display_name, email, avatar)
        VALUES ($1, $2, $3, COALESCE($4, '🏍️'))
        ON CONFLICT (user_id) DO UPDATE SET
          display_name = CASE WHEN $5 THEN EXCLUDED.display_name ELSE user_profiles.display_name END,
          email = COALESCE(EXCLUDED.email, user_profiles.email),
          avatar = COALESCE($4, user_profiles.avatar),
          updated_at = NOW()
        RETURNING *
      `,
      [user.id, displayName, email, incomingAvatar, forceUpdateName]
    );

    const savedProfile = rows[0];
    if (incomingAvatar || forceUpdateName) {
      await Promise.all([
        pool.query(
          'UPDATE leaderboard SET avatar = $1, display_name = $2, updated_at = NOW() WHERE user_id = $3',
          [savedProfile.avatar, savedProfile.display_name, user.id]
        ),
        pool.query(
          'UPDATE game_matches SET player_name = $1 WHERE user_id = $2',
          [savedProfile.display_name, user.id]
        ),
        pool.query(
          'UPDATE room_players SET display_name = $1, avatar = $2 WHERE user_id = $3',
          [savedProfile.display_name, savedProfile.avatar, user.id]
        ),
      ]);
    }

    return c.json({ profile: savedProfile });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : 'Failed to sync profile' },
      500
    );
  }
});

app.get('/me/profile', async (c) => {
  const user = await verifyBearerToken(c.req.header('Authorization'));
  if (!user) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  try {
    await ensureSchema();
    const [profileRes, matchesRes] = await Promise.all([
      pool.query('SELECT * FROM user_profiles WHERE user_id = $1', [user.id]),
      pool.query(
        `
          SELECT id, player_name, opponent_names, vs_bot, winner_name, did_win, score, rolls, shortcuts_taken, hazards_hit, board_art, created_at
          FROM game_matches
          WHERE user_id = $1
          ORDER BY created_at DESC
          LIMIT 25
        `,
        [user.id]
      ),
    ]);

    return c.json({
      profile: profileRes.rows[0] ?? null,
      matches: matchesRes.rows,
    });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : 'Failed to load profile' },
      500
    );
  }
});

app.get('/me/matches', async (c) => {
  const user = await verifyBearerToken(c.req.header('Authorization'));
  if (!user) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  try {
    await ensureSchema();
    const { rows } = await pool.query(
      `
        SELECT id, player_name, opponent_names, vs_bot, winner_name, did_win, score, rolls, shortcuts_taken, hazards_hit, board_art, created_at
        FROM game_matches
        WHERE user_id = $1
        ORDER BY created_at DESC
        LIMIT 25
      `,
      [user.id]
    );
    return c.json({ user, matches: rows });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : 'Failed to load user matches' },
      500
    );
  }
});

app.post('/me/matches', async (c) => {
  const user = await verifyBearerToken(c.req.header('Authorization'));
  if (!user) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  try {
    await ensureSchema();
    const body = await c.req.json<{
      playerName: string;
      opponentNames?: string;
      vsBot?: boolean;
      winnerName: string;
      didWin: boolean;
      rolls: number;
      shortcutsTaken: number;
      hazardsHit: number;
      boardArt: string;
      avatar?: string;
    }>();

    const playerName = (body.playerName || user.name || 'Player').slice(0, 40);
    const opponentNames = (body.opponentNames || '').slice(0, 120);
    const vsBot = body.vsBot !== undefined ? Boolean(body.vsBot) : true;
    const winnerName = (body.winnerName || 'Winner').slice(0, 40);
    const didWin = Boolean(body.didWin);
    const rolls = Math.max(0, Number(body.rolls) || 0);
    const shortcutsTaken = Math.max(0, Number(body.shortcutsTaken) || 0);
    const hazardsHit = Math.max(0, Number(body.hazardsHit) || 0);
    const boardArt = body.boardArt === 'hd' ? 'hd' : 'vintage';
    const avatar = (body.avatar || '🏍️').slice(0, 8);
    const score = computeMatchScore({ didWin, rolls, shortcutsTaken, hazardsHit });

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // 1. Ensure & update user_profiles
      const profileRes = await client.query(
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
          playerName,
          user.email ?? null,
          avatar,
          didWin ? 1 : 0,
          didWin ? 0 : 1,
          vsBot ? 1 : 0,
          vsBot && didWin ? 1 : 0,
          vsBot ? 0 : 1,
          !vsBot && didWin ? 1 : 0,
          rolls,
          shortcutsTaken,
          hazardsHit,
          score,
        ]
      );

      const profile = profileRes.rows[0];
      const nextAchievements = evaluateAchievements({
        existing: profile.achievements || [],
        didWin,
        rolls,
        score,
        totalGames: profile.total_games,
        totalWins: profile.total_wins,
        botWins: profile.bot_wins,
        totalShortcuts: profile.total_shortcuts,
        totalHazards: profile.total_hazards,
      });
      if (nextAchievements.length !== (profile.achievements || []).length) {
        await client.query(
          'UPDATE user_profiles SET achievements = $1 WHERE user_id = $2',
          [nextAchievements, user.id]
        );
        profile.achievements = nextAchievements;
      }
      const winRate =
        profile.total_games > 0
          ? Math.round((profile.total_wins / profile.total_games) * 100)
          : 0;

      // 2. Insert individual game match record
      const matchRes = await client.query(
        `
          INSERT INTO game_matches (
            user_id, player_name, opponent_names, vs_bot, winner_name,
            did_win, score, rolls, shortcuts_taken, hazards_hit, board_art
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
          RETURNING *
        `,
        [
          user.id,
          playerName,
          opponentNames,
          vsBot,
          winnerName,
          didWin,
          score,
          rolls,
          shortcutsTaken,
          hazardsHit,
          boardArt,
        ]
      );

      // 3. Upsert dedicated leaderboard table
      const lbRes = await client.query(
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
          RETURNING *
        `,
        [
          user.id,
          profile.display_name,
          profile.avatar,
          profile.total_score,
          profile.best_score,
          profile.total_wins,
          profile.total_games,
          profile.bot_wins,
          winRate,
          profile.total_shortcuts,
        ]
      );

      await client.query('COMMIT');

      return c.json(
        {
          match: matchRes.rows[0],
          profile,
          leaderboardEntry: lbRes.rows[0],
        },
        201
      );
    } catch (txErr) {
      await client.query('ROLLBACK');
      throw txErr;
    } finally {
      client.release();
    }
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : 'Failed to save match' },
      500
    );
  }
});

export default app;
