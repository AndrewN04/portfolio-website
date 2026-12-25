# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Employers, collaborators, and other developers who want to see Andrew Nguyen's work and get in touch. They may be on a phone, and they may not know what a server rack is.

## Product Purpose

a04.dev is the portfolio of Andrew Nguyen, a Full Stack Developer working on web development, AI, and IT projects. It shows Andrew's skills and projects and gives visitors a way to make contact. It works when a visitor understands the rack within seconds, can read its labels on a phone, and finds the projects or the contact form.

## Capabilities and Constraints

- One screen with no page scroll. A 3D server rack, drawn with three.js, holds four servers: About, Skills, Projects, and Contact.
- Each server is a link that opens its section as a VM window, a native `<dialog>`. The URL hash (`#about`, `#skills`, `#projects`, `#contact`) says which window is open, so every section has its own address.
- A flat HTML rack with the same four links shows while the 3D rack loads, and stays when WebGL is missing.
- A word made of particles starts as A04, then cycles through Developer, Designer, and Innovator.
- The top bar holds only the logo and the site name. There is no CV link and no location line.
- Projects link to their public GitHub repositories. A04 Agent has no public link and is marked "In development".
- The contact form posts from the browser to Web3Forms. When testing, mock the request and never send a real message.

## Brand Commitments

- **Identity:** a homelab console on a black canvas, with one accent colour for each VM. `DESIGN.md` holds the values.
- **Personality:** practical and exact, like well-labelled equipment.
- **Voice:** plain, short, and factual, with no hype. About and Contact speak in the first person.
- **Vocabulary:** homelab terms label the equipment ("VM 102", "running", "Shut down"). Section names stay ordinary.
- **Names:** the site is a04.dev. The support copilot project is A04 Agent.

## Anti-references

- A terminal or code editor theme with shell prompts, typed-out text, or syntax colours.
- A long scrolling landing page.
- A generic marketing page with stock images, testimonials, big numbers, or rows of matching cards.

## Evidence on Hand

- Projects and their status are in `app/lib/projects.ts`, skills are in `app/lib/skills.ts`, and icon credits are in `public/ICONS.md`.
- There are no project screenshots, metrics, testimonials, or client names. Do not invent any, and do not describe unfinished work as done.

## Product Principles

1. The rack is the navigation. Every section is one click from the landing screen.
2. Say only what is true, and label unfinished work as unfinished.
3. The 3D is optional. Everything works from the flat rack and by keyboard.
4. The visitor controls motion with the Pause motion toggle.
5. Readability comes before decoration.

## Accessibility & Inclusion

The floor is WCAG 2.2 AA, 44px touch targets on coarse pointers, text at 11px or larger, and a visible amber focus ring. Esc closes a window and returns focus to where it was. The layout works at 320px wide.
