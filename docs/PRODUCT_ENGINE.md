[object Object]

## Blender Agentic Workflow

All new/modified Blender assets must follow [docs/BLENDER_AGENTIC_WORKFLOW.md](BLENDER_AGENTIC_WORKFLOW.md) and root [AGENTS.md](../AGENTS.md): start with `blender-core`, route to specialist skills, establish scene scale, model, create PBR materials, light/render, run `blender-asset-qa`, perform visual review, repeat corrections, export and register provenance/checksum/approval. The workflow combines the local MCP bridge (when connected) with the existing headless Blender/CI pipeline. A missing MCP connection never authorizes skipping QA.
