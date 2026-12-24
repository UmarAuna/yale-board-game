import { createAuthClient } from '@neon/auth';
import { BetterAuthReactAdapter } from '@neon/auth/react/adapters';

const neonAuthUrl = import.meta.env.VITE_NEON_AUTH_URL as string | undefined;

export const isNeonAuthConfigured = Boolean(neonAuthUrl);

export const authClient = createAuthClient(
  neonAuthUrl || 'https://placeholder.invalid/auth',
  {
    adapter: BetterAuthReactAdapter(),
  }
);
