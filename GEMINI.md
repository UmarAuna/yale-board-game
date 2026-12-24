# Project Rules

## Cleanup Test Users & Test Data
- Whenever you create test users (e.g., via Neon Auth or any auth provider) or seed test records during testing or end-to-end verification, you **MUST** delete all created test users and associated test rows before finishing.
- Verify that the auth user store and application tables contain zero leftover test accounts/rows after cleanup.
