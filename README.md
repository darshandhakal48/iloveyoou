# Every Word Is You (`LOVE_LETTER.too`)

An interactive portrait mosaic woven from readable declarations of love across 52+ languages, built with Next.js, TypeScript, and Canvas.

## Features

- **Multilingual typographic mosaic** rendered on HTML Canvas from a sampled portrait image
- **Cinematic camera tour** with interactive zoom, pan, play/pause, replay, and reset controls
- **Spotlight & region metadata** calibrated to portrait facial features
- **Reduced motion support** honoring the OS `prefers-reduced-motion` preference

## Getting Started

### Prerequisites

- Node.js 20+
- npm

### Installation

```bash
npm install
```

### Add Your Portrait Assets

Personal portrait images are intentionally excluded from this repository (`.gitignore` ignores `public/assets/aistudio/`).

To run the showcase locally with your own portrait, place your images at the paths referenced in `lib/data/regions.ts` and `src/lib/portraitSampler.ts`, or update those constants to point to your own files in `public/`:

- `public/assets/aistudio/1000155296_88a45455.png` — primary RGBA cutout portrait
- `public/assets/aistudio/1000155296__1__b4699f75.png` — full cutout portrait
- `public/assets/aistudio/image_a499ec57.png` — optional fallback raw portrait

### Run Locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Available Scripts

- `npm run dev` — start the development server
- `npm run build` — create a production build
- `npm run start` — run the production build
- `npm run lint` — run ESLint

## Project Structure

- `app/` — Next.js App Router entry, layout, and styles
- `components/` — Showcase UI controls and layout (`LoveLetterShowcase.tsx`)
- `lib/` — Multilingual phrases, region definitions, types, and phase configs
- `src/components/` — Canvas mosaic renderer (`MosaicCanvas.tsx`)
- `src/lib/` — Camera choreography, cinematic tour, phrase layout, portrait sampling, and unit tests

## License

This project is licensed under the [MIT License](LICENSE).
