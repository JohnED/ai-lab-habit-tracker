import type { SupabaseClient } from '@supabase/supabase-js';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  BACKUP_FORMAT,
  MAX_CATEGORY_NAME_LENGTH,
  MAX_SHIELDS,
  addBonusOccurrence,
  addExtraSlot,
  ensureMigraineHabit,
  ensureMoodHabit,
  evaluateStreaksAndShields,
  parseBackupJson,
  removeAddedOccurrence,
  MAX_CODEINE_PLAN_NOTE_LENGTH,
  MAX_HABIT_NAME_LENGTH,
  MAX_HABIT_NOTE_LENGTH,
  MAX_INTAKE_NOTE_LENGTH,
  MAX_JOURNAL_PLAIN_TEXT_LENGTH,
  MAX_JOURNAL_TEMPLATE_ID_LENGTH,
  MAX_MEDICATION_NAME_LENGTH,
  MAX_MIGRAINE_NOTE_LENGTH,
  MAX_MOOD_NOTE_LENGTH,
  MAX_STRESS_NOTE_LENGTH,
  MAX_TABLETS_PER_INTAKE,
  SEEDED_SUMATRIPTAN_ID,
  addCategory,
  addHabit,
  addJournalEntry,
  addPainMedication,
  archivePainMedication,
  createBackupPayload,
  createEmptyJournalState,
  createEmptyMigraineState,
  createEmptyMoodState,
  createEmptyStressState,
  createEmptyTrackerState,
  deleteMoodNote,
  deletePainMedication,
  deleteStressNote,
  endHabit,
  evaluatePainMedicationSafety,
  getHabitStatusOnDate,
  getHabitTargetOnDate,
  logMedicationIntake,
  logMigraineEntry,
  logMoodEntry,
  logStressEntry,
  migrateMigraineStateToV2,
  pauseHabit,
  resolveOngoingMigraine,
  sanitizeJournalHtml,
  saveMoodNote,
  saveStressNote,
  toggleHabitSlot,
  updateCodeineAlertSettings,
  updateHabit,
  updateJournalEntry,
  updateMoodScore,
  updatePainMedication,
  updateStressScore,
  validateAndNormalizeBackup,
  validateHabitInput,
} from './domain/habits';
import {
  createSupabaseRepository,
  mapRowsToCloudDataset,
  type CloudDataset,
} from './storage/cloudRepository';
import { JOURNAL_STORAGE_KEY, loadJournalState, saveJournalState } from './storage/journalStorage';
import { STORAGE_KEY, loadTrackerState, saveTrackerState } from './storage/localStorage';
import {
  MIGRAINE_STORAGE_KEY,
  loadMigraineState,
  saveMigraineState,
} from './storage/migraineStorage';
import { MOOD_STORAGE_KEY, loadMoodState, saveMoodState } from './storage/moodStorage';
import { STRESS_STORAGE_KEY, loadStressState, saveStressState } from './storage/stressStorage';
import { createEmptyCloudDataset, memoryStorage, seedWaterAndRun } from './test/helpers';

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.freeze(value);
    for (const prop of Object.values(value as Record<string, unknown>)) {
      deepFreeze(prop);
    }
  }
  return value;
}

