import { Hono } from 'hono';

export function buildOpenApiSpec() {
  return {
    openapi: '3.0.3',
    info: {
      title: 'YALE Board Game API',
      version: '1.0.0',
      description:
        'Backend API for the YALE 33-tile adventure board game — Leaderboard, User Profiles & Achievements, Match History, and 10-Player Online Multiplayer Rooms.',
    },
    servers: [
      { url: '/api', description: 'YALE Game API (https://yale-game.vercel.app/api)' },
    ],
    tags: [
      { name: 'Authentication', description: 'Sign up, sign in (Email & Google OAuth), session, JWT token & sign out' },
      { name: 'System', description: 'Health, OpenAPI spec & service diagnostics' },
      { name: 'Leaderboard & Profile', description: 'Rankings, user profiles, achievements & match history' },
      { name: 'Rooms', description: '10-player online multiplayer rooms, turns, chat & reactions' },
    ],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Short-lived session JWT obtained from GET /auth/token after signing in',
        },
        MemberToken: {
          type: 'apiKey',
          in: 'header',
          name: 'X-Member-Token',
          description: 'Per-player room session token returned by POST /rooms or POST /rooms/{code}/join',
        },
      },
    },
    paths: {
      '/auth/sign-up/email': {
        post: {
          tags: ['Authentication'],
          summary: 'Create a new account with email and password',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['name', 'email', 'password'],
                  properties: {
                    name: { type: 'string', example: 'Cabin' },
                    email: { type: 'string', format: 'email', example: 'player@example.com' },
                    password: { type: 'string', minLength: 8, example: 'StrongPass123!' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Account created and session cookie set' },
            '400': { description: 'Validation error or email already registered' },
          },
        },
      },
      '/auth/sign-in/email': {
        post: {
          tags: ['Authentication'],
          summary: 'Sign in with email and password',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['email', 'password'],
                  properties: {
                    email: { type: 'string', format: 'email', example: 'player@example.com' },
                    password: { type: 'string', example: 'StrongPass123!' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Signed in successfully and session cookie set' },
            '401': { description: 'Invalid email or password' },
          },
        },
      },
      '/auth/sign-in/social': {
        post: {
          tags: ['Authentication'],
          summary: 'Initiate Google OAuth sign-in flow',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['provider'],
                  properties: {
                    provider: { type: 'string', enum: ['google'], example: 'google' },
                    callbackURL: { type: 'string', example: 'https://yale-game.vercel.app' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Returns OAuth redirect URL for Google consent screen' },
          },
        },
      },
      '/auth/get-session': {
        get: {
          tags: ['Authentication'],
          summary: 'Get the currently signed-in user session',
          responses: {
            '200': { description: 'Active user & session object (or null if signed out)' },
          },
        },
      },
      '/auth/token': {
        get: {
          tags: ['Authentication'],
          summary: 'Exchange active session cookie for a short-lived Bearer JWT',
          responses: {
            '200': { description: 'Returns { token } to pass in Authorization: Bearer <token>' },
            '401': { description: 'Not signed in' },
          },
        },
      },
      '/auth/sign-out': {
        post: {
          tags: ['Authentication'],
          summary: 'Sign out and invalidate the current session',
          responses: {
            '200': { description: 'Signed out cleanly' },
          },
        },
      },
      '/health': {
        get: {
          tags: ['System'],
          summary: 'API & database health check',
          responses: {
            '200': { description: 'Database connected and tables verified' },
          },
        },
      },
      '/openapi.json': {
        get: {
          tags: ['System'],
          summary: 'Download the OpenAPI 3.0.3 specification JSON',
          responses: {
            '200': { description: 'OpenAPI JSON document' },
          },
        },
      },
      '/leaderboard': {
        get: {
          tags: ['Leaderboard & Profile'],
          summary: 'Get top 25 ranked players and recent matches',
          responses: {
            '200': { description: 'Leaderboard rankings and recent matches' },
          },
        },
      },
      '/me/profile': {
        get: {
          tags: ['Leaderboard & Profile'],
          summary: 'Get signed-in user profile, achievements, and recent matches',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'User profile and match history' },
            '401': { description: 'Unauthorized' },
          },
        },
        post: {
          tags: ['Leaderboard & Profile'],
          summary: 'Sync or update signed-in user profile (display name & avatar)',
          security: [{ BearerAuth: [] }],
          requestBody: {
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    displayName: { type: 'string', example: 'Umar Saidu' },
                    email: { type: 'string', example: 'player@example.com' },
                    avatar: { type: 'string', example: '🤖' },
                    forceUpdateName: { type: 'boolean', example: true },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Profile updated across user_profiles, leaderboard, game_matches & room_players' },
            '401': { description: 'Unauthorized' },
          },
        },
      },
      '/me/matches': {
        get: {
          tags: ['Leaderboard & Profile'],
          summary: 'Get signed-in user match history',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'List of up to 25 recent matches' },
            '401': { description: 'Unauthorized' },
          },
        },
        post: {
          tags: ['Leaderboard & Profile'],
          summary: 'Record a completed local match and update profile, leaderboard & achievements',
          security: [{ BearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['playerName', 'winnerName', 'didWin', 'rolls'],
                  properties: {
                    playerName: { type: 'string', example: 'Umar' },
                    opponentNames: { type: 'string', example: 'Tunde' },
                    vsBot: { type: 'boolean', example: true },
                    winnerName: { type: 'string', example: 'Umar' },
                    didWin: { type: 'boolean', example: true },
                    rolls: { type: 'integer', example: 9 },
                    shortcutsTaken: { type: 'integer', example: 2 },
                    hazardsHit: { type: 'integer', example: 1 },
                    boardArt: { type: 'string', enum: ['vintage', 'hd'], example: 'vintage' },
                    avatar: { type: 'string', example: '🏍️' },
                  },
                },
              },
            },
          },
          responses: {
            '201': { description: 'Match recorded and leaderboard updated' },
            '401': { description: 'Unauthorized' },
          },
        },
      },
      '/rooms': {
        post: {
          tags: ['Rooms'],
          summary: 'Create a new multiplayer room (signed-in host only, up to 10 players)',
          security: [{ BearerAuth: [] }],
          requestBody: {
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    displayName: { type: 'string', example: 'Umar' },
                    avatar: { type: 'string', example: '👑' },
                    color: { type: 'string', example: '#E53935' },
                    boardArt: { type: 'string', enum: ['vintage', 'hd'], example: 'vintage' },
                    requireSixToStart: { type: 'boolean', example: false },
                    exactRollToWin: { type: 'boolean', example: false },
                  },
                },
              },
            },
          },
          responses: {
            '201': { description: 'Room created with 6-character code and host memberToken' },
            '401': { description: 'Sign in required to create a room' },
            '409': { description: 'Host is already in another active room' },
          },
        },
      },
      '/rooms/{code}': {
        get: {
          tags: ['Rooms'],
          summary: 'Get live room state, players, and recent chat messages',
          parameters: [
            { name: 'code', in: 'path', required: true, schema: { type: 'string', example: 'YALE7K' } },
          ],
          responses: {
            '200': { description: 'Room state payload' },
            '404': { description: 'Room not found' },
          },
        },
      },
      '/rooms/{code}/join': {
        post: {
          tags: ['Rooms'],
          summary: 'Join (or rejoin mid-game) a room as a Guest or Signed-in user',
          parameters: [
            { name: 'code', in: 'path', required: true, schema: { type: 'string' } },
          ],
          requestBody: {
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    displayName: { type: 'string', example: 'Guest Friend' },
                    avatar: { type: 'string', example: '🚀' },
                    color: { type: 'string', example: '#1E88E5' },
                  },
                },
              },
            },
          },
          responses: {
            '201': { description: 'Joined room and received memberToken' },
            '400': { description: 'Room full or already started' },
            '404': { description: 'Room not found' },
          },
        },
      },
      '/rooms/{code}/bots': {
        post: {
          tags: ['Rooms'],
          summary: 'Add an AI Bot to a waiting room (host only, max 10 total players)',
          security: [{ BearerAuth: [] }],
          parameters: [
            { name: 'code', in: 'path', required: true, schema: { type: 'string' } },
          ],
          responses: {
            '201': { description: 'Bot added to room' },
            '403': { description: 'Only the host can add bots' },
          },
        },
      },
      '/rooms/{code}/players/{playerId}': {
        delete: {
          tags: ['Rooms'],
          summary: 'Remove a non-host player or bot from a waiting room (host only)',
          security: [{ BearerAuth: [] }],
          parameters: [
            { name: 'code', in: 'path', required: true, schema: { type: 'string' } },
            { name: 'playerId', in: 'path', required: true, schema: { type: 'string' } },
          ],
          responses: {
            '200': { description: 'Player removed' },
            '403': { description: 'Only the host can remove players' },
          },
        },
      },
      '/rooms/{code}/start': {
        post: {
          tags: ['Rooms'],
          summary: 'Start the room match (host only, requires 2-10 players)',
          security: [{ BearerAuth: [] }],
          parameters: [
            { name: 'code', in: 'path', required: true, schema: { type: 'string' } },
          ],
          responses: {
            '200': { description: 'Match started' },
            '400': { description: 'Need at least 2 players' },
          },
        },
      },
      '/rooms/{code}/roll': {
        post: {
          tags: ['Rooms'],
          summary: 'Execute a server-authoritative dice roll for the active turn (or 30s AFK timeout)',
          security: [{ MemberToken: [] }, { BearerAuth: [] }],
          parameters: [
            { name: 'code', in: 'path', required: true, schema: { type: 'string' } },
          ],
          requestBody: {
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    autoTimeout: { type: 'boolean', example: false },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Roll resolved and updated room state returned' },
            '403': { description: 'Not your turn' },
          },
        },
      },
      '/rooms/{code}/react': {
        post: {
          tags: ['Rooms'],
          summary: 'Send a floating emoji reaction to the room',
          security: [{ MemberToken: [] }, { BearerAuth: [] }],
          parameters: [
            { name: 'code', in: 'path', required: true, schema: { type: 'string' } },
          ],
          requestBody: {
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    emoji: { type: 'string', enum: ['😂', '🔥', '😱', '👏', '💀', '🎉'], example: '🔥' },
                    id: { type: 'string', example: 'rx-1798156075-ab12' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Reaction broadcast to room' },
          },
        },
      },
      '/rooms/{code}/chat': {
        post: {
          tags: ['Rooms'],
          summary: 'Send a quick chat message in the room (max 140 chars)',
          security: [{ MemberToken: [] }, { BearerAuth: [] }],
          parameters: [
            { name: 'code', in: 'path', required: true, schema: { type: 'string' } },
          ],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['message'],
                  properties: {
                    message: { type: 'string', example: 'Watch out for Tile 32! 🐊' },
                  },
                },
              },
            },
          },
          responses: {
            '201': { description: 'Chat message saved' },
          },
        },
      },
      '/rooms/{code}/leave': {
        post: {
          tags: ['Rooms'],
          summary: 'Leave a room (non-host reserves seat to rejoin; host ends room for all)',
          security: [{ MemberToken: [] }, { BearerAuth: [] }],
          parameters: [
            { name: 'code', in: 'path', required: true, schema: { type: 'string' } },
          ],
          responses: {
            '200': { description: 'Left room cleanly' },
          },
        },
      },
      '/rooms/{code}/claim': {
        post: {
          tags: ['Rooms'],
          summary: 'Claim a finished online guest match score after signing in',
          security: [{ BearerAuth: [], MemberToken: [] }],
          parameters: [
            { name: 'code', in: 'path', required: true, schema: { type: 'string' } },
          ],
          responses: {
            '200': { description: 'Guest match score claimed and synced to leaderboard' },
            '401': { description: 'Sign in required' },
          },
        },
      },
    },
  };
}

export function createSwaggerRouter() {
  const swagger = new Hono();

  swagger.get('/openapi.json', (c) => {
    return c.json(buildOpenApiSpec());
  });

  swagger.get('/docs', (c) => {
    const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>YALE Board Game — API Swagger Docs</title>
    <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
    <style>
      body { margin: 0; background: #fff8eb; }
      .swagger-ui .topbar { background: #231810; }
    </style>
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
    <script>
      const specUrl = window.location.pathname.startsWith('/api')
        ? '/api/openapi.json'
        : '/openapi.json';
      window.ui = SwaggerUIBundle({
        url: specUrl,
        dom_id: '#swagger-ui',
        deepLinking: true,
        persistAuthorization: false,
      });
    </script>
  </body>
</html>`;
    return c.html(html);
  });

  swagger.get('/', (c) => c.redirect('/docs'));

  return swagger;
}
