# Spec Delta

## ADDED Requirements

### Requirement: Adjust Daily Target Without Altering Historic Records
The application MUST allow a user to increase or decrease a habit's times per day without modifying or deleting existing historic completion records.

#### Scenario: Increase times per day preserves past records
- **GIVEN** a habit has historic completion records from previous days with a prior daily target
- **WHEN** the user increases the habit's times per day
- **THEN** the habit's daily target updates for current/upcoming tracking
- **AND** existing historic completion records remain unchanged

#### Scenario: Decrease times per day preserves past completion counts
- **GIVEN** a habit has a historic day where the user completed it 3 times
- **WHEN** the user decreases the habit's times per day (for example, to 2 or 1)
- **THEN** the existing historic record of 3 completions on that past date is preserved without deletion or retroactive mutation

## MODIFIED Requirements

### Requirement: Habit editing and deletion
The system SHALL allow the user to edit an existing habit's name, daily target count, or recurring weekday schedule, and to delete an existing habit after confirmation.

#### Scenario: Edit a habit's daily target
- **WHEN** the user updates an existing habit's daily target from `2` to `3`
- **THEN** the system updates the habit's daily target for current and upcoming days (`3` checkable slots) while preserving all existing historic completion records and their prior targets unchanged

#### Scenario: Delete a habit with confirmation
- **WHEN** the user initiates deletion of a habit and confirms the prompt
- **THEN** the system removes the habit and its associated daily logs and overrides from the tracker
