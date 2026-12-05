// Estudio Stickman (YT 36, 2 dic 2026): entrada aparte, no depende del Root.tsx general.
// Render: npx remotion render src/index.ts Fregona out/fregona.mp4 --gl=angle
import React from "react";
import { Composition, registerRoot } from "remotion";
import { Fregona, DUR } from "./Fregona";
import { FPS, W, H } from "./base";
import { Personajes } from "./Personajes";

const Root: React.FC = () =>
  React.createElement(
    React.Fragment,
    null,
    React.createElement(Composition, { id: "Fregona", component: Fregona, durationInFrames: DUR, fps: FPS, width: W, height: H }),
    // ficha de personajes: npm run ficha (de frente, tres cuartos, perfil, espaldas y gestos)
    React.createElement(Composition, { id: "Personajes", component: Personajes, durationInFrames: 5, fps: FPS, width: 1920, height: 1080 }),
  );
registerRoot(Root);
