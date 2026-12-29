import {
  BACKUP_FORMAT,
  BACKUP_SCHEMA_VERSION,
  DEFAULT_CATEGORIES,
  MIGRAINE_HABIT_ID,
  MOOD_HABIT_ID,
  addBonusOccurrence,
  addCategory,
  addHabit,
  addJournalEntry,
  createBackupPayload,
  createEmptyJournalState,
  createEmptyMigraineState,
  createEmptyMoodState,
  createEmptyStressState,
  createEmptyTrackerState,
  ensureMigraineHabit,
  ensureMoodHabit,
  SEEDED_SUMATRIPTAN_ID,
  logMedicationIntake,
  logMigraineEntry,
  logMoodEntry,
  logStressEntry,
  parseBackupJson,
  pauseHabit,
  summarizeBackup,
  toggleHabitSlot,
  updateHabit,
  validateAndNormalizeBackup,
} from './habits';

function buildRichDataset() {
  let tracker = createEmptyTrackerState();
  tracker = addCategory(tracker, 'Creative').state;
  tracker = addHabit(tracker, {
    id: 'water',
    name: 'Drink Water',
    targetPerDay: 3,
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    createdAt: '2026-12-01',
    category: 'Health',
    note: 'Keep bottle at desk',
  });
  tracker = addHabit(tracker, {
    id: 'sketch',
    name: 'Sketch',
    targetPerDay: 1,
    weekdays: [1, 3, 5],
    createdAt: '2026-12-01',
    category: 'Creative',
  });
  tracker = toggleHabitSlot(tracker, 'water', '2026-12-02', 0);
  tracker = toggleHabitSlot(tracker, 'water', '2026-12-02', 1);
  tracker = toggleHabitSlot(tracker, 'water', '2026-12-02', 2);
  tracker = updateHabit(
    tracker,
    'water',
    {
      name: 'Drink Water',
      targetPerDay: 2,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      category: 'Health',
      note: 'Keep bottle at desk',
    },
    '2026-12-08'
  );
  tracker = addBonusOccurrence(tracker, 'sketch', '2026-12-06').state;
  tracker = pauseHabit(tracker, 'sketch', '2026-12-09', '2026-12-20').state;
  tracker = ensureMoodHabit(tracker, '2026-12-09');
  tracker = ensureMigraineHabit(tracker, '2026-12-09');
  tracker = {
    ...tracker,
    shields: {
      count: 2,
      protectedDays: { 'water:2026-12-05': true },
    },
  };

  let mood = createEmptyMoodState();
  mood = logMoodEntry(mood, 8, 'Calm morning', new Date(2026, 11, 9, 9, 15, 0), 'mood-1').state;

  let migraine = createEmptyMigraineState();
  migraine = logMigraineEntry(
    migraine,
    {
      date: '2026-12-08',
      status: 'yes',
      painScore: 7,
      startTime: '14:00',
      endDate: '2026-12-08',
      endTime: '17:30',
      note: 'Screen glare',
      endNote: 'Dark room helped',
    },
    '2026-12-09',
    new Date(2026, 11, 8, 14, 5, 0),
    'mig-1'
  ).state;
  migraine = logMigraineEntry(
    migraine,
    {
      date: '2026-12-09',
      status: 'cusp',
      startTime: '11:00',
      note: 'Tight temples',
    },
    '2026-12-09',
    new Date(2026, 11, 9, 11, 0, 0),
    'mig-2'
  ).state;
  migraine = logMedicationIntake(
    migraine,
    {
      medicationId: SEEDED_SUMATRIPTAN_ID,
      date: '2026-12-09',
      time: '11:15',
      doseMg: 50,
    },
    '2026-12-09',
    new Date(2026, 11, 9, 11, 20, 0),
    'med-1'
  ).state;

  let stress = createEmptyStressState();
  stress = logStressEntry(
    stress,
    'work',
    7,
    'Sprint review prep',
    new Date(2026, 11, 9, 10, 0, 0),
    'stress-1'
  ).state;
  stress = logStressEntry(
    stress,
    'home',
    3,
    undefined,
    new Date(2026, 11, 9, 19, 0, 0),
    'stress-2'
  ).state;

  return { tracker, mood, migraine, stress };
}

