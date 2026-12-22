# habit-notes Specification

## Purpose

Allows each habit to store and display at most one optional text note that can be created, edited, deleted, and persisted locally across browser reloads.

## Requirements

### Requirement: Single Habit Note Management
The system SHALL allow each habit to store at most one optional text note that can be created, edited, and deleted, persisted in Supabase Postgres (`habits.note`) with a browser `localStorage` read cache.

#### Scenario: Create and persist a note on a habit
- **GIVEN** a habit exists without a note
- **WHEN** the user enters note text and saves it
- **THEN** the habit displays that single note and persists it across page reloads

#### Scenario: Edit an existing habit note
- **GIVEN** a habit already has a saved note
- **WHEN** the user edits the note text and saves changes
- **THEN** the habit replaces the previous note text with the updated text and persists the change

#### Scenario: Delete an existing habit note
- **GIVEN** a habit currently has a saved note
- **WHEN** the user deletes or clears the note
- **THEN** the note is removed from the habit and no longer appears after a page reload
