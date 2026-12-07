# Blender Agentic Workflow — Koffein

**Purpose:** one repeatable production method for every menu model, utensil, vessel, tool, environment and rendered product study. It joins the "hands" (MCP for Blender) with the "craft" (Blender Agent Skills).

## Upstream dependencies reviewed

| Dependency | Role | Reviewed source/version | License and boundary |
|---|---|---|---|
| [Blender Agent Skills](https://github.com/EL4CTEO/blender-skills) | 28 specialist workflows and reusable Blender scripts | npm package `@el4cteo/blender-skills@1.4.2`; Blender 5.2 LTS+ | MIT; install from upstream, do not vendor or fork needlessly |
| [MCP for Blender](https://github.com/ahujasid/mcp-for-blender) | Live control, viewport inspection and renders in the user's open Blender | PyPI project version 2.5.0 in the reviewed source; use the official setup command | Third-party integration, not a Blender Foundation product; upstream repository includes GPL-3.0-or-later terms and addon licensing files |

The skills repository states that it contains 28 tested Blender skills and requires Blender 5.2 LTS or newer. The MCP server is a distinct component: it connects the AI client to the Blender addon. It is not installed by the npm skills package.

## Install on the Windows workstation

Install once for the supported local coding agents:

```powershell
# Node.js 18+ required
npx --yes @el4cteo/blender-skills@1.4.2 --agent all

# uv/uvx required; installs/configures the Blender addon and can configure local MCP clients
uvx --python 3.11 --from "mcp-for-blender==2.5.0" mcp-for-blender setup
```

Alternative for an existing uv installation when configuring the add-on manually:

```powershell
uvx --python 3.11 --from "mcp-for-blender==2.5.0" mcp-for-blender install-addon
```

The repository-owned Windows installer lives in `creator-production-os/scripts/install-blender-stack.ps1`; this is the single workstation toolchain installer shared by the projects.

### Compatibility
- Skills floor: Blender 5.2 LTS+ (the project CI remains pinned to its tested build).
- MCP upstream runtime: Python 3.10+ and Blender 3.0+; use Blender 5.2 LTS+ for compatibility with the skills.
- npx installer: Node.js 18+.
- Keep the Blender version pinned per pipeline and record its version/build hash in generated asset metadata. Do not assume a skill tested against Blender 5.3 is identical on every 5.2 minor build; validate the scripts that are used.

## The 28 skills and how this project routes them

The upstream package contains:

- `blender-core` — mandatory entry point, runtime and Blender 5.x API rules.
- `blender-scene-setup` — scene units, collection layout, object naming, transforms and files.
- `blender-hardsurface-modeling`, `blender-sculpting`, `blender-retopology-uv`, `blender-geometry-nodes` — geometry workflows.
- `blender-pbr-materials`, `blender-texturing`, `blender-texture-baking` — PBR, texture sets, wear and baking.
- `blender-lighting-lookdev` — studio/product lighting, HDRI, cameras, DOF and turntables.
- `blender-time-of-day`, `blender-weather-fx`, `blender-environment-kits` — lighting mood, weather and environments.
- `blender-rendering` — Cycles, EEVEE, compositor and render pipelines.
- `blender-asset-qa` — mandatory geometry/material/UV checks and visual review sheets.
- `blender-export-pipelines`, `blender-game-optimization`, `blender-pipeline-automation` — GLB delivery, budgets and repeatable batch work.
- `blender-workflow-recipes` — end-to-end asset playbooks.
- `blender-animation`, `blender-character-rigging`, `blender-facial-shapekeys`, `blender-clothing`, `blender-hair-grooming`, `blender-simulation`, `blender-video-editing`, `blender-stylized-npr`, `blender-addon-development` — specialist tasks when the asset actually needs them.

Use the skills relevant to the asset, not every skill for every task.

## Standard production sequence

### 0. Establish the environment
- Start with `blender-core`; run its environment report.
- Confirm the Blender version, render engines, GPU, units, color management and add-ons.
- If connected, use MCP for Blender for the live session. If not, use the existing headless Blender scripts; do not block batch CI on a missing local MCP.
- Never claim that MCP is connected until a real tool call/viewport response succeeds.

### 1. Evidence and asset brief
- Identify the canonical menu `product_id` or serviceware SKU.
- Gather only authorized reference images, orthographic views, measurements and confirmed material information.
- Record unknowns. One image is not sufficient evidence for hidden surfaces, exact dimensions, ingredients or portions.
- Select the target output: hero render, web GLB, serviceware prototype or technical preview.

### 2. Scene setup and geometry
- Use `blender-scene-setup`: Metric units, Unit Scale 1.0 (1 Blender unit = 1 metre), named collections and stable names.
- Build the blockout before detailed geometry; compare dimensions and silhouette against available reference.
- Use the appropriate modeling skill (hard-surface, sculpting, geometry nodes, retopology/UV).
- Keep source/high-poly geometry separate from delivery/export geometry.

### 3. Materials and surface detail
- Use `blender-pbr-materials` for measured/plausible PBR values and correct color-space handling.
- Use `blender-texturing` and `blender-texture-baking` when the target requires authored/baked textures.
- Do not bake procedural render-only detail into the GLB assumptions. Check what survives glTF export.
- Use physically plausible roughness variation; avoid arbitrary metallic values or color-space shortcuts.

### 4. Lighting, mood, camera and render
- Use `blender-lighting-lookdev` for product-lighting rigs, camera composition, focal length, DOF and turntables.
- Use `blender-time-of-day` only when the brief requires a specific sun/time/mood; use `blender-weather-fx` for weather effects.
- Use `blender-rendering` to select Cycles/EEVEE, sampling, denoising, output and compositor.
- Produce a consistent hero image plus inspection views. Record render engine and settings.

### 5. Mandatory QA and visual inspection
- Run `blender-asset-qa` after modeling/material changes and before export.
- Fix all errors. Every remaining warning needs an explicit accepted reason.
- Inspect at least: multi-angle material/solid, wireframe, close-up of silhouette/contact points and final camera render.
- With MCP, use live viewport/look inspection where supported. Without MCP, generate review sheets/render files and inspect them.
- Compare to reference and report the measured dimensions, triangles, texture dimensions, file size and outstanding fidelity gaps.
- **Gate:** no continuation to the next asset until structural QA passes and the visual review has been inspected. Human approval is required before publication.

### 6. Export and registration
- Use `blender-export-pipelines` for glTF/GLB and `blender-pipeline-automation` for batches.
- Export the GLB and a 2D poster/fallback. Re-import the GLB or otherwise inspect the exported artifact; run the Khronos glTF Validator.
- Add checksum, provenance, license, canonical product/SKU mapping, dimensions, Blender version, QA report, poster URI and approval status to the asset manifest.
- Keep generated models as `concept`/`prototype` until reviewed and approved.

### 7. Iterative loop
If visual inspection exposes a mismatch: return to the earliest affected stage (geometry, material, lighting or camera), revise, re-render and repeat QA. Don't cover geometry errors with lighting, don't fake product truth with texture, and don't call a successful render proof of an accurate model.

## MCP local security boundary

MCP for Blender can execute Python within Blender. Its addon socket has no authentication or encryption. Therefore:

- Bind to `127.0.0.1` / localhost only; never expose port 9876 to the LAN or Internet.
- Set `BLENDER_MCP_SAFE_MODE=1` and `DISABLE_TELEMETRY=true` in the client environment.
- Do not enable the upstream opt-in telemetry setting. Never send Koffein source data or customer material to third-party services.
- Use only one active local MCP client connection at a time for a Blender instance.
- Work on a duplicate of the scene; review destructive edits and filesystem actions before executing them.
- Do not activate the upstream paid generation endpoints or require vendor API keys under the zero-budget constraint.
- The local GitHub-connected assistant does not have access to the Windows Blender session by default. The workstation user must install the client/addon and confirm the viewport tools are available.

## Current project state

This document adds the skills/MCP toolchain to the development logic. It does **not** mean the tools have been installed on the user's Windows machine, the MCP connection is live, or existing 62 menu / 29 serviceware prototypes have passed new visual QA. That requires local execution and real inspection evidence.
