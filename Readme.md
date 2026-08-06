# Interactive Kanban Board

**A lightweight, frameworkless task management board — built for speed, not bloat.**

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6%2B-F7DF1E?logo=javascript&logoColor=black)

---

## Overview

Designed to eliminate the performance bloat of modern front-end frameworks, this application provides a streamlined, highly responsive, and frameworkless task management solution. It delivers a polished dark-mode interface centered around a classic three-column Kanban workflow, empowering users to seamlessly organize, track, and update tasks with real-time counters, hover-activated card controls, inline editing, and robust local storage persistence.

### Key Features

- **Zero Dependencies** — No frameworks, no build step, no `node_modules`. Just open it and go.
- **Three-Column Workflow** — Structured `To Do` → `In Progress` → `Done` layout with real-time task counter badges.
- **Hover-Activated Card Controls** — Edit and Delete actions reveal on hover, keeping the UI clean at rest.
- **Inline Card Editing** — Update a task's title and priority (`High` / `Medium` / `Low`) directly on the card, with keyboard shortcuts (`Enter` to save, `Escape` to cancel) and auto-commit on outside click.
- **Persistent State** — Every change is synced automatically to the browser's LocalStorage, so your board survives a refresh or a closed tab.
- **Dark-Mode by Default** — A refined, low-glare interface built on a consistent design-token system.
- **Fully Responsive** — Layout adapts gracefully across desktop and mobile viewports.

---

## The Problem

Standard lightweight task management tools often rely on heavy third-party front-end frameworks that cause unnecessary bloat, or they lack essential modern UX features like seamless state persistence, inline card editing, and responsive dark-mode styling.

## The Solution

- **Zero Dependencies**: Built entirely with pure HTML5, CSS3, and Vanilla JavaScript for maximum performance, instant load times, and a completely frameworkless architecture.
- **Intuitive Workflow**: Features a structured three-column layout (`To Do`, `In Progress`, `Done`) with real-time task counter badges and layout stability.
- **Seamless Card Interactions**: Equipped with hover-reveal action controls, inline editing for titles and priorities, and robust local storage state persistence across sessions.

---

## Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| **HTML5** | Markup | Semantic markup and structured component hierarchy |
| **CSS3** | Styling | Custom design tokens, dark-mode aesthetics, Flexbox layouts, and custom-styled priority badges |
| **JavaScript (ES6+)** | Scripting & Logic | Pure DOM manipulation, dynamic event delegation, and robust state management |

---

## Getting Started

### Prerequisites

- A modern web browser (Chrome, Firefox, Edge, or Safari)
- [VS Code](https://code.visualstudio.com/) with the [Live Server](https://marketplace.visualstudio.com/items?itemName=ritwickdey.LiveServer) extension (recommended), or any local static file server

### 1. Clone the repository

```bash
git clone https://github.com/your-username/interactive-kanban-board.git
cd interactive-kanban-board
```

### 2. Run it locally

**Option A — VS Code Live Server (recommended)**

1. Open the project folder in VS Code.
2. Right-click `index.html` in the file explorer.
3. Select **"Open with Live Server."**
4. Your default browser will open the app at `http://127.0.0.1:5500` (or similar), with hot-reload on save.

**Option B — Open directly in the browser**

Since the project has zero dependencies and no build step, you can simply double-click `index.html` to open it directly in your browser.

**Option C — Any local static server**

```bash
# Using Python 3
python -m http.server 8000

# Using Node's http-server (if installed globally)
npx http-server .
```

Then navigate to `http://localhost:8000` (or the port shown in your terminal).

> No `npm install` required — there are no dependencies to install.

---

## Project Folder Structure

```
interactive-kanban-board/
├── index.html      # Semantic markup: header, three-column board, card & form templates
├── styles.css       # Design tokens, dark-mode theme, Flexbox layout, component styling
├── app.js           # State management, rendering, event delegation, LocalStorage sync
└── README.md         # Project documentation
```

---

## Architecture & Best Practices

- **Pure Event Delegation** — Rather than attaching listeners to every individual card or button, the app binds a small number of listeners at the board and document level and resolves the actual target via `event.target.closest(...)`. This keeps the DOM lightweight and means dynamically added/removed cards never need manual listener wiring.
- **Single Source of Truth State** — All task data lives in one in-memory `state` array. The DOM is a rendered *view* of that state, not the state itself — every mutation flows through a small set of functions (`saveState`, `renderTaskCard`, `restoreCardView`) rather than being edited ad hoc across the codebase.
- **LocalStorage Synchronization** — State changes are persisted immediately via the browser's LocalStorage API, and rehydrated on load, so a task board survives page refreshes and browser restarts without any backend.
- **Clean Separation of Concerns** — Structure (`index.html`), presentation (`styles.css`), and behavior (`app.js`) are kept fully independent, with styling driven by CSS custom properties (design tokens) rather than inline styles or JS-managed classes wherever possible.
- **Accessibility-Conscious Markup** — Semantic HTML5 elements, ARIA labeling on interactive controls, and keyboard-accessible inline editing (`Enter` / `Escape`) are treated as first-class requirements, not an afterthought.

---

## License

This project is licensed under the [MIT License](LICENSE).

## Acknowledgments

- Built with nothing but the browser platform — no frameworks, no bundlers, no dependencies.
- Inspired by the clean, focused workflow of tools like Linear and Trello.