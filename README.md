---
title: Chorama
---

A modular 2D and 3D rendering library for the web, pairing a WebGPU-style RHI, a DAG render graph, and WESL/WGSL shaders with a WebGL2 backend.

## Why Choose Chorama

- **WebGPU-style RHI on WebGL2:** Write against explicit command encoders, render passes, bind groups, immutable pipelines, and dynamic uniform offsets. This gives you modern GPU ergonomics today with broad WebGL2 compatibility.
- **Modular WESL/WGSL shaders:** Author shaders in WESL (modular WGSL) with conditional compilation and shared binding modules, translated to GLSL ES 3.00 with automatic reflection. Keeps your shaders portable as WebGPU adoption grows.
- **Composable DAG render graph:** Instead of a monolithic render loop, plugins register nodes and resources with explicit dependencies. Enable only the passes your app needs, inspect the graph at runtime, and insert custom passes cleanly.
- **Unified 2D and 3D pipeline:** Render 3D PBR meshes, skeletal skinning, and morph targets alongside 2D sprites, 2D skeletal rigs, Spine animations, and Aseprite sheets in the same render graph, camera, and post-processing pipeline.
- **Modern lighting & PBR built in:** Ships with Forward+ clustered lighting, shadows, depth/normal prepasses, SSAO, HDR bloom, fog, tone mapping, and extended PBR material.

## Features

- **Rendering architecture**
  - WebGPU-inspired device, command encoder, render pass, bind group, and immutable pipeline abstractions
  - Explicit DAG render graph with runtime inspection and debug views (depth, SSAO, and light cluster heatmaps)
  - WESL/WGSL shader pipeline with conditional `@if` specialization and includes, plus raw GLSL support
  - Multi-view and split-screen rendering, offscreen render targets, and per-object/per-light render masks

- **Scene graph & animation**
  - Hierarchical 2D and 3D scene graph (`Object3D`, `Object2D`) with local/world transform propagation
  - 3D meshes, 2D meshes, and 2D sprites
  - Keyframe animation player with forward, reverse, loop, and ping-pong playback modes
  - 3D skeletal skinning, morph targets, and 2D sprite-frame and skeletal animation

- **Geometry & mesh data**
  - ~30 procedural geometry builders: `Plane`, `Circle`, `Cylinder`, `Cuboid`, `UVSphere`, `Icosphere`, `Capsule`, `Cone`, `Frustum`, `Pyramid`, `Prism`, `Ring`, `TorusKnot`, `Tube`, `Helix`, `Lathe`, `Extrude`, `Terrain`, `Wireframe`, and polyhedra
  - Attribute-based mesh representation (2D/3D positions, normals, tangents, dual UVs, vertex colors, and joint indices/weights)

- **Materials & shading**
  - Built-in `BasicMaterial` (unlit), `LambertMaterial`, `PhongMaterial`, and PBR `StandardMaterial`
  - `StandardMaterial` supports metallic-roughness, normal mapping, ambient occlusion, emissive, transmission/thickness/IOR, clearcoat, sheen, anisotropy, parallax occlusion mapping, dual UV channels, per-texture affine UV transforms, and opaque/alpha-mask/transparent alpha modes

- **Lighting, shadows & post-processing**
  - `AmbientLight`, `DirectionalLight`, `PointLight`, and `SpotLight`
  - Forward and Forward+ clustered lighting for scaling to many punctual lights
  - Shadows supporting directional, point, and spot shadows
  - Per-camera depth/normal prepass, SSAO, linear/exp/exp2 fog, HDR bloom, tone mapping, and skybox/IBL environment maps

- **Textures & render targets**
  - 2D, 2D array, 3D, and cubemap textures with configurable `Sampler` filtering, mipmapping, and wrapping
  - `CanvasTarget` and offscreen `ImageTarget` with pooled transient render targets

- **Asset loaders**
  - Built-in loaders for **glTF / GLB**, **Spine**, **Aseprite**, **OBJ**, **Radiance HDR**, and image textures
  - Async loading with default placeholders and asset reuse/cloning

- **Cameras & controls**
  - Perspective and orthographic projections
  - `OrbitCameraControls`, `FreeCameraControls`, and `Pan2DCameraControls`

## Getting Started

### Requirements

- Node.js 18+
- npm
- A browser with WebGL2 support

### Install dependencies

```bash
npm install
```

### Build the library and website

```bash
npm run build
```

Build output:

- `dist/index.umd.js`
- `dist/index.module.js`
- `website/` (static documentation website)

### Run demos

```bash
npx vite .
```

Then open:

- `http://localhost:5173/examples/index.html`

## Core Usage Flow

1. Create a `WebGLRenderDevice` from a canvas and `await renderDevice.init()`.
2. Create a render target (`CanvasTarget` or `ImageTarget`).
3. Create a `WebGLRenderer` with the plugins needed by your scene (e.g. `CameraPlugin`, `MeshMaterialPlugin`, `LightPlugin`, `ShadowPlugin`).
4. Build your scene objects (meshes, sprites, lights, and camera).
5. Call `renderer.render(objects, renderDevice)` each frame.
