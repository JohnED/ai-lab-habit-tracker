import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useDialogFocus } from './useDialogFocus';

function TestModal({ onClose, empty = false }: { onClose: () => void; empty?: boolean }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, onClose);
  return (
    <div ref={dialogRef} role="dialog" tabIndex={-1} aria-label="Test dialog">
      {!empty && (
        <>
          <button type="button">First</button>
          <button type="button">Last</button>
        </>
      )}
    </div>
  );
}

function Harness({ empty = false }: { empty?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open modal
      </button>
      {open && <TestModal onClose={() => setOpen(false)} empty={empty} />}
    </div>
  );
}

describe('useDialogFocus', () => {
  it('traps Tab and Shift+Tab focus, locks body scroll, closes on Escape, and restores opener focus', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const opener = screen.getByRole('button', { name: 'Open modal' });
    await user.click(opener);

    expect(document.body.style.overflow).toBe('hidden');
    const first = screen.getByRole('button', { name: 'First' });
    const last = screen.getByRole('button', { name: 'Last' });

    // Make buttons visible to jsdom's offsetParent check
    Object.defineProperty(first, 'offsetParent', { value: document.body, configurable: true });
    Object.defineProperty(last, 'offsetParent', { value: document.body, configurable: true });

    first.focus();
    expect(document.activeElement).toBe(first);

    // Shift+Tab from first wraps to last
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(document.activeElement).toBe(last);

    // Tab from last wraps to first
    await user.keyboard('{Tab}');
    expect(document.activeElement).toBe(first);

    // Escape closes and restores focus + scroll
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(opener);
  });

  it('handles dialogs with zero focusable children without crashing on Tab', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<TestModal onClose={onClose} empty={true} />);

    const dialog = screen.getByRole('dialog');
    dialog.focus();
    expect(document.activeElement).toBe(dialog);
    await user.keyboard('{Tab}');
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
