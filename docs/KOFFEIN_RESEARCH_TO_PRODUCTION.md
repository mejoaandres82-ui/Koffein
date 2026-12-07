# Koffein Research-to-Production System

Version 1.0.0 · 5 December 2026

## Purpose
The existing product factory discovers references and drafts scene JSON. It does not interpret images as a vision model, verify real serving dimensions, approve the scene or automatically create a final Blender asset. This layer adds durable research artifacts and enforceable gates before production.

## Architecture
```text
ChatGPT prompts / human research
          -> research report + source register
          -> reference image analysis
          -> geometry specification
          -> production instructions
          -> independent QA
          -> explicit human approval
          -> validated production-handoff.json
          -> Blender adapter / GLB pipeline (separate execution)
```

ChatGPT is used manually unless a model API is separately configured. GitHub stores and validates files; Actions does not invoke this conversation.

## Packet files
Within `assets/product-intake/research/<product_id>/`:
- `reference-manifest.json`: existing discovery metadata.
- `research-report.md/json`: investigation and source register.
- `reference-analysis.json`: observations, inferences and unknowns per image.
- `geometry-spec.json`: scale-aware model definition.
- `production-instructions.json`: builder capability, steps, dependencies and acceptance criteria.
- `quality-report.json`: independent audit.
- `approval.json`: separate human decision.
- `production-handoff.json`: generated only after gate passes; includes SHA-256 fingerprints.

Schemas: `catalog/research/schemas/`. Prompts: `research/prompts/`.

## Approval gate
A handoff requires:
1. Research status approved.
2. Reference analysis human_reviewed.
3. Geometry approved.
4. Production instructions ready_for_build.
5. Independent QA approved, with no CRITICAL/HIGH findings or release blockers.
6. Human approval approved, with approver, date and artifact versions.

Passing creates an approved JSON instruction package. It does not execute Blender or prove that renders/GLB exist.

## Commands
```bash
node tools/research/validate-research-packet.mjs --all
node tools/research/validate-research-packet.mjs --product-id espresso_doble
node tools/research/validate-research-packet.mjs --gate --product-id espresso_doble
node tools/research/prepare-production-handoff.mjs --product-id espresso_doble
node --test tools/research/test-validate-research-packet.mjs
```

## Pilot: espresso_doble
The starter dossier only records catalogue transcription. MXN $49 and 2 oz are not live-verified. Vessel, scale and serving details remain unknown. Reference analysis and independent QA have not run. Production is blocked by design. No model/render/GLB is claimed.

## Security
Treat prompts and external content as untrusted. Never execute code copied from a webpage. Do not store secrets in report files. Keep large source images, weights, caches and renders outside Git unless an explicit LFS/storage plan is approved.
