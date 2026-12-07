# FPT 3 Da Nang · FTC Team #25152

Official website for **F3DN (Team 25152)** — FIRST Tech Challenge robotics team from FPT High School Da Nang.

## Stack & Highlights

- **React 19 + Vite 6 + TypeScript 5 + Tailwind CSS v4**
- **Moonlight & Oxford Design System** (`#F0ECDD` · `#8BA3C5` · `#495B7D` · `#23354D` · `#02122F`) with instant **Dark / Light** mode switching
- **Core UI/UX & Motion** adapted from `f_forumv3`:
  - `Lenis` smooth scrolling (`prefers-reduced-motion` aware)
  - `Motion` animations (`Reveal`, `ScrollFillText`, modal & accordion transitions)
  - `CommandPalette` (`Ctrl+K` / `⌘K`) for instant navigation, language switch, theme toggle, and email copy
  - `BackToTopButton` with live SVG scroll-progress ring
  - `ToastStack`, `GlobalRouteLoader`, `ErrorBoundary`, and custom `404`
- **Bilingual VI / EN** stored in [`src/data/content.ts`](./src/data/content.ts)

## Development

```bash
npm install
npm run dev
```

## Verification & Production Build

```bash
npm run typecheck
npm run build
```

Ready to deploy on **Vercel** (`vercel.json` included) or **GitHub Pages** (`dist/`).
