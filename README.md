# Designs

Animated pages for designs.aadityadave.com. Next.js, Tailwind CSS, TypeScript.

    npm run dev

- `app/<design>/page.tsx`: the route
- `designs/<design>/`: everything that design needs

## Metro (`/metro`)

A steel train crosses a dark station as you scroll and uncovers a billboard.

- `content.ts`: billboard copy and colours
- `billboard.ts`: the printed panel
- `lights.ts`: the failing ceiling tube and the neon sign, which blink once the train has gone
- `shaders.ts`: the train, station, light and film grade
- `scene.ts`, `gl.ts`: rendering
- `sound.ts`: the recording that follows the scroll (CC0, see `source/README.md`)
- `litter.ts`, `litter-shapes.ts`, `litter-art.ts`: the rubbish on the platform and the wind that moves it
- `Metro.tsx`: scroll and page

Motion inspired by the opening of https://x.com/ryanvogel/status/2137905928234029294
