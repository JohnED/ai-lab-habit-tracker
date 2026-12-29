# responsive-dashboard-layout Specification

## Purpose

Defines responsive desktop and mobile layout, alignment, spacing, touch-target, and WCAG AA contrast standards across the habit tracker dashboard so daily check-ins remain legible and uncluttered on all screen sizes.

## Requirements

### Requirement: Single-line mobile date header above navigation controls
On narrow mobile viewports (`<= 640px`), the system SHALL display the active date and `Today` indicator on a dedicated row above the `< Prev`, `Today`, and `Next >` navigation buttons so the date label never wraps onto multiple narrow lines.

#### Scenario: Viewing the date navigation bar on a 390px mobile viewport
- **WHEN** the user opens the dashboard on a `390px`-wide viewport
- **THEN** the active date label renders on a single unbroken line above the navigation controls without vertical word stacking

### Requirement: Stacked mobile visual summary and aligned desktop filter
On narrow mobile viewports (`<= 640px`), the system SHALL stack the daily completion ring above the 12-week heatmap so the heading and heatmap grid span the available card width without horizontal clipping. On desktop viewports, the system SHALL align the `All Habits` filter control cleanly with the summary header without leaving an unbalanced gap.

#### Scenario: Viewing the 12-week summary on mobile
- **WHEN** the user opens the dashboard on a `390px`-wide viewport
- **THEN** the completion ring sits above the `Last 12 weeks` section, the heading does not stack word-by-word, and all 12 weeks of the heatmap are visible within the card

#### Scenario: Viewing the 12-week summary on desktop
- **WHEN** the user opens the dashboard on a `1280px`-wide viewport
- **THEN** the completion ring, 12-week heatmap, and `All Habits` filter align cleanly across the summary card

### Requirement: Clear 30-day sparkline bars and selected-day highlight
The system SHALL render the 30-day trend strips with clearly distinguishable empty-day bars and a proportional selected-day highlight that does not protrude unevenly above empty bars on desktop or clip on mobile.

#### Scenario: Viewing empty 30-day strips on desktop and mobile
- **WHEN** a user views the 30-day strips with no entries logged for the period
- **THEN** empty-day bars are visibly distinct from the card surface and the selected-day highlight aligns proportionally with the bar height

### Requirement: Consistent full-width mobile check-in note inputs
On narrow mobile viewports (`<= 640px`), the system SHALL render note inputs in `Mood Check-In`, `Stress Check-Ins`, and `Pain Medications` at full container width with their primary submit buttons placed cleanly below, preventing placeholder truncation.

#### Scenario: Viewing Mood Check-In and Pain Medications on mobile
- **WHEN** the user opens the dashboard on a `390px`-wide viewport
- **THEN** the `Mood Check-In` note input and `Pain Medications` optional note input each span full width above their respective submit buttons without truncating placeholder text

### Requirement: Balanced habit card spacing and board header alignment
The system SHALL provide balanced vertical spacing inside habit cards between the category badge, check-in slot, and `Edit` footer, and SHALL align the `Group by category` toggle cleanly with the habit board section on desktop and mobile.

#### Scenario: Viewing habit cards on desktop and mobile
- **WHEN** the user views scheduled habit cards on the day board
- **THEN** each card's category badge, check-in slot, and `Edit` action have clear visual separation and the `Group by category` toggle aligns with the board container

### Requirement: WCAG AA contrast and mobile touch targets across dashboard controls
The system SHALL maintain WCAG AA text contrast (`>= 4.5:1`) for muted captions, ring percentage labels, and secondary text in both light and dark themes using defined CSS design tokens, and SHALL ensure interactive controls in the Journal formatting toolbar meet the `>= 24px` mobile touch-target minimum.

#### Scenario: Inspecting muted text and Journal toolbar controls
- **WHEN** the user views the dashboard in light or dark mode on desktop or mobile
- **THEN** muted captions and ring labels meet WCAG AA contrast (`>= 4.5:1`) via `src/styles/tokens.css` tokens, and every Journal formatting toolbar button is at least `24px × 24px`
