# theme-mode Spec Delta

## MODIFIED Requirements

### Requirement: Manual light/dark theme toggle with persistence
The system SHALL provide an accessible theme toggle control in the application header that switches between light and dark themes immediately and persists the user's explicit selection in Supabase Postgres (`user_preferences.theme`) backed by a browser `localStorage` read cache across page reloads and signed-in devices.

#### Scenario: Toggle from light mode to dark mode
- **WHEN** the user is in light mode and activates the theme toggle button in the header
- **THEN** the app switches immediately to dark mode (`data-theme="dark"`) and saves the choice so reloading the page stays in dark mode

#### Scenario: Saved preference overrides system preference on reload
- **WHEN** the user's OS prefers dark mode, the user switches to light mode, and then reloads the page
- **THEN** the app loads in light mode using the saved preference

#### Scenario: Graceful fallback when storage is unavailable
- **WHEN** `localStorage` throws an error on read or write
- **THEN** the theme toggle still works in memory for the current session without crashing the app
