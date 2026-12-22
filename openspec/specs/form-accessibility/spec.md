# form-accessibility Specification

## Purpose

Ensures every interactive form field control across the application exposes unique, descriptive identification attributes and explicit label associations without duplicate IDs across repeated items.

## Requirements

### Requirement: Unique identification and naming on all form field controls
The system SHALL assign both a non-empty, unique `id` attribute and a descriptive `name` attribute to every rendered form field element (`input`, `select`, and `textarea`) across all views, modals, inline popovers, editors, and sign-in/import controls, while keeping existing validation, submission behavior, visual styling, and persisted records and historical data untouched.

#### Scenario: Habit creation and editing modal controls expose id and name attributes
- **WHEN** the user opens the habit form modal in create mode or edit mode (including for a standard habit or the built-in Mood Habit)
- **THEN** every rendered `<input>`, `<select>`, and `<textarea>` control in the modal (habit name, daily target, category selector, custom category input, optional note textarea, schedule radio options, and pause resume-date input when shown) exposes a unique non-empty `id` attribute and a descriptive `name` attribute

#### Scenario: Summary filter and mood check-in controls expose id and name attributes
- **WHEN** the user views the visual summary heatmap filter and Today's mood check-in form
- **THEN** the heatmap filter `<select>` and the optional mood check-in note `<input>` each expose a unique non-empty `id` attribute and a descriptive `name` attribute

#### Scenario: Existing form behavior, styling, and persisted records remain intact
- **WHEN** the user creates, edits, filters, reschedules, pauses, or logs habits and moods through the updated form controls and reloads the page
- **THEN** validation, submission behavior, visual layout, and all existing persisted records (cloud and local cache) and historical data remain unchanged

### Requirement: Unique control identifiers across repeated lists and cards
The system SHALL generate distinct `id` attributes for form controls rendered inside repeated lists or cards so that simultaneously rendered or expanded items never share a duplicate `id` in the document.

#### Scenario: Multiple habit cards open Move day popovers simultaneously without duplicate IDs
- **WHEN** two or more scheduled set-day habit cards have their inline "Move day" form open at the same time
- **THEN** each card's target-date `<input>` exposes a distinct `id` attribute with zero duplicate `id` values in the document

#### Scenario: Repeated mood entry inline editors generate per-entry unique IDs
- **WHEN** a day displays multiple logged mood entries and the user opens inline score or note editors on entries
- **THEN** each rendered score `<select>` and note `<input>` receives an `id` unique to that mood entry item without colliding with other controls on the page

### Requirement: Explicit label association for every form field control
The system SHALL associate every rendered form field element (`input`, `select`, and `textarea`) with a `<label>` element whose `htmlFor` attribute matches that control's `id`, using visually hidden screen-reader-only labels where the visual design omits visible label text.

#### Scenario: Visible form labels match their control IDs
- **WHEN** a form control with a visible `<label>` is rendered in the habit modal, category selector, lifecycle pause controls, habit card move-day popover, or heatmap filter
- **THEN** the `<label>` carries an `htmlFor` attribute equal to the associated control's `id` and resolves to that control by accessible label text

#### Scenario: Compact inline controls without visible label text expose matching screen-reader labels
- **WHEN** compact inline controls without visible label text are rendered (custom category input, mood check-in optional note input, inline mood score selector, and inline mood entry note input)
- **THEN** each control is paired with a visually hidden `<label>` whose `htmlFor` matches the control's `id`, preserving its accessible name without altering visual layout