describe('domain backup validation and migration', () => {
  it('round-trips a full v1 backup payload idempotently and summarizes counts', () => {
    const { tracker, mood, migraine, stress } = buildRichDataset();
    const journal = addJournalEntry(
      createEmptyJournalState(),
      { id: 'journal-1', contentHtml: '<p><strong>Backup</strong> test entry</p>' },
      new Date(2026, 11, 12, 7, 15, 0)
    ).state;
    const payload = createBackupPayload({
      tracker,
      mood,
      migraine,
      stress,
      journal,
      preferences: { theme: 'dark', groupByCategory: true },
      exportedAt: '2026-12-12T07:30:00.000Z',
    });

    expect(payload.format).toBe(BACKUP_FORMAT);
    expect(payload.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(payload.exportedAt).toBe('2026-12-12T07:30:00.000Z');

    const first = parseBackupJson(JSON.stringify(payload, null, 2));
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    expect(first.value.sourceFormat).toBe('backup-v2');
    expect(first.value.tracker).toEqual(tracker);
    expect(first.value.mood).toEqual(mood);
    expect(first.value.migraine).toEqual(migraine);
    expect(first.value.stress).toEqual(stress);
    expect(first.value.journal).toEqual(journal);
    expect(first.value.preferences).toEqual({ theme: 'dark', groupByCategory: true });

    const summary = summarizeBackup(first.value);
    expect(summary).toEqual({
      sourceFormat: 'backup-v2',
      exportedAt: '2026-12-12T07:30:00.000Z',
      habitCount: 4,
      customHabitCount: 2,
      completionDayCount: 1,
      moodEntryCount: 1,
      migraineEntryCount: 2,
      medicationCatalogCount: 5,
      medicationEntryCount: 1,
      stressEntryCount: 2,
      journalEntryCount: 1,
    });

    // Idempotent second round-trip
    const secondPayload = createBackupPayload({
      tracker: first.value.tracker,
      mood: first.value.mood,
      migraine: first.value.migraine,
      stress: first.value.stress,
      journal: first.value.journal,
      preferences: first.value.preferences,
      exportedAt: first.value.exportedAt ?? undefined,
    });
    const second = parseBackupJson(JSON.stringify(secondPayload));
    expect(second).toEqual(first);
  });

  it('migrates a legacy raw TrackerState v1 payload missing newer optional fields and sections', () => {
    const legacyRaw = {
      version: 1,
      habits: [
        {
          id: 'water',
          name: 'Water',
          targetPerDay: 3,
          weekdays: [6, 0, 1, 2, 3, 4, 5, 1],
          createdAt: '2026-11-20',
          category: 'Hydration',
        },
        {
          id: MOOD_HABIT_ID,
          name: 'Log Mood',
          targetPerDay: 1,
          weekdays: [0, 1, 2, 3, 4, 5, 6],
          createdAt: '2026-11-20',
        },
        {
          id: MIGRAINE_HABIT_ID,
          name: 'Log Migraine',
          targetPerDay: 1,
          weekdays: [0, 1, 2, 3, 4, 5, 6],
          createdAt: '2026-11-20',
        },
      ],
      overrides: {
        'water:2026-12-01': { kind: 'skip', isUserSkip: true },
      },
      completions: {
        'water:2026-11-25': [true, true, true],
      },
    };

    const parsed = parseBackupJson(JSON.stringify(legacyRaw));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.value.sourceFormat).toBe('legacy-tracker-v1');
    expect(parsed.value.exportedAt).toBeNull();
    expect(parsed.value.tracker.categories).toEqual([...DEFAULT_CATEGORIES, 'Hydration']);
    expect(parsed.value.tracker.habits[0].weekdays).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(parsed.value.tracker.habits[1].systemKind).toBe('mood');
    expect(parsed.value.tracker.habits[2].systemKind).toBe('migraine');
    expect(parsed.value.tracker.completions['water:2026-11-25']).toEqual([true, true, true]);
    expect(parsed.value.tracker.overrides['water:2026-12-01']).toEqual({
      kind: 'user-skip',
    });
    expect(parsed.value.tracker.shields).toEqual({ count: 0, protectedDays: {} });
    expect(parsed.value.mood).toEqual(createEmptyMoodState());
    expect(parsed.value.migraine).toEqual(createEmptyMigraineState());
    expect(parsed.value.stress).toEqual(createEmptyStressState());
    expect(parsed.value.preferences).toEqual({ theme: null, groupByCategory: false });
  });

  it('defaults omitted optional sections inside a backup-v1 envelope', () => {
    const partialEnvelope = {
      format: BACKUP_FORMAT,
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: '2026-12-12T07:00:00.000Z',
      data: {
        tracker: {
          version: 1,
          habits: [],
          overrides: {},
          completions: {},
        },
      },
    };

    const parsed = validateAndNormalizeBackup(partialEnvelope);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.tracker.categories).toEqual([...DEFAULT_CATEGORIES]);
    expect(parsed.value.mood).toEqual(createEmptyMoodState());
    expect(parsed.value.migraine).toEqual(createEmptyMigraineState());
    expect(parsed.value.stress).toEqual(createEmptyStressState());
    expect(parsed.value.preferences).toEqual({ theme: null, groupByCategory: false });
  });

  it('rejects empty input, malformed JSON, non-objects, and unrecognized formats', () => {
    expect(parseBackupJson('   ').ok).toBe(false);
    expect(parseBackupJson('{broken json').ok).toBe(false);
    expect(parseBackupJson('[]').ok).toBe(false);
    expect(parseBackupJson('null').ok).toBe(false);
    expect(parseBackupJson('42').ok).toBe(false);
    expect(parseBackupJson(JSON.stringify({ hello: 'world' })).ok).toBe(false);
  });

  it('rejects unsupported format, unsupported schemaVersion, or missing exportedAt', () => {
    const base = createBackupPayload({
      tracker: createEmptyTrackerState(),
      exportedAt: '2026-12-12T07:00:00.000Z',
    });

    expect(validateAndNormalizeBackup({ ...base, format: 'other-app' }).ok).toBe(false);
    expect(validateAndNormalizeBackup({ ...base, schemaVersion: 3 }).ok).toBe(false);
    expect(validateAndNormalizeBackup({ ...base, schemaVersion: 0 }).ok).toBe(false);
    expect(validateAndNormalizeBackup({ ...base, schemaVersion: '1' }).ok).toBe(false);
    expect(validateAndNormalizeBackup({ ...base, exportedAt: 'not-a-date' }).ok).toBe(false);
  });

  it('rejects corrupted habits, duplicate IDs, and broken referential keys', () => {
    const base = createBackupPayload({
      tracker: createEmptyTrackerState(),
      exportedAt: '2026-12-12T07:00:00.000Z',
    });

    // Blank habit name
    const badHabit = structuredClone(base);
    badHabit.data.tracker.habits.push({
      id: 'h1',
      name: '   ',
      targetPerDay: 1,
      weekdays: [1],
      createdAt: '2026-12-01',
    });
    expect(validateAndNormalizeBackup(badHabit).ok).toBe(false);

    // Duplicate habit ID
    const dupHabit = structuredClone(base);
    dupHabit.data.tracker.habits.push(
      { id: 'h1', name: 'A', targetPerDay: 1, weekdays: [1], createdAt: '2026-12-01' },
      { id: 'h1', name: 'B', targetPerDay: 1, weekdays: [2], createdAt: '2026-12-01' }
    );
    expect(validateAndNormalizeBackup(dupHabit).ok).toBe(false);

    // Orphaned completion key
    const orphanCompletion = structuredClone(base);
    orphanCompletion.data.tracker.completions['ghost:2026-12-09'] = [true];
    expect(validateAndNormalizeBackup(orphanCompletion).ok).toBe(false);

    // Bad date in override key
    const badOverrideKey = structuredClone(base);
    badOverrideKey.data.tracker.habits.push({
      id: 'h1',
      name: 'A',
      targetPerDay: 1,
      weekdays: [1],
      createdAt: '2026-12-01',
    });
    badOverrideKey.data.tracker.overrides['h1:2026-12'] = { kind: 'add', isBonus: true };
    expect(validateAndNormalizeBackup(badOverrideKey).ok).toBe(false);

    // Orphaned shield protectedDays key
    const badShield = structuredClone(base);
    badShield.data.tracker.shields = { count: 1, protectedDays: { 'ghost:2026-12-08': true } };
    expect(validateAndNormalizeBackup(badShield).ok).toBe(false);
  });

  it('rejects corrupted mood, migraine, Sumatriptan, and preference records', () => {
    const base = createBackupPayload({
      tracker: createEmptyTrackerState(),
      exportedAt: '2026-12-12T07:00:00.000Z',
    });

    // Out-of-range mood score
    const badMood = structuredClone(base) as unknown as Record<string, unknown>;
    (badMood.data as Record<string, unknown>).mood = {
      version: 1,
      entries: [
        {
          id: 'm1',
          score: 11,
          createdAt: '2026-12-09T10:00:00.000Z',
          date: '2026-12-09',
          dayOfWeek: 3,
          hourOfDay: 10,
        },
      ],
    };
    expect(validateAndNormalizeBackup(badMood).ok).toBe(false);

    // Cusp missing required note
    const badCusp = structuredClone(base) as unknown as Record<string, unknown>;
    (badCusp.data as Record<string, unknown>).migraine = {
      version: 1,
      entries: [
        {
          id: 'mig1',
          date: '2026-12-09',
          createdAt: '2026-12-09T10:00:00.000Z',
          updatedAt: '2026-12-09T10:00:00.000Z',
          status: 'cusp',
          startTime: '09:00',
        },
      ],
      medications: [],
    };
    expect(validateAndNormalizeBackup(badCusp).ok).toBe(false);

    // Migraine end earlier than start
    const badTimeframe = structuredClone(base) as unknown as Record<string, unknown>;
    (badTimeframe.data as Record<string, unknown>).migraine = {
      version: 1,
      entries: [
        {
          id: 'mig2',
          date: '2026-12-09',
          createdAt: '2026-12-09T10:00:00.000Z',
          updatedAt: '2026-12-09T10:00:00.000Z',
          status: 'yes',
          painScore: 6,
          startTime: '15:00',
          endDate: '2026-12-09',
          endTime: '14:00',
        },
      ],
      medications: [],
    };
    expect(validateAndNormalizeBackup(badTimeframe).ok).toBe(false);

    // Invalid Sumatriptan dose
    const badMed = structuredClone(base) as unknown as Record<string, unknown>;
    (badMed.data as Record<string, unknown>).migraine = {
      version: 1,
      entries: [],
      medications: [
        {
          id: 'med1',
          date: '2026-12-09',
          time: '12:00',
          doseMg: 75,
          createdAt: '2026-12-09T12:00:00.000Z',
          updatedAt: '2026-12-09T12:00:00.000Z',
        },
      ],
    };
    expect(validateAndNormalizeBackup(badMed).ok).toBe(false);

    // Invalid preferences
    const badTheme = structuredClone(base) as unknown as Record<string, unknown>;
    (badTheme.data as Record<string, unknown>).preferences = {
      theme: 'neon',
      groupByCategory: false,
    };
    expect(validateAndNormalizeBackup(badTheme).ok).toBe(false);

    const badGroup = structuredClone(base) as unknown as Record<string, unknown>;
    (badGroup.data as Record<string, unknown>).preferences = {
      theme: 'light',
      groupByCategory: 'yes',
    };
    expect(validateAndNormalizeBackup(badGroup).ok).toBe(false);

    // Invalid stress domain & score
    const badStressDomain = structuredClone(base) as unknown as Record<string, unknown>;
    (badStressDomain.data as Record<string, unknown>).stress = {
      version: 1,
      entries: [
        {
          id: 's1',
          domain: 'commute',
          score: 5,
          createdAt: '2026-12-09T10:00:00.000Z',
          date: '2026-12-09',
          dayOfWeek: 3,
          hourOfDay: 10,
        },
      ],
    };
    expect(validateAndNormalizeBackup(badStressDomain).ok).toBe(false);

    // Invalid extraTargets (negative, non-integer, dangling habit, system habit)
    for (const extraTargets of [
      { 'water:2026-12-09': -1 },
      { 'water:2026-12-09': 1.5 },
      { 'missing:2026-12-09': 1 },
      { '__mood_habit__:2026-12-09': 1 },
    ]) {
      const badExtra = structuredClone(base) as unknown as Record<string, unknown>;
      const tracker = (badExtra.data as Record<string, unknown>).tracker as Record<string, unknown>;
      (tracker.habits as Array<Record<string, unknown>>).push({
        id: 'water',
        name: 'Water',
        targetPerDay: 2,
        weekdays: [0, 1, 2, 3, 4, 5, 6],
        createdAt: '2026-12-01',
      });
      tracker.extraTargets = extraTargets;
      if ('__mood_habit__:2026-12-09' in extraTargets) {
        (tracker.habits as Array<Record<string, unknown>>).push({
          id: '__mood_habit__',
          name: 'Log Mood',
          targetPerDay: 1,
          weekdays: [0, 1, 2, 3, 4, 5, 6],
          createdAt: '2026-12-01',
          systemKind: 'mood',
        });
      }
      expect(validateAndNormalizeBackup(badExtra).ok).toBe(false);
    }

    // Valid extraTargets round-trips cleanly and strips zero entries
    const validExtra = structuredClone(base) as unknown as Record<string, unknown>;
    const validTracker = (validExtra.data as Record<string, unknown>).tracker as Record<
      string,
      unknown
    >;
    (validTracker.habits as Array<Record<string, unknown>>).push({
      id: 'water',
      name: 'Water',
      targetPerDay: 2,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      createdAt: '2026-12-01',
    });
    validTracker.extraTargets = { 'water:2026-12-09': 2, 'water:2026-12-08': 0 };
    const extraRes = validateAndNormalizeBackup(validExtra);
    expect(extraRes.ok).toBe(true);
    if (extraRes.ok) {
      expect(extraRes.value.tracker.extraTargets).toEqual({ 'water:2026-12-09': 2 });
    }

    // Duplicate journal ID & empty sanitized journal content rejected
    const dupJournal = structuredClone(base) as unknown as Record<string, unknown>;
    (dupJournal.data as Record<string, unknown>).journal = {
      version: 1,
      entries: [
        {
          id: 'j1',
          contentHtml: '<p>One</p>',
          createdAt: '2026-12-09T10:00:00.000Z',
          updatedAt: '2026-12-09T10:00:00.000Z',
          date: '2026-12-09',
          templateId: null,
        },
        {
          id: 'j1',
          contentHtml: '<p>Two</p>',
          createdAt: '2026-12-09T11:00:00.000Z',
          updatedAt: '2026-12-09T11:00:00.000Z',
          date: '2026-12-09',
          templateId: null,
        },
      ],
    };
    expect(validateAndNormalizeBackup(dupJournal).ok).toBe(false);

    const scriptOnlyJournal = structuredClone(base) as unknown as Record<string, unknown>;
    (scriptOnlyJournal.data as Record<string, unknown>).journal = {
      version: 1,
      entries: [
        {
          id: 'j-xss',
          contentHtml: '<script>alert(1)</script>',
          createdAt: '2026-12-09T10:00:00.000Z',
          updatedAt: '2026-12-09T10:00:00.000Z',
          date: '2026-12-09',
          templateId: null,
        },
      ],
    };
    expect(validateAndNormalizeBackup(scriptOnlyJournal).ok).toBe(false);

    // Duplicate stress ID rejected
    const dupStress = structuredClone(base) as unknown as Record<string, unknown>;
    (dupStress.data as Record<string, unknown>).stress = {
      version: 1,
      entries: [
        {
          id: 's1',
          domain: 'work',
          score: 5,
          createdAt: '2026-12-09T10:00:00.000Z',
          date: '2026-12-09',
          dayOfWeek: 3,
          hourOfDay: 10,
        },
        {
          id: 's1',
          domain: 'home',
          score: 4,
          createdAt: '2026-12-09T11:00:00.000Z',
          date: '2026-12-09',
          dayOfWeek: 3,
          hourOfDay: 11,
        },
      ],
    };
    expect(validateAndNormalizeBackup(dupStress).ok).toBe(false);
  });

  it('strictly rejects impossible calendar dates, Postgres CHECK length overflows, shields > 8, system-habit protectedDays, and invalid v2 medication payloads', () => {
    const base = createBackupPayload({
      tracker: {
        ...createEmptyTrackerState(),
        habits: [
          {
            id: 'h1',
            name: 'Walk',
            targetPerDay: 1,
            weekdays: [1, 2, 3],
            createdAt: '2026-12-01',
            category: 'fitness',
          },
          {
            id: MOOD_HABIT_ID,
            name: 'Log Mood',
            targetPerDay: 1,
            weekdays: [0, 1, 2, 3, 4, 5, 6],
            createdAt: '2026-12-01',
            systemKind: 'mood',
          },
        ],
        categories: ['Fitness', 'Health'],
      },
      exportedAt: new Date(Number.NaN),
    });

    // Date(NaN) falls back safely in createBackupPayload
    expect(validateAndNormalizeBackup(base).ok).toBe(true);
    const valid = validateAndNormalizeBackup(base);
    if (valid.ok) {
      // Canonicalizes case-variant habit.category to match categories
      expect(valid.value.tracker.habits[0].category).toBe('Fitness');
    }

    // Impossible calendar date
    const badDate = structuredClone(base);
    badDate.data.tracker.habits[0] = {
      ...badDate.data.tracker.habits[0],
      createdAt: '2026-02-31',
    };
    expect(validateAndNormalizeBackup(badDate).ok).toBe(false);

    // shields.count > MAX_SHIELDS (8)
    const overShields = structuredClone(base);
    overShields.data.tracker.shields = { count: 9, protectedDays: {} };
    expect(validateAndNormalizeBackup(overShields).ok).toBe(false);

    // System-habit key in shields.protectedDays
    const sysProtected = structuredClone(base);
    sysProtected.data.tracker.shields = {
      count: 1,
      protectedDays: { [`${MOOD_HABIT_ID}:2026-12-05`]: true },
    };
    expect(validateAndNormalizeBackup(sysProtected).ok).toBe(false);

    // Habit name length overflow (> 200)
    const longHabitName = structuredClone(base);
    longHabitName.data.tracker.habits[0].name = 'a'.repeat(201);
    expect(validateAndNormalizeBackup(longHabitName).ok).toBe(false);

    // Category length overflow (> 120)
    const longCat = structuredClone(base);
    longCat.data.tracker.categories = ['c'.repeat(121)];
    expect(validateAndNormalizeBackup(longCat).ok).toBe(false);

    // v2 medication intake tabletsTaken > 50 and note > 1000
    const badTablets = structuredClone(base);
    badTablets.data.migraine.intakes = [
      {
        id: 'i1',
        medicationId: 'med-paracetamol-500',
        medicationName: 'Paracetamol 500mg',
        medicationClass: 'analgesic',
        strengthLabel: '500mg',
        tabletsTaken: 51,
        ingredientTags: ['paracetamol'],
        date: '2026-12-05',
        time: '09:00',
        createdAt: '2026-12-05T09:00:00.000Z',
        updatedAt: '2026-12-05T09:00:00.000Z',
      },
    ];
    expect(validateAndNormalizeBackup(badTablets).ok).toBe(false);

    const longIntakeNote = structuredClone(badTablets);
    longIntakeNote.data.migraine.intakes[0].tabletsTaken = 1;
    longIntakeNote.data.migraine.intakes[0].note = 'n'.repeat(1001);
    expect(validateAndNormalizeBackup(longIntakeNote).ok).toBe(false);

    // codeineAlert.prescriberPlanNote > 300
    const longPlanNote = structuredClone(base);
    longPlanNote.data.migraine.codeineAlert = { prescriberPlanNote: 'p'.repeat(301) };
    expect(validateAndNormalizeBackup(longPlanNote).ok).toBe(false);

    // Journal templateId > 128
    const longTemplateId = structuredClone(base);
    longTemplateId.data.journal.entries = [
      {
        id: 'j1',
        contentHtml: '<p>hello</p>',
        plainText: 'hello',
        createdAt: '2026-12-05T09:00:00.000Z',
        updatedAt: '2026-12-05T09:00:00.000Z',
        date: '2026-12-05',
        templateId: 't'.repeat(129),
      },
    ];
    expect(validateAndNormalizeBackup(longTemplateId).ok).toBe(false);
  });

  it('rejects malformed v2 pain medication catalog items, intakes, and codeineAlert fields', () => {
    const base = createBackupPayload({
      tracker: createEmptyTrackerState(),
      exportedAt: new Date('2026-12-12T07:00:00.000Z'),
    });

    // Empty catalog falls back to default seeded catalog
    const emptyCatalog = structuredClone(base);
    emptyCatalog.data.migraine.catalog = [];
    const emptyCatalogRes = validateAndNormalizeBackup(emptyCatalog);
    expect(emptyCatalogRes.ok).toBe(true);
    if (emptyCatalogRes.ok) {
      expect(emptyCatalogRes.value.migraine.catalog.length).toBeGreaterThan(0);
    }

    // Invalid catalog item: non-object, duplicate id, invalid medicationClass, invalid timestamps
    const badCatalogCases: unknown[] = [
      ['not-an-object'],
      [
        {
          id: 'med-1',
          name: 'Med',
          medicationClass: 'invalid-class',
          strengthLabel: '50mg',
          activeIngredients: [{ name: 'sumatriptan', amountMg: 50 }],
          createdAt: '2026-12-05T09:00:00.000Z',
        },
      ],
      [
        {
          id: 'med-1',
          name: 'Med',
          medicationClass: 'triptan',
          strengthLabel: '50mg',
          activeIngredients: 'not-array',
          createdAt: '2026-12-05T09:00:00.000Z',
        },
      ],
      [
        {
          id: 'med-1',
          name: 'Med',
          medicationClass: 'triptan',
          strengthLabel: '50mg',
          activeIngredients: [{ name: 'sumatriptan', amountMg: 50 }],
          archivedAt: 'not-a-timestamp',
          createdAt: '2026-12-05T09:00:00.000Z',
        },
      ],
    ];
    for (const catalog of badCatalogCases) {
      const candidate = structuredClone(base) as unknown as Record<string, unknown>;
      (candidate.data as Record<string, Record<string, unknown>>).migraine.catalog = catalog;
      expect(validateAndNormalizeBackup(candidate).ok).toBe(false);
    }

    // Invalid intake: non-object, bad doseMg, non-array ingredientTags, invalid date/time/createdAt
    const validIntake = {
      id: 'i1',
      medicationId: 'med-1',
      medicationName: 'Sumatriptan',
      medicationClass: 'triptan',
      strengthLabel: '50mg',
      tabletsTaken: 1,
      ingredientTags: ['sumatriptan'],
      date: '2026-12-05',
      time: '09:00',
      createdAt: '2026-12-05T09:00:00.000Z',
      updatedAt: '2026-12-05T09:00:00.000Z',
    };
    const badIntakeCases: unknown[] = [
      ['not-an-object'],
      [{ ...validIntake, doseMg: -5 }],
      [{ ...validIntake, ingredientTags: 'sumatriptan' }],
      [{ ...validIntake, date: 'bad-date' }],
      [{ ...validIntake, time: '99:99' }],
      [{ ...validIntake, createdAt: 'not-iso' }],
      [validIntake, { ...validIntake }], // duplicate id
    ];
    for (const intakes of badIntakeCases) {
      const candidate = structuredClone(base) as unknown as Record<string, unknown>;
      (candidate.data as Record<string, Record<string, unknown>>).migraine.intakes = intakes;
      expect(validateAndNormalizeBackup(candidate).ok).toBe(false);
    }

    // Invalid codeineAlert: non-object, bad snoozedUntil, non-string prescriberPlanNote
    for (const codeineAlert of [
      'bad',
      { snoozedUntil: 'not-a-date' },
      { prescriberPlanNote: 123 },
    ]) {
      const candidate = structuredClone(base) as unknown as Record<string, unknown>;
      (candidate.data as Record<string, Record<string, unknown>>).migraine.codeineAlert =
        codeineAlert;
      expect(validateAndNormalizeBackup(candidate).ok).toBe(false);
    }
  });

  it('rejects malformed stress and journal backup sections and entries', () => {
    const base = createBackupPayload({
      tracker: createEmptyTrackerState(),
      exportedAt: '2026-12-12T07:00:00.000Z',
    });

    const validStress = {
      id: 's1',
      domain: 'work',
      score: 5,
      createdAt: '2026-12-05T09:00:00.000Z',
      date: '2026-12-05',
      dayOfWeek: 6,
      hourOfDay: 9,
    };
    const badStressSections: unknown[] = [
      'not-object',
      { version: 2, entries: [] },
      { version: 1, entries: 'not-array' },
      { version: 1, entries: ['not-object'] },
      { version: 1, entries: [{ ...validStress, domain: 'school' }] },
      { version: 1, entries: [{ ...validStress, score: 11 }] },
      { version: 1, entries: [{ ...validStress, dayOfWeek: 7 }] },
      { version: 1, entries: [{ ...validStress, hourOfDay: 24 }] },
      { version: 1, entries: [{ ...validStress, note: { text: '   ' } }] },
      { version: 1, entries: [validStress, { ...validStress }] },
    ];
    for (const stress of badStressSections) {
      const candidate = structuredClone(base) as unknown as Record<string, unknown>;
      (candidate.data as Record<string, unknown>).stress = stress;
      expect(validateAndNormalizeBackup(candidate).ok).toBe(false);
    }

    const validJournal = {
      id: 'j1',
      contentHtml: '<p>Entry</p>',
      createdAt: '2026-12-05T09:00:00.000Z',
      updatedAt: '2026-12-05T09:00:00.000Z',
      date: '2026-12-05',
      templateId: null,
    };
    const badJournalSections: unknown[] = [
      'not-object',
      { version: 2, entries: [] },
      { version: 1, entries: 'not-array' },
      { version: 1, entries: ['not-object'] },
      { version: 1, entries: [{ ...validJournal, contentHtml: '<p>   </p>' }] },
      { version: 1, entries: [{ ...validJournal, createdAt: 'bad' }] },
      { version: 1, entries: [{ ...validJournal, date: 'bad' }] },
      { version: 1, entries: [{ ...validJournal, templateId: 42 }] },
      { version: 1, entries: [validJournal, { ...validJournal }] },
    ];
    for (const journal of badJournalSections) {
      const candidate = structuredClone(base) as unknown as Record<string, unknown>;
      (candidate.data as Record<string, unknown>).journal = journal;
      expect(validateAndNormalizeBackup(candidate).ok).toBe(false);
    }
  });
});
