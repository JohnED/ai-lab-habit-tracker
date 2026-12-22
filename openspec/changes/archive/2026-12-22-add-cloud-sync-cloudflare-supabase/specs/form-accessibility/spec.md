# form-accessibility Spec Delta

## MODIFIED Requirements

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
