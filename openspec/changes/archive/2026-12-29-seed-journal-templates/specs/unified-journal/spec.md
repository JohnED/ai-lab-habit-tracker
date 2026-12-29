## MODIFIED Requirements

### Requirement: Extensible Template Support for Journal Entries
The system SHALL persist an optional nullable `templateId` on standalone journal entries and offer a template selector defaulting to `Blank / Freeform` (`null`) plus five static starter templates using only allowlisted safe HTML tags. Selecting a template SHALL copy its sanitized starter HTML into the composer, confirming before replacing unsaved text, while keeping existing `null` or unknown `templateId` entries intact.

#### Scenario: Create a freeform journal entry with template-ready schema
- **GIVEN** the standalone journal composer is in its default `Blank / Freeform` template state
- **WHEN** the user creates a standalone journal entry
- **THEN** the persisted record includes `templateId: null` alongside the sanitized formatted content and write-time timestamps

#### Scenario: Copy starter template markup into an empty composer on select
- **GIVEN** the standalone journal composer is empty
- **WHEN** the user selects one of the five starter templates (`expressive-writing`, `cbt-thought-record`, `interstitial-journaling`, `bullet-rapid-log`, or `stoic-reflection`)
- **THEN** the template's sanitized starter HTML (containing only allowlisted tags `p`, `strong`, `em`, `u`, `ul`, `ol`, `li`) is inserted into the composer
- **AND** saving the entry persists the selected `templateId` metadata on the saved `JournalEntry`

#### Scenario: Confirm or cancel before replacing unsaved composer text
- **GIVEN** the standalone journal composer already contains unsaved text
- **WHEN** the user selects a different template from the template selector
- **THEN** the system prompts for explicit confirmation before replacing the composer content
- **AND** confirming replaces the composer content with the newly selected template's starter HTML and updates the active `templateId`
- **AND** cancelling leaves the existing unsaved composer text and previous `templateId` selection intact

#### Scenario: Adversarial trace for historical preservation and idempotent hydration
- **GIVEN** persisted storage contains historical standalone journal entries with `templateId: null`, entries with seeded template IDs (such as `cbt-thought-record`), and an entry with an unknown future `templateId`, alongside existing Mood, Work Stress, Home Stress, and Migraine entries
- **WHEN** the application hydrates from storage, edits a historical `templateId: null` entry, and exports then re-imports the JSON backup twice in sequence
- **THEN** every historical entry retains its original `createdAt`, `date`, and `templateId` without retroactive mutation, repeated backup export/import reaches an exact idempotent fixed point with zero duplicates, and all tracker score rules remain unaffected
