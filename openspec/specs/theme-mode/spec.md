# theme-mode Specification
## Purpose

Provides light and dark visual themes that default to the user's operating system color scheme on first visit, can be toggled from the header, and persist locally in the browser.

## Requirements
### Requirement: Initial theme detection from system preference
The system SHALL initialize the visual theme to dark mode when the user's operating system prefers a dark color scheme and no saved theme preference exists, and SHALL default to light mode otherwise.

#### Scenario: First visit with OS dark mode enabled
- **WHEN** the user loads the app for the first time with no saved theme preference and `prefers-color-scheme: dark` matches
- **THEN** the app renders in dark mode (`data-theme="dark"`)

#### Scenario: First visit with OS light mode or no preference
- **WHEN** the user loads the app for the first time with no saved theme preference and `prefers-color-scheme: dark` does not match
- **THEN** the app renders in light mode (`data-theme="light"`)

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

### Requirement: Dark-mode palette and heatmap contrast
The system SHALL provide dark-mode design tokens covering surfaces, typography, borders, badges, modal backdrops, native form controls, and all five heatmap intensity states so every interactive element remains legible and distinguishable in dark mode.

#### Scenario: Heatmap levels remain distinct in dark mode
- **WHEN** the app is in dark mode
- **THEN** unscheduled, zero-completion, low, mid, and full heatmap cells render with dark-appropriate contrasting colors and native controls respect dark `color-scheme`
