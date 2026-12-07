# Koffein — Free Local Image Generation Pipeline

## Objective

Create product concept images, editorial backgrounds, visual studies and repeatable image batches without paid inference APIs, token balances or per-image credits.

## Selected tool: ComfyUI (local)

- Official repository: https://github.com/Comfy-Org/ComfyUI
- Official Desktop download: https://www.comfy.org/download
- Windows install guide: https://docs.comfy.org/installation/desktop
- Windows portable guide: https://docs.comfy.org/installation/windows_portable
- Workflow examples: https://docs.comfy.org/tutorials
- API examples: https://docs.comfy.org/development/comfyui-server/comms_routes

ComfyUI is the recommended engine because its node workflows are reusable, it supports offline local inference, can load open-weight models and exposes an API for automated queues/batch generation. Its Desktop app is the simple start for Windows; use the portable package if the PC's GPU vendor requires it or if a portable isolated environment is preferred.

**Cost boundary:** local inference does not consume hosted image-generation credits or tokens, but it is not literally costless. It needs a compatible GPU/CPU, RAM, disk space, electricity and initial downloads of large model files. A weak computer may generate slowly or fail to load larger models.

## Initial model selection

### First choice: FLUX.1 [schnell]
- Official model: https://huggingface.co/black-forest-labs/FLUX.1-schnell
- Official implementation: https://github.com/black-forest-labs/flux
- Model license: Apache-2.0.
- The model is 12B parameters and is distilled to generate in 1–4 steps.
- Commercial-use rights are much clearer than FLUX.1 [dev], which is under a separate non-commercial license.
- Choose this when the computer can load it comfortably; quantized/community packaging may reduce memory but must be sourced and checked carefully.

### Fallback: Stable Diffusion XL Base 1.0
- Official model: https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0
- Official code: https://github.com/Stability-AI/generative-models
- Model card lists CreativeML Open RAIL++-M. Read the license and usage restrictions before external/commercial deployment.
- Use a lower-resolution / lower-VRAM workflow if FLUX.1 [schnell] is too demanding.
- Avoid adding many LoRAs and custom nodes at the beginning.

## Alternatives

| Tool | Role | When to use |
|---|---|---|
| InvokeAI | Local image generation/editing application; Apache-2.0 project | Friendlier standalone canvas/workbench if node graphs feel too technical |
| Krita + AI Diffusion | Paint, inpaint, outpaint and edit with a local ComfyUI backend | Retouching product photographs, fixing backgrounds, masking and layout |
| Hugging Face ZeroGPU Spaces | Temporary shared cloud GPU, free tier is quota-limited | Emergency tests only; not the main production pipeline |

- InvokeAI: https://github.com/invoke-ai/InvokeAI
- Krita AI Diffusion: https://github.com/Acly/krita-ai-diffusion
- Hugging Face ZeroGPU limits: https://huggingface.co/docs/hub/spaces-zerogpu

As currently documented, free Hugging Face ZeroGPU accounts have a 5-minute daily GPU quota, so this is not sufficient for a full product image production pipeline.

## Koffein folder policy

Never mix generated concept images with real serving references.

- `assets/product-intake/incoming/` — REAL photographs taken by Koffein / supplied by owner; visual authority for real product.
- `assets/product-intake/approved/` — reviewed real product photos only.
- `assets/ai-generated/concepts/` — generated concept/editorial explorations, never proof of actual ingredients or serving.
- `assets/ai-generated/approved-marketing/` — only concepts approved by Koffein for use as marketing artwork.
- `assets/products/<product_id>/model/` — editable Blender source.
- `assets/products/<product_id>/exports/` — web GLB.
- `assets/products/<product_id>/renders/` — Blender renders from real product-specific models.

Use generated imagery for concept art, lighting/background exploration and editorial campaigns. Do not use it to invent a dish, garnish, cup, glass, ingredient, menu item, packaging label or recipe. For exact product model reconstruction, use Koffein's real photographs and Blender modeling.

## Recommended first ComfyUI workflow

Create a repeatable local graph:
1. Load model (FLUX.1 schnell or SDXL).
2. Load product prompt from `catalog/product_3d_prompts_v1.json` (or an approved shortened image prompt).
3. Set fixed seed while testing prompt variants.
4. Set output dimensions and batch size.
5. Generate 2–4 options.
6. Save images with product ID, prompt version and seed.
7. Review output; mark it as concept / pending review.
8. Never assign generated images to the real-photo intake folder.

Once the model and hardware are confirmed, add reference-image conditioning and image-to-image for style/background preservation. Do not assume one generated view will preserve exact geometry across six camera angles; the Blender model remains the consistent geometric source.

## Future automation

ComfyUI has a local API and asynchronous queue. The planned local automation script can:
- Read a product prompt JSON row.
- Send a workflow graph to the local ComfyUI server.
- Queue batches by product ID.
- Save outputs under a deterministic path such as:
  `assets/ai-generated/concepts/<product_id>/v001/`
- Record prompt version, seed, model identifier, workflow file and generation date in a manifest.
- Let a reviewer approve/reject images before marketing use.

This should be implemented after confirming the PC's GPU, VRAM and disk. No paid endpoint or token API is required for the local workflow.

## Windows startup outline

1. Check Windows GPU model, VRAM and RAM in Task Manager → Performance.
2. Download ComfyUI Desktop from https://www.comfy.org/download if supported.
3. If Desktop does not support the GPU vendor/build, use the official Windows portable package for NVIDIA, AMD or Intel.
4. First open ComfyUI and verify its default workflow runs.
5. Download only one model to start. Avoid downloading multiple checkpoints.
6. Generate a small 1024px test image with a batch of 1.
7. Save the working workflow JSON in the repository at `workflows/comfyui/`.
8. Only then add automation/API and reference-conditioning nodes.

Do not install every custom-node pack. Keep the first stack lean and pin versions for reproducibility.

## License and business-use checklist

- Separate the license of the application/repository from the license of model weights.
- FLUX.1 [schnell] official weights: Apache-2.0.
- FLUX.1 [dev] family: non-commercial license; do not substitute it for Schnell in a commercial pipeline without a separate license.
- SDXL: Open RAIL++-M; review its use restrictions.
- Each LoRA, ControlNet, embedding, upscaler and custom node may have its own license.
- Keep a local `model_manifest.json` with model name, version, download source, SHA/checksum where available, license and intended use.
- Generated outputs still require product/brand approval and must not misrepresent Koffein's actual menu.

## Current blocker

Hardware is not yet confirmed. The correct model size and install path depend on:
- GPU model and VRAM,
- RAM,
- free disk space,
- processor.

Until those are known, do not install FLUX and SDXL simultaneously. Start with ComfyUI only.
