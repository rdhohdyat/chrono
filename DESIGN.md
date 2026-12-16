# Chrono Design Direction

Dial: ENERGY 2 / RHYTHM 2 / MOTION 1

## Identity & Mood
Warm Studio Paper (Editorial Production Desk). Chrono is a personal desktop video-content scheduling workbench. It feels like a quiet, tactile studio cue sheet on warm paper: crisp editorial typography, hairline structural rules, deep charcoal ink, and one deliberate vermilion accent reserved strictly for primary actions and today's cue marker.

## Verified Palette (WCAG AA Computed)
- Paper Canvas: `#F5F2EB` (primary ink `#1C1917` = 15.64:1, secondary ink `#57534E` = 6.82:1)
- Ivory Surface: `#FFFDF9` (primary ink `#1C1917` = 17.21:1, secondary ink `#57534E` = 7.51:1, muted ink `#6B655E` = 5.67:1)
- Warm Linen Tint: `#EFECE4` (subtle table/calendar header separation)
- Structural Hairline Rule: `#DDD7CC` (dividers and calendar grid lines)
- Interactive Control Border: `#8C8478` (3.63:1 non-text contrast on `#FFFDF9`)
- Deliberate Accent (Studio Vermilion): `#B53820` (white text = 5.91:1; hover `#992D18`; text on ivory `#A63019` = 6.76:1; soft tint `#FDF2EF`)
- Semantic Statuses (paired with text label and distinct icon, never color alone):
  - Draft: `#854D0E` on `#FEF9C3` (6.38:1)
  - Ready: `#1E3A5F` on `#EEF4FA` (10.38:1)
  - Posted: `#166534` on `#EAF7EE` (6.46:1)
  - Danger: `#991B1B` on `#FEF2F2` (7.60:1)

## Typography
- Display (Wordmark, Month Title, Dialog Titles): `"Georgia", "Iowan Old Style", "Palatino Linotype", serif` (print-editorial authority, offline-safe on Windows)
- UI Body & Controls: `"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif` (clear native Windows readability with `tabular-nums` for clocks and counts)
- Technical Tokens (literal filenames like `tiktok.txt` and timecodes like `18:00`): `"Cascadia Mono", "Consolas", monospace`

## Radius & Elevation Rules
- Surfaces & Dialogs: `8px` (`rounded-lg`)
- Buttons, Inputs, Tabs: `6px` (`rounded-md`)
- Status Tags & Event Strips: `4px` (`rounded`)
- Flat ground plane: sidebar, calendar, and list rows carry zero shadows. Elevation shadows appear only on floating layers (DetailDrawer, Modals, Dropdown Menus, Toasts).
- Motion (MOTION 1): crisp hover/focus/active transitions only, zero decorative loops, zero stacked glassmorphism blur.
