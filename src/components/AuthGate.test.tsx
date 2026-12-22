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

  it('renders loading and error states, retry sync, importing disabled buttons, and clear-local sign-out', async () => {
    const user = userEvent.setup();
    const { rerender, unmount } = render(
      <AuthGate loading={true} error={null} onSignInWithGoogle={vi.fn()} />
    );
    expect(screen.getByText(/checking your session/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /sign in with google/i })).toBeNull();

    rerender(<AuthGate loading={false} error="OAuth denied" onSignInWithGoogle={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent('OAuth denied');
    unmount();

    const onRetry = vi.fn();
    const onClearSignOut = vi.fn();
    render(
      <AccountBar
        email="owner@example.com"
        syncStatus="error"
        syncError="Sync failed"
        importStatus="importing"
        onImportLocalData={vi.fn()}
        onDismissImport={vi.fn()}
        onRetrySync={onRetry}
        onSignOut={vi.fn()}
        onSignOutAndClearLocal={onClearSignOut}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Sync failed');
    expect(screen.getByRole('button', { name: /importing/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /start fresh/i })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /retry sync/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /sign out & clear local cache/i }));
    expect(onClearSignOut).toHaveBeenCalledTimes(1);
  });
});
