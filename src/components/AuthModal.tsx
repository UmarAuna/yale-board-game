import { useState } from 'react';
import { LogIn, UserPlus, X } from 'lucide-react';
import { authClient } from '../lib/auth';

interface AuthModalProps {
  onClose: () => void;
  onSuccess: () => void;
}

export function AuthModal({ onClose, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleAuth = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      const { error: authErr } = await authClient.signIn.social({
        provider: 'google',
        callbackURL: window.location.origin,
      });
      if (authErr) {
        setError(authErr.message || 'Google sign-in failed.');
        setGoogleLoading(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
      setGoogleLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'signup') {
        const { error: signUpErr } = await authClient.signUp.email({
          email: email.trim(),
          password,
          name: name.trim() || email.split('@')[0],
        });
        if (signUpErr) {
          setError(signUpErr.message || 'Could not create account.');
          setLoading(false);
          return;
        }
      } else {
        const { error: signInErr } = await authClient.signIn.email({
          email: email.trim(),
          password,
        });
        if (signInErr) {
          setError(signInErr.message || 'Invalid email or password.');
          setLoading(false);
          return;
        }
      }
      onSuccess();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card" style={{ maxWidth: 440, position: 'relative' }}>
        <button
          type="button"
          className="btn"
          onClick={onClose}
          aria-label="Close"
          style={{ position: 'absolute', top: 14, right: 14, padding: '6px 8px', zIndex: 10 }}
        >
          <X size={16} />
        </button>

        <div className="lobby-header" style={{ marginBottom: 14 }}>
          <div className="lobby-logo" style={{ fontSize: '2.1rem', padding: '4px 18px' }}>
            🎓 YALE Account
          </div>
          <p style={{ margin: '8px 0 0', fontWeight: 700, color: '#573b26', fontSize: '0.9rem' }}>
            Sign in to save your wins &amp; climb the leaderboard!
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          disabled={googleLoading || loading}
          onClick={() => void handleGoogleAuth()}
          style={{ width: '100%', padding: '12px', fontSize: '1rem', marginBottom: 14 }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#EA4335"
              d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"
            />
            <path
              fill="#4285F4"
              d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"
            />
            <path
              fill="#FBBC05"
              d="M5.3 14.8c-.2-.8-.4-1.8-.4-2.8s.2-2 .4-2.8L1.6 6.4C.6 8.3 0 10.1 0 12s.6 3.7 1.6 5.6l3.7-2.8z"
            />
            <path
              fill="#34A853"
              d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 20.4 7.4 23 12 23z"
            />
          </svg>
          {googleLoading ? 'Redirecting to Google...' : 'Continue with Google'}
        </button>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            margin: '12px 0',
            color: '#6b5344',
            fontSize: '0.8rem',
            fontWeight: 700,
          }}
        >
          <span style={{ flex: 1, height: 1, background: '#d6c4a4' }} />
          or with email
          <span style={{ flex: 1, height: 1, background: '#d6c4a4' }} />
        </div>

        <div className="segment-row" style={{ marginBottom: 12 }}>
          <button
            type="button"
            className={`btn segment-btn ${mode === 'signin' ? 'btn-primary' : ''}`}
            onClick={() => {
              setMode('signin');
              setError(null);
            }}
          >
            <LogIn size={15} /> Sign In
          </button>
          <button
            type="button"
            className={`btn segment-btn ${mode === 'signup' ? 'btn-primary' : ''}`}
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
          >
            <UserPlus size={15} /> Sign Up
          </button>
        </div>

        <form onSubmit={(e) => void handleEmailSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {mode === 'signup' && (
            <input
              type="text"
              className="text-input"
              placeholder="Display Name (e.g. Cabin)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          )}
          <input
            type="email"
            className="text-input"
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            type="password"
            className="text-input"
            placeholder="Password (min 8 characters)"
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          {error && (
            <div
              style={{
                padding: '8px 12px',
                borderRadius: 10,
                background: '#fee2e2',
                border: '2px solid #dc2626',
                color: '#7f1d1d',
                fontSize: '0.84rem',
                fontWeight: 700,
              }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            className="btn"
            disabled={loading || googleLoading}
            style={{ width: '100%', padding: '11px', marginTop: 4 }}
          >
            {loading
              ? 'Please wait...'
              : mode === 'signup'
                ? 'Create Account'
                : 'Sign In with Email'}
          </button>
        </form>
      </div>
    </div>
  );
}
