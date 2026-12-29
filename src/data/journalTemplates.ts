export interface JournalTemplateOption {
  readonly id: string | null;
  readonly label: string;
  readonly description: string;
  readonly starterHtml: string;
}

export const JOURNAL_TEMPLATES: readonly JournalTemplateOption[] = [
  {
    id: null,
    label: 'Blank / Freeform',
    description: 'Start with a blank journal entry.',
    starterHtml: '',
  },
  {
    id: 'expressive-writing',
    label: 'Expressive Writing',
    description: 'Open reflection on thoughts, emotions, and what is on your mind.',
    starterHtml:
      '<p><strong>What is on my mind right now?</strong></p><p></p><p><strong>What emotions am I noticing?</strong></p><p></p><p><strong>What feels most important to understand or release?</strong></p><p></p>',
  },
  {
    id: 'cbt-thought-record',
    label: 'CBT Thought Record',
    description: 'Examine an automatic thought, weigh the evidence, and reframe it.',
    starterHtml:
      '<p><strong>Situation:</strong> </p><p><strong>Automatic thought:</strong> </p><p><strong>Emotions &amp; intensity:</strong> </p><p><strong>Evidence for / against:</strong></p><ul><li>For: </li><li>Against: </li></ul><p><strong>Balanced perspective:</strong> </p>',
  },
  {
    id: 'interstitial-journaling',
    label: 'Interstitial Journaling',
    description:
      'Quick transition check-in between tasks to clear your head and set the next step.',
    starterHtml:
      '<p><strong>What I just finished:</strong> </p><p><strong>How I am feeling / energy level:</strong> </p><p><strong>Next small step:</strong> </p>',
  },
  {
    id: 'bullet-rapid-log',
    label: 'Bullet Rapid Log',
    description: 'Capture tasks, events, and quick notes in a structured list.',
    starterHtml:
      '<p><strong>Tasks</strong></p><ul><li></li></ul><p><strong>Events</strong></p><ul><li></li></ul><p><strong>Notes</strong></p><ul><li></li></ul>',
  },
  {
    id: 'stoic-reflection',
    label: 'Stoic Reflection',
    description: 'Review what is within your control, what went well, and what to improve.',
    starterHtml:
      '<p><strong>What is within my control right now?</strong></p><p></p><p><strong>What went well today?</strong></p><p></p><p><strong>What can I do better next time?</strong></p><p></p>',
  },
] as const;

export function getJournalTemplateById(id: string | null | undefined): JournalTemplateOption {
  const normalized = typeof id === 'string' && id.trim().length > 0 ? id.trim() : null;
  return JOURNAL_TEMPLATES.find((t) => t.id === normalized) ?? JOURNAL_TEMPLATES[0];
}
