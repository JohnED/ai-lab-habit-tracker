import type { CloudSyncStatus, LegacyImportStatus } from '../hooks/useCloudSync';
import styles from './AuthGate.module.css';

export interface AuthGateProps {
  loading: boolean;
  error: string | null;
  onSignInWithGoogle: () => void;
}

export function AuthGate({ loading, error, onSignInWithGoogle }: AuthGateProps) {
  return (
    <main className={styles.gateWrap}>
      <section className={styles.gateCard} aria-labelledby="auth-gate-heading">
        <h1 id="auth-gate-heading" className={styles.title}>
          Habit Tracker
        </h1>
        <p className={styles.subtitle}>
          {loading
            ? 'Checking your session...'
            : 'Sign in with Google to sync your habits, check-ins, and journal across devices.'}
        </p>
        {!loading && (
          <button type="button" className={styles.btnPrimary} onClick={onSignInWithGoogle}>
            Sign in with Google
          </button>
        )}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <p className={styles.note}>
          Any data already saved in this browser remains intact until you choose to import it.
        </p>
      </section>
    </main>
  );
}

export interface AccountBarProps {
  email: string | null;
  syncStatus: CloudSyncStatus;
  syncError: string | null;
  importStatus: LegacyImportStatus;
  onImportLocalData: () => void;
  onDismissImport: () => void;
  onRetrySync?: () => void;
  onSignOut: () => void;
  onSignOutAndClearLocal?: () => void;
}

const SYNC_LABELS: Record<CloudSyncStatus, string> = {
  local: 'Local only',
  syncing: 'Syncing...',
  synced: 'Synced',
  error: 'Sync issue',
};

export function AccountBar({
  email,
  syncStatus,
  syncError,
  importStatus,
  onImportLocalData,
  onDismissImport,
  onRetrySync,
  onSignOut,
  onSignOutAndClearLocal,
}: AccountBarProps) {
  return (
    <section className={styles.accountBar} aria-label="Account and sync status">
      <div className={styles.accountRow}>
        <div className={styles.accountInfo}>
          <span className={styles.statusBadge} data-testid="sync-status" aria-live="polite">
            {SYNC_LABELS[syncStatus]}
          </span>
          {email && <span>{email}</span>}
          {syncStatus === 'error' && onRetrySync && (
            <button type="button" className={styles.btnSecondary} onClick={onRetrySync}>
              Retry sync
            </button>
          )}
        </div>
        <div className={styles.importActions}>
          {onSignOutAndClearLocal && (
            <button type="button" className={styles.btnGhost} onClick={onSignOutAndClearLocal}>
              Sign out &amp; clear local cache
            </button>
          )}
          <button type="button" className={styles.btnGhost} onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </div>

      {syncError && (
        <p className={styles.error} role="alert">
          {syncError}
        </p>
      )}

      {(importStatus === 'offered' || importStatus === 'importing') && (
        <div className={styles.importBanner} role="status">
          <span>
            Existing data was found in this browser. Import it into your cloud account now?
          </span>
          <div className={styles.importActions}>
            <button
              type="button"
              className={styles.btnSecondary}
              disabled={importStatus === 'importing'}
              onClick={onImportLocalData}
            >
              {importStatus === 'importing' ? 'Importing...' : 'Import local data'}
            </button>
            <button
              type="button"
              className={styles.btnGhost}
              disabled={importStatus === 'importing'}
              onClick={onDismissImport}
            >
              Start fresh
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
