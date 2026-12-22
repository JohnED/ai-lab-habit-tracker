import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AccountBar, AuthGate } from './AuthGate';

describe('AuthGate & AccountBar', () => {
  it('renders Google sign-in button and invokes sign-in callback', async () => {
    const user = userEvent.setup();
    const onSignIn = vi.fn();
    render(<AuthGate loading={false} error={null} onSignInWithGoogle={onSignIn} />);

    expect(screen.getByText(/remains intact/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /sign in with google/i }));
    expect(onSignIn).toHaveBeenCalledTimes(1);
  });

  it('renders account sync status, import prompt, and sign-out action', async () => {
    const user = userEvent.setup();
    const onImport = vi.fn();
    const onDismiss = vi.fn();
    const onSignOut = vi.fn();

    render(
      <AccountBar
        email="owner@example.com"
        syncStatus="synced"
        syncError={null}
        importStatus="offered"
        onImportLocalData={onImport}
        onDismissImport={onDismiss}
        onSignOut={onSignOut}
      />
    );

    expect(screen.getByTestId('sync-status')).toHaveTextContent('Synced');
    expect(screen.getByText('owner@example.com')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /import local data/i }));
    expect(onImport).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /start fresh/i }));
    expect(onDismiss).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /sign out/i }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });
});
