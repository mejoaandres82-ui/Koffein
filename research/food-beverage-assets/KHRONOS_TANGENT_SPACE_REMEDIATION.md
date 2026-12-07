# Khronos tangent-space follow-up

## Finding on the initial CC0 GLB intake

The six original files passed Khronos glTF Validator with zero errors, but each reported one warning:
\`MESH_PRIMITIVE_GENERATED_TANGENT_SPACE\`. Their materials contain normal maps while the mesh primitives omit the TANGENT vertex attribute. A viewer may generate tangent space at runtime, but different implementations can produce different results.

## Remediation strategy

- Preserve the six source GLB files byte-for-byte in the parent directory.
- Generate independent derivatives using glTF Transform CLI \`tangents\`, which generates MikkTSpace vertex tangents.
- Validate every derivative with the existing Khronos validator.
- Assert programmatically that every primitive using a normal-mapped material now has a TANGENT attribute.
- Reject a derivative if the Khronos tangent-space warning remains.
- Record original SHA-256, derivative SHA-256, transform, size and validation totals.
- Keep derivative assets out of the storefront registry and mark them pending visual review.

This step improves the reliability of the normal-map tangent basis. It does not increase product fidelity, prove correct PBR calibration, or replace visual inspection in the actual Koffein viewer.

## Tool references

- glTF Transform CLI package: https://www.npmjs.com/package/@gltf-transform/cli
- CLI documentation: https://gltf-transform.dev/cli
- The pinned GitHub workflow package version is \`@gltf-transform/cli@4.5.1\`.
- Transform name: \`tangents\` (MikkTSpace).

## Acceptance condition

The source and derivative are both retained. A derivative is technically accepted only if it has tangent attributes on all normal-mapped primitives, Khronos reports zero errors, and the specific generated-tangent-space warning is absent. Human visual review remains required before any product or storefront use.
