import { authClient, isNeonAuthConfigured } from './auth';

// Always route through same-origin '/api' proxy (Vercel rewrite in prod, Vite proxy in dev)
const apiBaseUrl = '/api';

export interface LeaderboardEntry {
  user_id: string;
  display_name: string;
  avatar: string;
  total_score: number;
  best_score: number;
  wins: number;
  games_played: number;
  bot_wins: number;
  win_rate: number;
  total_shortcuts: number;
}

export interface UserProfile {
  user_id: string;
  display_name: string;
  email: string | null;
  avatar: string;
  total_games: number;
  total_wins: number;
  total_losses: number;
  bot_games: number;
  bot_wins: number;
  human_games: number;
  human_wins: number;
  total_rolls: number;
  total_shortcuts: number;
  total_hazards: number;
  total_score: number;
  best_score: number;
  achievements?: string[];
  last_played_at: string | null;
}

export interface MatchRecord {
  id: number;
  player_name: string;
  opponent_names: string;
  vs_bot: boolean;
  winner_name: string;
  did_win: boolean;
  score: number;
  rolls: number;
  shortcuts_taken: number;
  hazards_hit: number;
  board_art: string;
  created_at: string;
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

export async function syncUserProfile(params: {
  displayName?: string;
  email?: string;
  avatar?: string;
  forceUpdateName?: boolean;
}): Promise<UserProfile | null> {
  if (!apiBaseUrl) return null;
  const token = await getBearerToken();
  if (!token) return null;
  const res = await fetch(`${apiBaseUrl}/me/profile`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  if (!res.ok) return null;
  const json = await res.json();
  return json.profile ?? null;
}

export async function fetchLeaderboard(): Promise<{
  leaders: LeaderboardEntry[];
  recentMatches: MatchRecord[];
}> {
  if (!apiBaseUrl) return { leaders: [], recentMatches: [] };
  const res = await fetch(`${apiBaseUrl}/leaderboard`);
  if (!res.ok) throw new Error('Failed to load leaderboard');
  return res.json();
}

export async function fetchMyProfile(): Promise<{
  profile: UserProfile | null;
  matches: MatchRecord[];
}> {
  if (!apiBaseUrl) return { profile: null, matches: [] };
  const token = await getBearerToken();
  if (!token) return { profile: null, matches: [] };
  const res = await fetch(`${apiBaseUrl}/me/profile`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return { profile: null, matches: [] };
  return res.json();
}

export async function saveMatchResult(payload: {
  playerName: string;
  opponentNames: string;
  vsBot: boolean;
  winnerName: string;
  didWin: boolean;
  rolls: number;
  shortcutsTaken: number;
  hazardsHit: number;
  boardArt: string;
  avatar?: string;
}): Promise<boolean> {
  if (!apiBaseUrl) return false;
  const token = await getBearerToken();
  if (!token) return false;
  const res = await fetch(`${apiBaseUrl}/me/matches`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  return res.ok;
}