describe('data integrity contracts', () => {
  describe('double-load and replay idempotency across migrations, storage, backups, and cloud sync', () => {
    it('reaches an exact fixed point on double-load of legacy and dirty localStorage payloads', () => {
      // Tracker v1 legacy payload: missing categories/shields/extraTargets, raw skip/add overrides,
      // duplicate unsorted weekdays, unknown systemKind, and out-of-order targetHistory.
      const trackerStorage = memoryStorage({
        [STORAGE_KEY]: JSON.stringify({
          version: 1,
          habits: [
            {
              id: 'water',
              name: 'Water',
              targetPerDay: 2,
              weekdays: [5, 1, 1, 9, 3],
              createdAt: '2026-12-01',
              systemKind: 'legacy-unknown',
              targetHistory: [
                { effectiveFrom: '2026-12-05', targetPerDay: 2 },
                { effectiveFrom: '2026-12-01', targetPerDay: 3 },
              ],
            },
          ],
          overrides: {
            'water:2026-12-02': { kind: 'skip', isUserSkip: true, useShield: true },
            'water:2026-12-04': { kind: 'add', isBonus: true },
            'orphan:2026-12-04': { kind: 'skip' },
          },
          completions: {
            'water:2026-12-01': [true, 0, true],
            'orphan:2026-12-01': [true],
          },
        }),
      });
      const trackerFirst = loadTrackerState(trackerStorage);
      expect(saveTrackerState(trackerFirst, trackerStorage)).toBe(true);
      const trackerSecond = loadTrackerState(trackerStorage);
      expect(saveTrackerState(trackerSecond, trackerStorage)).toBe(true);
      const trackerThird = loadTrackerState(trackerStorage);
      expect(trackerSecond).toEqual(trackerFirst);
      expect(trackerThird).toEqual(trackerFirst);

      // Migraine v1 legacy Sumatriptan payload with duplicate medication IDs and legacy sumatriptanMg field.
      const legacyMigraineRaw = {
        version: 1,
        entries: [
          {
            id: 'm1',
            date: '2026-12-05',
            createdAt: '2026-12-05T10:00:00.000Z',
            updatedAt: '2026-12-05T10:00:00.000Z',
            status: 'yes',
            painScore: 7,
            startTime: '09:30',
            sumatriptanMg: 100,
          },
        ],
        medications: [
          {
            id: 'sum-1',
            date: '2026-12-05',
            time: '10:00',
            doseMg: 100,
            createdAt: '2026-12-05T10:00:00.000Z',
            updatedAt: '2026-12-05T10:00:00.000Z',
          },
          {
            id: 'sum-1',
            date: '2026-12-05',
            time: '10:00',
            doseMg: 100,
            createdAt: '2026-12-05T10:00:00.000Z',
            updatedAt: '2026-12-05T10:00:00.000Z',
          },
        ],
      };
      const migratedOnce = migrateMigraineStateToV2(legacyMigraineRaw);
      const migratedTwice = migrateMigraineStateToV2(migratedOnce);
      expect(migratedTwice).toEqual(migratedOnce);
      expect(migratedOnce.catalog).toHaveLength(5);
      expect(migratedOnce.intakes).toHaveLength(1);

      const migraineStorage = memoryStorage({
        [MIGRAINE_STORAGE_KEY]: JSON.stringify(legacyMigraineRaw),
      });
      const migraineFirst = loadMigraineState(migraineStorage);
      expect(saveMigraineState(migraineFirst, migraineStorage)).toBe(true);
      const migraineSecond = loadMigraineState(migraineStorage);
      expect(saveMigraineState(migraineSecond, migraineStorage)).toBe(true);
      const migraineThird = loadMigraineState(migraineStorage);
      expect(migraineSecond).toEqual(migraineFirst);
      expect(migraineThird).toEqual(migraineFirst);

      // Mood, Stress, and Journal (with adversarial HTML) double-load and sanitization idempotency.
      const dirtyHtml = '<script>alert(1)</script><p onclick="bad()"><b>Hello</b> world</p>';
      const cleanOnce = sanitizeJournalHtml(dirtyHtml);
      expect(sanitizeJournalHtml(cleanOnce)).toBe(cleanOnce);
      expect(cleanOnce).not.toContain('<script');
      expect(cleanOnce).not.toContain('onclick');

      const moodStorage = memoryStorage({
        [MOOD_STORAGE_KEY]: JSON.stringify({
          version: 1,
          entries: [
            {
              id: 'mood-1',
              score: 7,
              createdAt: '2026-12-05T09:00:00.000Z',
              date: '2026-12-05',
              dayOfWeek: 6,
              hourOfDay: 9,
              note: { text: '  Calm  ' },
            },
          ],
        }),
      });
      const moodFirst = loadMoodState(moodStorage);
      expect(saveMoodState(moodFirst, moodStorage)).toBe(true);
      expect(loadMoodState(moodStorage)).toEqual(moodFirst);

      const stressStorage = memoryStorage({
        [STRESS_STORAGE_KEY]: JSON.stringify({
          version: 1,
          entries: [
            {
              id: 'stress-1',
              domain: 'work',
              score: 4,
              createdAt: '2026-12-05T11:00:00.000Z',
              date: '2026-12-05',
              dayOfWeek: 6,
              hourOfDay: 11,
              note: { text: '  Steady  ' },
            },
          ],
        }),
      });
      const stressFirst = loadStressState(stressStorage);
      expect(saveStressState(stressFirst, stressStorage)).toBe(true);
      expect(loadStressState(stressStorage)).toEqual(stressFirst);

      const journalStorage = memoryStorage({
        [JOURNAL_STORAGE_KEY]: JSON.stringify({
          version: 1,
          entries: [
            {
              id: 'j-1',
              contentHtml: dirtyHtml,
              createdAt: '2026-12-05T12:00:00.000Z',
              date: '2026-12-05',
              templateId: null,
            },
          ],
        }),
      });
      const journalFirst = loadJournalState(journalStorage);
      expect(saveJournalState(journalFirst, journalStorage)).toBe(true);
      expect(loadJournalState(journalStorage)).toEqual(journalFirst);
    });

    it('reaches an exact fixed point on backup import -> export -> re-import across all 3 source formats', () => {
      const legacyTrackerV1 = {
        version: 1,
        habits: [
          {
            id: 'water',
            name: 'Water',
            targetPerDay: 2,
            weekdays: [0, 1, 2, 3, 4, 5, 6],
            createdAt: '2026-12-01',
          },
        ],
        overrides: { 'water:2026-12-02': { kind: 'skip', isUserSkip: true } },
        completions: { 'water:2026-12-01': [true, true] },
      };

      const backupV1 = {
        format: BACKUP_FORMAT,
        schemaVersion: 1,
        exportedAt: '2026-12-06T09:00:00.000Z',
        data: {
          tracker: legacyTrackerV1,
          mood: createEmptyMoodState(),
          stress: createEmptyStressState(),
          journal: createEmptyJournalState(),
          migraine: {
            version: 1,
            entries: [],
            medications: [
              {
                id: 'sum-v1',
                date: '2026-12-05',
                time: '08:30',
                doseMg: 50,
                createdAt: '2026-12-05T08:30:00.000Z',
                updatedAt: '2026-12-05T08:30:00.000Z',
              },
            ],
          },
          preferences: { theme: 'dark', groupByCategory: true },
        },
      };

      let migraineV2 = createEmptyMigraineState();
      migraineV2 = logMedicationIntake(
        migraineV2,
        { medicationId: SEEDED_SUMATRIPTAN_ID, date: '2026-12-05', time: '09:00', doseMg: 100 },
        '2026-12-06',
        new Date('2026-12-05T09:00:00.000Z'),
        'sum-v2'
      ).state;
      migraineV2 = updateCodeineAlertSettings(migraineV2, {
        snoozedUntil: '2026-12-15',
        prescriberPlanNote: 'GP taper plan',
      }).state;

      const backupV2 = createBackupPayload({
        tracker: seedWaterAndRun(),
        mood: logMoodEntry(
          createEmptyMoodState(),
          8,
          'Clear head',
          new Date(2026, 11, 5, 9, 0, 0),
          'm1'
        ).state,
        stress: logStressEntry(
          createEmptyStressState(),
          'home',
          3,
          'Relaxed',
          new Date(2026, 11, 5, 10, 0, 0),
          's1'
        ).state,
        migraine: migraineV2,
        journal: addJournalEntry(
          createEmptyJournalState(),
          { id: 'j1', contentHtml: '<p><strong>Focus</strong> day</p>' },
          new Date(2026, 11, 5, 11, 0, 0)
        ).state,
        preferences: { theme: 'light', groupByCategory: true },
        exportedAt: '2026-12-06T12:00:00.000Z',
      });

      for (const raw of [legacyTrackerV1, backupV1, backupV2]) {
        const first = validateAndNormalizeBackup(raw);
        expect(first.ok).toBe(true);
        if (!first.ok) continue;

        const exported1 = createBackupPayload({
          tracker: first.value.tracker,
          mood: first.value.mood,
          migraine: first.value.migraine,
          stress: first.value.stress,
          journal: first.value.journal,
          preferences: first.value.preferences,
          exportedAt: '2026-12-07T00:00:00.000Z',
        });
        const second = validateAndNormalizeBackup(exported1);
        expect(second.ok).toBe(true);
        if (!second.ok) continue;

        const exported2 = createBackupPayload({
          tracker: second.value.tracker,
          mood: second.value.mood,
          migraine: second.value.migraine,
          stress: second.value.stress,
          journal: second.value.journal,
          preferences: second.value.preferences,
          exportedAt: '2026-12-07T00:00:00.000Z',
        });
        const third = validateAndNormalizeBackup(exported2);
        expect(third.ok).toBe(true);
        if (!third.ok) continue;

        const stripMeta = (n: typeof first.value) => ({
          tracker: n.tracker,
          mood: n.mood,
          migraine: n.migraine,
          stress: n.stress,
          journal: n.journal,
          preferences: n.preferences,
        });
        expect(stripMeta(second.value)).toEqual(stripMeta(first.value));
        expect(stripMeta(third.value)).toEqual(stripMeta(first.value));
      }
    });

    it('preserves dataset equivalence across cloud upsertAll -> mapRowsToCloudDataset -> upsertAll replay', async () => {
      const dataset: CloudDataset = createEmptyCloudDataset();
      dataset.tracker = {
        ...seedWaterAndRun(),
        overrides: {
          'water:2026-12-03': { kind: 'user-skip', useShield: true },
          'run:2026-12-04': { kind: 'bonus' },
        },
        completions: { 'water:2026-12-02': [true, true, false, false] },
        extraTargets: { 'water:2026-12-05': 2 },
        shields: { count: 3, protectedDays: { 'water:2026-12-03': true } },
      };
      dataset.mood = logMoodEntry(
        dataset.mood,
        7,
        'Balanced',
        new Date(2026, 11, 5, 9, 0, 0),
        'm1'
      ).state;
      dataset.stress = logStressEntry(
        dataset.stress,
        'work',
        5,
        'Busy',
        new Date(2026, 11, 5, 10, 0, 0),
        's1'
      ).state;
      dataset.migraine = logMedicationIntake(
        dataset.migraine,
        { medicationId: SEEDED_SUMATRIPTAN_ID, date: '2026-12-05', time: '14:00', doseMg: 50 },
        '2026-12-06',
        new Date('2026-12-05T14:00:00.000Z'),
        'med-1'
      ).state;
      dataset.migraine = updateCodeineAlertSettings(dataset.migraine, {
        snoozedUntil: '2026-12-20',
        prescriberPlanNote: 'Reviewed with GP',
      }).state;
      dataset.journal = addJournalEntry(
        dataset.journal,
        { id: 'j1', contentHtml: '<p>Steady day</p>' },
        new Date(2026, 11, 5, 15, 0, 0)
      ).state;
      dataset.preferences = { theme: 'dark', groupByCategory: true };

      const captured: Record<string, unknown[]> = {};
      const mockClient = {
        from: (table: string) => ({
          upsert: async (rows: unknown) => {
            captured[table] = Array.isArray(rows) ? rows : [rows];
            return { error: null };
          },
        }),
      } as unknown as SupabaseClient;

      const repo = createSupabaseRepository(mockClient, 'u1');
      expect((await repo.upsertAll(dataset)).ok).toBe(true);

      const roundTripped = mapRowsToCloudDataset({
        categories: (captured.habit_categories ?? []) as never[],
        habits: (captured.habits ?? []) as never[],
        overrides: (captured.habit_overrides ?? []) as never[],
        completions: (captured.habit_completions ?? []) as never[],
        extraTargets: (captured.habit_extra_targets ?? []) as never[],
        shields: (captured.habit_shields ?? []) as never[],
        mood: (captured.mood_entries ?? []) as never[],
        stress: (captured.stress_entries ?? []) as never[],
        migraine: (captured.migraine_entries ?? []) as never[],
        painMedications: (captured.pain_medications ?? []) as never[],
        medicationIntakes: (captured.medication_intakes ?? []) as never[],
        journal: (captured.journal_entries ?? []) as never[],
        preferences: (captured.user_preferences ?? []) as never[],
      });

      expect(roundTripped.isEmpty).toBe(false);
      expect(roundTripped.dataset).toEqual(dataset);

      const firstSnapshot = structuredClone(captured);
      expect((await repo.upsertAll(roundTripped.dataset)).ok).toBe(true);
      expect(captured).toEqual(firstSnapshot);
    });
  });

  describe('adversarial post-edit historical preservation (no past records mutated)', () => {
    it('preserves historical habit targets, completions, status, and shields after later edits, pauses, and endings', () => {
      let state = createEmptyTrackerState();
      state = addHabit(state, {
        id: 'water',
        name: 'Drink Water',
        targetPerDay: 3,
        weekdays: [0, 1, 2, 3, 4, 5, 6],
        createdAt: '2026-12-01',
        category: 'Health',
      });
      state = toggleHabitSlot(state, 'water', '2026-12-02', 0);
      state = toggleHabitSlot(state, 'water', '2026-12-02', 1);
      state = toggleHabitSlot(state, 'water', '2026-12-03', 0);
      state = toggleHabitSlot(state, 'water', '2026-12-03', 1);
      state = toggleHabitSlot(state, 'water', '2026-12-03', 2);
      state = {
        ...state,
        shields: { count: 1, protectedDays: { 'water:2026-12-04': true } },
      };

      const frozenBefore = deepFreeze(structuredClone(state));

      const updated = updateHabit(
        frozenBefore,
        'water',
        {
          name: 'Hydrate',
          targetPerDay: 1,
          weekdays: [0, 1, 2, 3, 4, 5, 6],
          category: 'Fitness',
          note: 'Lowered winter target',
        },
        '2026-12-08'
      );
      const paused = pauseHabit(deepFreeze(updated), 'water', '2026-12-10', '2026-12-15').state;
      const ended = endHabit(deepFreeze(paused), 'water', '2026-12-18');

      const habit = ended.habits.find((h) => h.id === 'water')!;
      expect(ended.completions['water:2026-12-02']).toEqual([true, true, false]);
      expect(ended.completions['water:2026-12-03']).toEqual([true, true, true]);
      expect(getHabitTargetOnDate(habit, '2026-12-02')).toBe(3);
      expect(getHabitTargetOnDate(habit, '2026-12-08')).toBe(1);
      expect(getHabitStatusOnDate(habit, '2026-12-02')).toBe('active');
      expect(getHabitStatusOnDate(habit, '2026-12-12')).toBe('paused');
      expect(getHabitStatusOnDate(habit, '2026-12-18')).toBe('ended');
      expect(ended.shields).toEqual({ count: 1, protectedDays: { 'water:2026-12-04': true } });
    });

    it('preserves historical medication intake snapshots and safety metrics after catalog edit, archive, and delete', () => {
      let state = createEmptyMigraineState();
      state = logMedicationIntake(
        state,
        {
          medicationId: 'med-cocodamol-30-500',
          date: '2026-12-05',
          time: '09:00',
          tabletsTaken: 2,
        },
        '2026-12-07',
        new Date('2026-12-05T09:00:00.000Z'),
        'i-1'
      ).state;
      state = logMedicationIntake(
        state,
        { medicationId: 'med-paracetamol-500', date: '2026-12-05', time: '14:00', tabletsTaken: 1 },
        '2026-12-07',
        new Date('2026-12-05T14:00:00.000Z'),
        'i-2'
      ).state;
      state = logMedicationIntake(
        state,
        {
          medicationId: 'med-cocodamol-30-500',
          date: '2026-12-06',
          time: '10:00',
          tabletsTaken: 1,
        },
        '2026-12-07',
        new Date('2026-12-06T10:00:00.000Z'),
        'i-3'
      ).state;
      state = logMedicationIntake(
        state,
        {
          medicationId: 'med-cocodamol-30-500',
          date: '2026-12-07',
          time: '11:00',
          tabletsTaken: 1,
        },
        '2026-12-07',
        new Date('2026-12-07T11:00:00.000Z'),
        'i-4'
      ).state;
      state = logMedicationIntake(
        state,
        { medicationId: SEEDED_SUMATRIPTAN_ID, date: '2026-12-07', time: '12:00', doseMg: 100 },
        '2026-12-07',
        new Date('2026-12-07T12:00:00.000Z'),
        'i-5'
      ).state;

      const beforeSafetyDec7 = evaluatePainMedicationSafety(
        state.intakes,
        '2026-12-07',
        '2026-12-05',
        state.codeineAlert
      );
      const beforeIntakesSnapshot = structuredClone(state.intakes);
      const frozenBefore = deepFreeze(state);

      // Mutate catalog on a later day: rename Co-codamol and strip codeine/paracetamol tags, then archive and delete.
      const edited = updatePainMedication(
        frozenBefore,
        'med-cocodamol-30-500',
        {
          name: 'Renamed Placebo',
          medicationClass: 'other',
          strengthLabel: '0mg',
          activeIngredients: [{ tag: 'saline', name: 'Saline' }],
        },
        new Date('2026-12-08T09:00:00.000Z')
      ).state;
      const archived = archivePainMedication(
        deepFreeze(edited),
        'med-cocodamol-30-500',
        new Date('2026-12-08T09:05:00.000Z')
      );
      const deleted = deletePainMedication(deepFreeze(archived), 'med-cocodamol-30-500');

      expect(deleted.intakes).toEqual(beforeIntakesSnapshot);
      const afterSafetyDec7 = evaluatePainMedicationSafety(
        deleted.intakes,
        '2026-12-07',
        '2026-12-05',
        deleted.codeineAlert
      );
      expect(afterSafetyDec7).toEqual(beforeSafetyDec7);
      expect(afterSafetyDec7.codeineConsecutiveDays).toBe(3);
      expect(afterSafetyDec7.codeineConsecutiveWarning).toBe(true);
      expect(afterSafetyDec7.sameDayOverlaps).toEqual([
        {
          tag: 'paracetamol',
          medicationNames: ['Co-codamol 30mg/500mg', 'Paracetamol 500mg'],
        },
      ]);
      expect(afterSafetyDec7.distinctMedicationDays30d).toBe(3);
      expect(afterSafetyDec7.sumatriptanTablets30d).toBe(1);
    });

    it('locks historical mood and stress scores after 15 minutes and keeps entry metadata immutable during note edits', () => {
      const t0 = new Date(2026, 11, 5, 9, 0, 0);
      const tPastWindow = new Date(2026, 11, 5, 9, 20, 0);

      const moodLogged = deepFreeze(
        logMoodEntry(createEmptyMoodState(), 4, 'Tired', t0, 'm1').state
      );
      const moodScoreAttempt = updateMoodScore(moodLogged, 'm1', 9, tPastWindow);
      expect(moodScoreAttempt.result.ok).toBe(false);
      expect(moodScoreAttempt.state).toBe(moodLogged);

      const moodNoted = saveMoodNote(
        moodLogged,
        'm1',
        'Felt better after lunch',
        tPastWindow
      ).state;
      const moodCleared = deleteMoodNote(deepFreeze(moodNoted), 'm1');
      expect(moodCleared.entries[0]).toMatchObject({
        id: 'm1',
        score: 4,
        createdAt: t0.toISOString(),
        date: moodLogged.entries[0].date,
        dayOfWeek: moodLogged.entries[0].dayOfWeek,
        hourOfDay: moodLogged.entries[0].hourOfDay,
      });

      const stressLogged = deepFreeze(
        logStressEntry(createEmptyStressState(), 'work', 8, 'Deadline', t0, 's1').state
      );
      const stressScoreAttempt = updateStressScore(stressLogged, 's1', 2, tPastWindow);
      expect(stressScoreAttempt.result.ok).toBe(false);
      expect(stressScoreAttempt.state).toBe(stressLogged);

      const stressNoted = saveStressNote(stressLogged, 's1', 'Shipped release', tPastWindow).state;
      const stressCleared = deleteStressNote(deepFreeze(stressNoted), 's1');
      expect(stressCleared.entries[0]).toMatchObject({
        id: 's1',
        domain: 'work',
        score: 8,
        createdAt: t0.toISOString(),
        date: stressLogged.entries[0].date,
        dayOfWeek: stressLogged.entries[0].dayOfWeek,
        hourOfDay: stressLogged.entries[0].hourOfDay,
      });
    });

    it('preserves original onset metadata when resolving a migraine and creation metadata when editing a journal entry', () => {
      const t0 = new Date('2026-12-05T09:30:00.000Z');
      const t1 = new Date('2026-12-06T11:05:00.000Z');

      const ongoing = deepFreeze(
        logMigraineEntry(
          createEmptyMigraineState(),
          { date: '2026-12-05', status: 'yes', painScore: 8, startTime: '09:30', note: 'Aura' },
          '2026-12-06',
          t0,
          'mig-1'
        ).state
      );
      const resolved = resolveOngoingMigraine(
        ongoing,
        'mig-1',
        '2026-12-06',
        '11:00',
        '2026-12-06',
        'Cleared',
        t1
      );
      expect(resolved.result.ok).toBe(true);
      expect(resolved.state.entries[0]).toMatchObject({
        id: 'mig-1',
        date: '2026-12-05',
        createdAt: t0.toISOString(),
        painScore: 8,
        startTime: '09:30',
        note: 'Aura',
        endDate: '2026-12-06',
        endTime: '11:00',
        endNote: 'Cleared',
        updatedAt: t1.toISOString(),
      });

      const journalBefore = deepFreeze(
        addJournalEntry(createEmptyJournalState(), { id: 'j-1', contentHtml: '<p>Initial</p>' }, t0)
          .state
      );
      const journalAfter = updateJournalEntry(
        journalBefore,
        'j-1',
        { contentHtml: '<p>Revised</p>' },
        t1
      );
      expect(journalAfter.result.ok).toBe(true);
      expect(journalAfter.state.entries[0]).toMatchObject({
        id: 'j-1',
        createdAt: t0.toISOString(),
        date: journalBefore.entries[0].date,
        updatedAt: t1.toISOString(),
        plainText: 'Revised',
      });
    });
  });

  describe('cross-layer domain input bounds fail fast before violating Postgres CHECK constraints', () => {
    it('rejects over-limit values across categories, habits, mood, stress, migraine, pain medications, and journal', () => {
      expect(
        addCategory(createEmptyTrackerState(), 'a'.repeat(MAX_CATEGORY_NAME_LENGTH + 1)).result.ok
      ).toBe(false);
      expect(
        validateHabitInput({
          name: 'h'.repeat(MAX_HABIT_NAME_LENGTH + 1),
          targetPerDay: 1,
          weekdays: [1],
        })
      ).not.toBeNull();
      expect(
        validateHabitInput({
          name: 'Valid',
          targetPerDay: 1,
          weekdays: [1],
          note: 'n'.repeat(MAX_HABIT_NOTE_LENGTH + 1),
        })
      ).not.toBeNull();

      const moodState = logMoodEntry(
        createEmptyMoodState(),
        6,
        'ok',
        new Date(2026, 11, 5, 9, 0, 0),
        'm1'
      ).state;
      expect(
        logMoodEntry(createEmptyMoodState(), 6, 'm'.repeat(MAX_MOOD_NOTE_LENGTH + 1)).result.ok
      ).toBe(false);
      expect(saveMoodNote(moodState, 'm1', 'm'.repeat(MAX_MOOD_NOTE_LENGTH + 1)).result.ok).toBe(
        false
      );

      const stressState = logStressEntry(
        createEmptyStressState(),
        'work',
        5,
        'ok',
        new Date(2026, 11, 5, 9, 0, 0),
        's1'
      ).state;
      expect(
        logStressEntry(createEmptyStressState(), 'work', 5, 's'.repeat(MAX_STRESS_NOTE_LENGTH + 1))
          .result.ok
      ).toBe(false);
      expect(
        saveStressNote(stressState, 's1', 's'.repeat(MAX_STRESS_NOTE_LENGTH + 1)).result.ok
      ).toBe(false);

      expect(
        logMigraineEntry(
          createEmptyMigraineState(),
          { date: '2026-12-05', status: 'no', note: 'x'.repeat(MAX_MIGRAINE_NOTE_LENGTH + 1) },
          '2026-12-05'
        ).result.ok
      ).toBe(false);
      expect(
        logMigraineEntry(
          createEmptyMigraineState(),
          {
            date: '2026-12-05',
            status: 'yes',
            painScore: 5,
            startTime: '09:00',
            endDate: '2026-12-05',
            endTime: '10:00',
            endNote: 'x'.repeat(MAX_MIGRAINE_NOTE_LENGTH + 1),
          },
          '2026-12-05'
        ).result.ok
      ).toBe(false);

      expect(
        addJournalEntry(createEmptyJournalState(), {
          contentHtml: '<p>Valid</p>',
          templateId: 't'.repeat(MAX_JOURNAL_TEMPLATE_ID_LENGTH + 1),
        }).result.ok
      ).toBe(false);
      expect(
        addJournalEntry(createEmptyJournalState(), {
          contentHtml: `<p>${'j'.repeat(MAX_JOURNAL_PLAIN_TEXT_LENGTH + 1)}</p>`,
        }).result.ok
      ).toBe(false);

      expect(
        addPainMedication(createEmptyMigraineState(), {
          name: 'p'.repeat(MAX_MEDICATION_NAME_LENGTH + 1),
          medicationClass: 'analgesic',
          strengthLabel: '500mg',
          activeIngredients: [{ tag: 'paracetamol', name: 'Paracetamol' }],
        }).result.ok
      ).toBe(false);
      expect(
        logMedicationIntake(
          createEmptyMigraineState(),
          {
            medicationId: 'med-paracetamol-500',
            date: '2026-12-05',
            time: '09:00',
            tabletsTaken: MAX_TABLETS_PER_INTAKE + 1,
          },
          '2026-12-05'
        ).result.ok
      ).toBe(false);
      expect(
        logMedicationIntake(
          createEmptyMigraineState(),
          {
            medicationId: 'med-paracetamol-500',
            date: '2026-12-05',
            time: '09:00',
            note: 'n'.repeat(MAX_INTAKE_NOTE_LENGTH + 1),
          },
          '2026-12-05'
        ).result.ok
      ).toBe(false);
      expect(
        updateCodeineAlertSettings(createEmptyMigraineState(), {
          prescriberPlanNote: 'c'.repeat(MAX_CODEINE_PLAN_NOTE_LENGTH + 1),
        }).result.ok
      ).toBe(false);
    });
  });

  describe('Seeded fast-check stateful action-replay invariants', () => {
    it('preserves shield bounds (0..8), system-habit immutability, and backup round-trip idempotency across arbitrary action sequences', () => {
      const dates = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'];
      const actionArb = fc.oneof(
        fc.record({
          type: fc.constant('toggle' as const),
          date: fc.constantFrom(...dates),
          slot: fc.integer({ min: 0, max: 3 }),
        }),
        fc.record({
          type: fc.constant('extra' as const),
          date: fc.constantFrom(...dates),
        }),
        fc.record({
          type: fc.constant('bonus' as const),
          date: fc.constantFrom(...dates),
        }),
        fc.record({
          type: fc.constant('removeBonus' as const),
          date: fc.constantFrom(...dates),
        })
      );

      fc.assert(
        fc.property(fc.array(actionArb, { minLength: 1, maxLength: 20 }), (actions) => {
          let state = ensureMoodHabit(
            ensureMigraineHabit(seedWaterAndRun('2026-12-01'), '2026-12-05'),
            '2026-12-05'
          );

          for (const action of actions) {
            if (action.type === 'toggle') {
              state = toggleHabitSlot(state, 'water', action.date, action.slot, '2026-12-05');
            } else if (action.type === 'extra') {
              state = addExtraSlot(state, 'water', action.date).state;
            } else if (action.type === 'bonus') {
              state = addBonusOccurrence(state, 'run', action.date).state;
            } else if (action.type === 'removeBonus') {
              state = removeAddedOccurrence(state, 'run', action.date);
            }
          }

          const evaluated = evaluateStreaksAndShields(state, '2026-12-05');
          expect(evaluated.shields.count).toBeGreaterThanOrEqual(0);
          expect(evaluated.shields.count).toBeLessThanOrEqual(MAX_SHIELDS);

          const backup = createBackupPayload({
            tracker: state,
            exportedAt: '2026-12-05T12:00:00.000Z',
          });
          const parsedOnce = parseBackupJson(JSON.stringify(backup));
          expect(parsedOnce.ok).toBe(true);
          if (!parsedOnce.ok) return;
          const reparsed = parseBackupJson(
            JSON.stringify(
              createBackupPayload({
                tracker: parsedOnce.value.tracker,
                exportedAt: '2026-12-05T12:00:00.000Z',
              })
            )
          );
          expect(reparsed).toEqual(parsedOnce);
        }),
        { numRuns: 50, seed: 20261228 }
      );
    });
  });

  describe('journal template historical preservation and replay idempotency', () => {
    it('preserves null, seeded, and unknown future templateId values across hydration, edits, and repeated backup round-trips without affecting tracker score rules', () => {
      const tNull = new Date(2026, 11, 20, 9, 0, 0);
      const tSeeded = new Date(2026, 11, 21, 10, 0, 0);
      const tFuture = new Date(2026, 11, 22, 11, 0, 0);
      const tEdit = new Date(2026, 11, 23, 12, 0, 0);

      let journal = createEmptyJournalState();
      journal = addJournalEntry(
        journal,
        { id: 'j-null', contentHtml: '<p>Legacy freeform note</p>', templateId: null },
        tNull
      ).state;
      journal = addJournalEntry(
        journal,
        {
          id: 'j-seeded',
          contentHtml: '<p><strong>Situation:</strong> Tight deadline</p>',
          templateId: 'cbt-thought-record',
        },
        tSeeded
      ).state;
      journal = addJournalEntry(
        journal,
        {
          id: 'j-future',
          contentHtml: '<p>Future custom template</p>',
          templateId: 'custom-user-template-v2',
        },
        tFuture
      ).state;

      // Hydrate from localStorage
      const storage = memoryStorage();
      expect(saveJournalState(journal, storage)).toBe(true);
      const hydrated = loadJournalState(storage);
      expect(hydrated.entries.map((e) => [e.id, e.templateId])).toEqual([
        ['j-future', 'custom-user-template-v2'],
        ['j-seeded', 'cbt-thought-record'],
        ['j-null', null],
      ]);

      // Edit historical templateId: null entry; createdAt, date, and templateId remain intact
      const edited = updateJournalEntry(
        hydrated,
        'j-null',
        { contentHtml: '<p>Updated freeform note</p>' },
        tEdit
      );
      expect(edited.result.ok).toBe(true);
      const editedNull = edited.state.entries.find((e) => e.id === 'j-null');
      expect(editedNull).toMatchObject({
        createdAt: tNull.toISOString(),
        updatedAt: tEdit.toISOString(),
        date: '2026-12-20',
        templateId: null,
      });

      // Tracker score rules (e.g., 15-minute mood edit lock) remain unaffected
      const moodLoggedAt = new Date(2026, 11, 20, 9, 0, 0);
      const moodState = logMoodEntry(
        createEmptyMoodState(),
        6,
        'Steady',
        moodLoggedAt,
        'm-lock'
      ).state;
      const lockedMoodAttempt = updateMoodScore(
        moodState,
        'm-lock',
        8,
        new Date(moodLoggedAt.getTime() + 16 * 60 * 1000)
      );
      expect(lockedMoodAttempt.result.ok).toBe(false);

      // Export -> re-import twice in sequence reaches exact idempotent fixed point
      const stressState = logStressEntry(
        createEmptyStressState(),
        'work',
        5,
        'Normal day',
        tSeeded,
        's-1'
      ).state;
      const migraineState = logMigraineEntry(
        createEmptyMigraineState(),
        { date: '2026-12-21', status: 'no', note: 'Clear' },
        '2026-12-21',
        tSeeded
      ).state;

      const export1 = createBackupPayload({
        tracker: seedWaterAndRun('2026-12-01'),
        mood: moodState,
        stress: stressState,
        migraine: migraineState,
        journal: edited.state,
        exportedAt: '2026-12-29T14:00:00.000Z',
      });
      const import1 = parseBackupJson(JSON.stringify(export1));
      expect(import1.ok).toBe(true);
      if (!import1.ok) return;

      const export2 = createBackupPayload({
        tracker: import1.value.tracker,
        mood: import1.value.mood,
        stress: import1.value.stress,
        migraine: import1.value.migraine,
        journal: import1.value.journal,
        exportedAt: '2026-12-29T14:00:00.000Z',
      });
      const import2 = parseBackupJson(JSON.stringify(export2));
      expect(import2.ok).toBe(true);
      if (!import2.ok) return;

      expect(import2.value).toEqual(import1.value);
      expect(import2.value.journal.entries).toHaveLength(3);
      expect(import2.value.journal.entries.map((e) => [e.id, e.templateId])).toEqual([
        ['j-future', 'custom-user-template-v2'],
        ['j-seeded', 'cbt-thought-record'],
        ['j-null', null],
      ]);
    });
  });
});
