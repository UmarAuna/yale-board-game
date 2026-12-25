import { authClient, isNeonAuthConfigured } from './auth';
import type { BoardArtStyle, SpecialTileKind } from '../game/types';

// Always route through same-origin '/api' proxy (Vercel rewrite in prod, Vite proxy in dev)
const apiBaseUrl = '/api';

export interface RoomEventPayload {
  seq: number;
  playerId: string;
  playerName: string;
  roll: number | null;
  stepPath: number[];
  jumpToTile?: number;
  triggeredKind?: SpecialTileKind;
  triggeredTitle?: string;
  triggeredDesc?: string;
  finalTile: number;
  didWin?: boolean;
  skipped?: boolean;
  left?: boolean;
  rejoined?: boolean;
  hostEnded?: boolean;
  summary: string;
  tone: 'neutral' | 'positive' | 'negative' | 'win';
}

export interface RoomReactionPayload {
  id: string;
  playerId: string;
  playerName: string;
  emoji: string;
  sentAt: number;
}

export interface RoomRecord {
  code: string;
  host_user_id: string;
  status: 'waiting' | 'playing' | 'finished' | 'ended';
  board_art: BoardArtStyle;
  require_six_to_start: boolean;
  exact_roll_to_win: boolean;
  current_player_index: number;
  last_roll: number | null;
  last_event_json: RoomEventPayload | null;
  last_reaction_json?: RoomReactionPayload | null;
  winner_player_id: string | null;
  turn_number: number;
  turn_started_at?: string | null;
  version: number;
}

export interface RoomPlayerRecord {
  id: string;
  room_code: string;
  seat_index: number;
  user_id: string | null;
  display_name: string;
  color: string;
  accent: string;
  avatar: string;
  is_bot: boolean;
  is_host: boolean;
  has_left?: boolean;
  position: number;
  skip_next_turn: boolean;
  trapped_at_roadblock: boolean;
  rolls: number;
  shortcuts_taken: number;
  hazards_hit: number;
  turns_missed: number;
}

export interface RoomChatMessage {
  id: number;
  player_id: string;
  player_name: string;
  player_color: string;
  message: string;
  created_at: string;
}

export interface RoomStatePayload {
  room: RoomRecord;
  players: RoomPlayerRecord[];
  messages?: RoomChatMessage[];
  playerId?: string;
  memberToken?: string;
  event?: RoomEventPayload;
}

export interface StoredRoomSession {
  code: string;
  playerId: string;
  memberToken: string;
  isHost: boolean;
}

const ROOM_SESSION_KEY = 'yale_active_room_session';

export function loadStoredRoomSession(): StoredRoomSession | null {
  try {
    const raw = window.localStorage.getItem(ROOM_SESSION_KEY);
    return raw ? (JSON.parse(raw) as StoredRoomSession) : null;
  } catch {
    return null;
  }
}

export function saveStoredRoomSession(session: StoredRoomSession | null) {
  try {
    if (!session) {
      window.localStorage.removeItem(ROOM_SESSION_KEY);
    } else {
      window.localStorage.setItem(ROOM_SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage errors
  }
}

async function getBearerToken(): Promise<string | null> {
  if (!isNeonAuthConfigured) return null;
  try {
    const { data, error } = await authClient.token();
    if (error || !data?.token) return null;
    return data.token;
  } catch {
    return null;
  }
}

async function parseJsonOrThrow(res: Response) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function createRoom(params: {
  displayName: string;
  avatar: string;
  color: string;
  accent: string;
  boardArt: BoardArtStyle;
  requireSixToStart: boolean;
  exactRollToWin: boolean;
}): Promise<RoomStatePayload> {
  const token = await getBearerToken();
  if (!token) throw new Error('Please sign in to create a room.');
  const res = await fetch(`${apiBaseUrl}/rooms`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow(res);
}

export async function getRoom(code: string): Promise<RoomStatePayload> {
  const res = await fetch(`${apiBaseUrl}/rooms/${encodeURIComponent(code.toUpperCase())}`);
  return parseJsonOrThrow(res);
}

export async function joinRoom(
  code: string,
  params: { displayName: string; avatar: string; color: string }
): Promise<RoomStatePayload> {
  const token = await getBearerToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(
    `${apiBaseUrl}/rooms/${encodeURIComponent(code.toUpperCase())}/join`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    }
  );
  return parseJsonOrThrow(res);
}

export async function addRoomBot(code: string): Promise<RoomStatePayload> {
  const token = await getBearerToken();
  if (!token) throw new Error('Sign in required.');
  const res = await fetch(
    `${apiBaseUrl}/rooms/${encodeURIComponent(code.toUpperCase())}/bots`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  return parseJsonOrThrow(res);
}

export async function removeRoomPlayer(
  code: string,
  playerId: string
): Promise<RoomStatePayload> {
  const token = await getBearerToken();
  if (!token) throw new Error('Sign in required.');
  const res = await fetch(
    `${apiBaseUrl}/rooms/${encodeURIComponent(code.toUpperCase())}/players/${encodeURIComponent(playerId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  return parseJsonOrThrow(res);
}

export async function startRoomGame(code: string): Promise<RoomStatePayload> {
  const token = await getBearerToken();
  if (!token) throw new Error('Sign in required.');
  const res = await fetch(
    `${apiBaseUrl}/rooms/${encodeURIComponent(code.toUpperCase())}/start`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  return parseJsonOrThrow(res);
}

export async function rollInRoom(
  code: string,
  memberToken: string,
  autoTimeout = false
): Promise<RoomStatePayload> {
  const token = await getBearerToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Member-Token': memberToken,
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(
    `${apiBaseUrl}/rooms/${encodeURIComponent(code.toUpperCase())}/roll`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ autoTimeout }),
    }
  );
  return parseJsonOrThrow(res);
}

export async function sendRoomReaction(
  code: string,
  memberToken: string,
  emoji: string,
  id: string
): Promise<void> {
  const token = await getBearerToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Member-Token': memberToken,
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  await fetch(
    `${apiBaseUrl}/rooms/${encodeURIComponent(code.toUpperCase())}/react`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ emoji, id }),
    }
  ).catch(() => undefined);
}

export async function sendRoomChat(
  code: string,
  memberToken: string,
  message: string
): Promise<RoomChatMessage | null> {
  const token = await getBearerToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Member-Token': memberToken,
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(
    `${apiBaseUrl}/rooms/${encodeURIComponent(code.toUpperCase())}/chat`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ message }),
    }
  );
  if (!res.ok) return null;
  const json = await res.json();
  return json.chatMessage ?? null;
}

export async function claimOnlineRoomScore(
  code: string,
  memberToken: string
): Promise<boolean> {
  const token = await getBearerToken();
  if (!token) return false;
  const res = await fetch(
    `${apiBaseUrl}/rooms/${encodeURIComponent(code.toUpperCase())}/claim`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Member-Token': memberToken,
      },
    }
  );
  return res.ok;
}

export async function leaveRoomOnServer(
  code: string,
  memberToken: string
): Promise<void> {
  const token = await getBearerToken();
  const headers: Record<string, string> = {
    'X-Member-Token': memberToken,
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  await fetch(
    `${apiBaseUrl}/rooms/${encodeURIComponent(code.toUpperCase())}/leave`,
    {
      method: 'POST',
      headers,
    }
  ).catch(() => undefined);
}
