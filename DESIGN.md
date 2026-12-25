# Design System: a04.dev

## Overview

A homelab console on one black screen. A 3D server rack is the navigation, and each of its four servers opens a section in a VM window styled after the Proxmox console. The rack and the particle word are the showpieces. Everything around them is flat, quiet, and labelled like equipment.

Values come from `app/globals.css` (tokens, sizes, breakpoints), `app/layout.tsx` (fonts), and `app/lib/vms.ts` (VM numbers and accents).

## Colors

| Token | Value | Use |
| --- | --- | --- |
| `--canvas` | `#050505` | Page background |
| `--plane` | `#0d0d0f` | Window body |
| `--plane-raised` | `#141417` | Title bar, hovered rows and buttons |
| `--plane-sunk` | `#09090b` | Resource tree, project list, chips, form panel |
| `--text` | `#f2f1ec` | Main text |
| `--text-muted` | `#a6a5a0` | Secondary text |
| `--text-dim` | `#7c7b77` | Small labels, never on raised or tinted rows |
| `--edge` | `#26262b` | Rules and quiet borders |
| `--edge-strong` | `#5c5c63` | Window and button borders |
| `--tape`, `--tape-ink` | `#ece6d6`, `#121212` | Label tape on the rack |
| `--z0` cream | `#f2f1ec` | About, VM 100 |
| `--z1` amber | `#ffb547` | Skills, VM 101 |
| `--z2` coral | `#ff7a59` | Projects, VM 102 |
| `--z3` sky | `#7cc4ff` | Contact, VM 103 |

- A server, its window, and its row in the resource tree take the VM's colour: `--accent` in CSS, `hex` in `app/lib/vms.ts` for the 3D rack.
- Amber also marks focus, selected text, and "In development". Coral also marks errors, and sky marks success.
- The moving pastel gradient belongs to the particle word and appears nowhere else.

## Typography

- **Archivo** sets headings and body text. Display text is weight 800 at width 125; project titles and the contact line use width 118.
- **Martian Mono** is for data and equipment labels: VM numbers, rack labels, status, repository paths, and counts. Use it through `--mono`.
- The name, `clamp(2.1rem, 6.4vw, 6rem)`, leads the landing screen. The particle word supports it.
- Window headings are `clamp(2rem, 4.2vw, 3.4rem)`. Paragraphs use `--text-muted`, a line height of about 1.6, and at most 62ch.

## Layout

- The screen is a top bar, a main area, and a status bar. The page does not scroll; a window scrolls inside itself. Under 560px of height the page scrolls instead of clipping.
- Content is at most 1600px wide, with gutters of `clamp(16px, 4vw, 56px)`.
- From 900px, the introduction sits left of the rack and windows use two columns. Below that they stack, and the project list becomes a menu button.
- Under 768px, a window fills the screen and its resource tree becomes four tabs.
- Under 521px, the close button shows only an X and the status line is hidden.

## Shapes and depth

Corners are 12px on windows, 10px on the form panel, 8px on lists, and 6px on buttons, chips, and fields. Depth comes from surface steps and 1px borders. Only windows and the small-screen project menu cast a shadow, and an open window dims and blurs the page behind it.

## Components

- **3D rack:** fixed angle, 11 units: patch panel, switch, brush strip, and four servers. Each server has its name on label tape and its VM number on a small display, with a real link over its face. Hover or focus slides the server out, frames it in its accent (at least 2px), and names it in the hint under the rack.
- **Flat rack:** the same four links as HTML rows, cross-faded to the 3D rack once it is ready.
- **VM window:** up to 1120px wide, and as tall as its content between 520px and 740px. It has a title bar (VM number, name, state, Shut down), a 212px resource tree, and a scrolling body.
- **Status bar:** a task line on the left; Pause motion, GitHub, LinkedIn, and the copyright on the right.
- **Buttons:** 44px high; quiet and icon buttons are 40px with a mouse and 44px on touch. A window has at most one filled cream button, for its main action. The rest are outlined.
- **Chips:** 32px high. Icons in Skills are grey until hovered.
- **Project list:** a filled coral dot has a repository; a hollow one is in development.
- **Form fields:** a visible label above and a `#68686f` border. An error says what happened, that the text is kept, and where else to write.
- **Cursor:** a hollow amber diamond that trails the mouse. It is hidden on touch, over servers, while a window is open, and while motion is paused.

## Motion

- Motion follows the Pause motion toggle in the status bar, not the operating system's reduced-motion setting. The choice is stored in `localStorage` as `a04-motion-paused`; code reads it from `app/lib/motion-pref.ts`. The system setting only switches off small CSS effects such as hover fades.
- While paused, the particles and rack lights hold still, servers jump to their end position, projects change without sliding, and windows only fade.
- There is no animation library. The interface uses CSS and the Web Animations API; the rack and the particles run in their own three.js loops.
- Windows and projects arrive with `cubic-bezier(0.16, 1, 0.3, 1)` in 300 to 420ms. Hover colours change in 200ms.

## Do's and Don'ts

- **Do** build on the `#050505` canvas with the four VM accents (cream, amber, coral, sky), Archivo, and Martian Mono.
- **Do** keep the 2px amber focus ring on every control. Servers in the 3D rack use their accent frame instead.
- **Do** make new motion follow the Pause motion toggle, and make every feature work from the flat rack and by keyboard.
- **Don't** add page scroll, top bar links, a CV link, or a location line.
- **Don't** add a fifth accent, or use a VM's colour as decoration.
- **Don't** set headings or paragraphs in Martian Mono.
- **Don't** add an animation library.
