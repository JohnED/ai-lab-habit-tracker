import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import {
  addPainMedication,
  archivePainMedication,
  createEmptyMigraineState,
  deleteMedicationIntake,
  deletePainMedication,
  logMedicationIntake,
  restorePainMedication,
  SEEDED_SUMATRIPTAN_ID,
  updateCodeineAlertSettings,
  updateMedicationIntake,
  updatePainMedication,
  type DateKey,
  type MigraineState,
} from '../domain/habits';
import { PainMedicationSection } from './PainMedicationSection';

const TODAY: DateKey = '2026-12-24';

function Harness({
  initial = createEmptyMigraineState(),
  date = TODAY,
}: {
  initial?: MigraineState;
  date?: DateKey;
}) {
  const [state, setState] = useState<MigraineState>(initial);
  return (
    <PainMedicationSection
      migraineState={state}
      date={date}
      today={TODAY}
      onAddMedication={(input) => {
        const next = addPainMedication(state, input);
        if (next.result.ok) setState(next.state);
        return next.result;
      }}
      onUpdateMedication={(id, input) => {
        const next = updatePainMedication(state, id, input);
        if (next.result.ok) setState(next.state);
        return next.result;
      }}
      onArchiveMedication={(id) => setState(archivePainMedication(state, id))}
      onRestoreMedication={(id) => setState(restorePainMedication(state, id))}
      onDeleteMedication={(id) => setState(deletePainMedication(state, id))}
      onLogIntake={(input) => {
        const next = logMedicationIntake(state, input, TODAY);
        if (next.result.ok) setState(next.state);
        return next.result;
      }}
      onUpdateIntake={(id, input) => {
        const next = updateMedicationIntake(state, id, input);
        if (next.result.ok) setState(next.state);
        return next.result;
      }}
      onDeleteIntake={(id) => setState(deleteMedicationIntake(state, id))}
      onUpdateCodeineAlert={(patch) => {
        const next = updateCodeineAlertSettings(state, patch);
        if (next.result.ok) setState(next.state);
        return next.result;
      }}
    />
  );
}

describe('PainMedicationSection', () => {
  it('renders the seeded catalog, combination-analgesic guidance, and logs overlapping medications non-blockingly', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    expect(screen.getByTestId('combination-analgesic-note')).toHaveTextContent(
      /combination analgesics/i
    );
    const select = screen.getByLabelText('Medication');
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent)
    ).toEqual([
      'Paracetamol 500mg',
      'Co-codamol 30mg/500mg',
      'Ibuprofen 200mg',
      'Ibuprofen 200mg & Codeine 12.8mg',
      'Sumatriptan',
    ]);

    await user.click(screen.getByRole('button', { name: /log medication/i }));
    await user.selectOptions(select, 'med-cocodamol-30-500');
    await user.click(screen.getByRole('button', { name: /log medication/i }));

    expect(screen.getByTestId('ingredient-overlap-paracetamol')).toHaveTextContent(
      /Paracetamol 500mg/i
    );
    expect(screen.getByTestId('rolling-med-days-badge')).toHaveTextContent(
      '1 / 30 medication days'
    );

    // Delete Co-codamol intake -> overlap notice clears immediately
    const deleteButtons = screen.getAllByRole('button', { name: /^delete$/i });
    await user.click(deleteButtons[1]);
    expect(screen.queryByTestId('ingredient-overlap-paracetamol')).not.toBeInTheDocument();
  });

  it('shows codeine 3-day consecutive warning across mixed products and allows saving a prescriber plan note', async () => {
    const user = userEvent.setup();
    let initial = createEmptyMigraineState();
    initial = logMedicationIntake(
      initial,
      { medicationId: 'med-cocodamol-30-500', date: '2026-12-22', time: '09:00' },
      TODAY
    ).state;
    initial = logMedicationIntake(
      initial,
      { medicationId: 'med-ibuprofen-codeine-200-12-8', date: '2026-12-23', time: '10:00' },
      TODAY
    ).state;
    initial = logMedicationIntake(
      initial,
      { medicationId: 'med-cocodamol-30-500', date: TODAY, time: '11:00' },
      TODAY
    ).state;

    render(<Harness initial={initial} />);
    expect(screen.getByTestId('codeine-consecutive-warning')).toHaveTextContent(
      /3 consecutive local days/i
    );

    await user.type(
      screen.getByLabelText(/prescriber-directed plan note/i),
      'GP approved short course'
    );
    await user.click(screen.getByRole('button', { name: /save plan/i }));
    expect(screen.getByText(/GP approved short course/i)).toBeInTheDocument();
  });

  it('shows Sumatriptan 50mg/100mg presets and logs separate tabletsTaken count', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.selectOptions(screen.getByLabelText('Medication'), SEEDED_SUMATRIPTAN_ID);
    await user.click(screen.getByRole('button', { name: '100mg' }));
    const tablets = screen.getByLabelText(/tablets taken/i);
    await user.clear(tablets);
    await user.type(tablets, '2');
    await user.click(screen.getByRole('button', { name: /log medication/i }));

    const list = screen.getByRole('list');
    expect(within(list).getByText('2 tablets')).toBeInTheDocument();
    expect(within(list).getByText('100mg')).toBeInTheDocument();
  });

  it('supports opening catalog manager modal and adding a custom medication', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: /manage catalog/i }));
    const dialog = screen.getByRole('dialog', { name: /manage pain medication catalog/i });

    await user.type(within(dialog).getByLabelText(/^name$/i), 'Aspirin 300mg');
    await user.type(within(dialog).getByLabelText(/strength label/i), '300mg');
    await user.click(within(dialog).getByLabelText('aspirin'));
    await user.click(within(dialog).getByRole('button', { name: /add medication/i }));

    expect(within(dialog).getByText('Aspirin 300mg')).toBeInTheDocument();
  });
});
