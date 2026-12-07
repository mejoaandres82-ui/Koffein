# OBSIDIAN Pass 4 — ceramic parameter evidence and limits

## Material classification

OBSIDIAN is rendered as a **black glazed ceramic dielectric**, not as metal, plastic or glass. \`Metallic = 0.0\` is a shader invariant. The vessel body remains opaque (\`Transmission = 0\)); the glaze response is represented by the Principled dielectric IOR/roughness model, a restrained coat lobe and controlled studio reflections.

## Documented evidence vs. look-development choices

| Parameter | Pass 4 setting | Evidence / rationale | Status |
|---|---:|---|---|
| Base IOR | 1.52 | A 2024 ceramic-glaze paper reports a 1.48–1.65 class range for silicate/borosilicate glaze systems. A separate patent gives measured examples near 1.52 ± 0.005 for specified lead/cadmium-free silicate/borate formulations. | Literature-informed prior; not a measurement of this cup |
| Metallic | 0.0 | Ceramic glaze is treated as a dielectric surface; the Principled shader distinguishes dielectric and metallic response. | Material-class constraint |
| Base roughness mean | 0.235 | Satin look-development bracket selected for this render. It is dimensionless shader roughness, not profilometer Ra. | Artistic approximation |
| Coat weight | 0.12 | Restrained second glossy lobe to suggest a fired glaze surface. | Artistic approximation |
| Coat roughness | 0.21 | Keeps highlights defined without making the finish mirror-like. | Artistic approximation |
| Procedural microheight P–V | 0.22 µm | Deliberately subtle procedural shader-height range. Published ceramic-glaze Ra varies with composition and finish; Ra is not the same statistic as peak-to-valley height. | Procedural range; not measured on the asset |

## Texture and channel rules

- Base color is sRGB.
- Roughness, metallic, AO and tangent normal are Non-Color / linear data.
- Packed ORM uses **R = AO, G = roughness, B = metallic**, following glTF 2.0 metallic-roughness conventions.
- AO is neutral white. Cycles provides path-traced contact and cavity occlusion; no fake cavity mask is painted into the texture.
- Metallic is exactly zero in the standalone map and ORM blue channel.
- The 16-bit microheight image is normalized for storage; the declared physical look-development range is recorded separately in \`material_parameters_pass4.json\`.
- Tangent normal mapping is not geometric displacement. Pass 4 uses normal mapping plus a very low-amplitude bump node. Literal micron-scale mesh displacement was rejected because it would add substantial geometry without improving the approved silhouette or this product-camera scale.

## Coordinate convention

The authoring profile, OBJ and STL remain Z-up. glTF 2.0 is right-handed, +Y-up and uses metres. The source GLB conversion rotates the authoring mesh by −90° around X, mapping \`(x,y,z) -> (x,z,-y)\`. Blender imports glTF to its scene convention and exports Y-up again. The single and pair GLBs are independently re-imported for axis, dimension and watertightness checks.

## Sources

1. Khronos Group, [glTF 2.0 specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html): coordinate system and units; metallic-roughness channels; base-color, normal and occlusion texture encodings.
2. Betül Yıldız (2024), [Effect of particle size distribution on the properties of celsian based glazes](https://doi.org/10.1007/s41779-024-01058-y), *Journal of the Australian Ceramic Society* 60, 1495–1504. The source discusses the 1.48–1.65 refractive-index range for silicate and borosilicate glaze systems.
3. Mahmood Sheikhattar et al. (2016), [Influence of surface crystallinity on the surface roughness of different ceramic glazes](https://doi.org/10.1016/j.matchar.2016.07.003), *Materials Characterization* 118, 570–574. Surface profilometry readings vary by glaze formulation and finish.
4. [European Patent EP0509792A2](https://data.epo.org/publication-server/rest/v1.2/patents/EP0509792NWA2/document.pdf), table of measured refractive indices for selected example glaze compositions. It is a composition-specific reference, not evidence of the exact OBSIDIAN glaze chemistry.
5. Blender, [Principled BSDF manual](https://docs.blender.org/manual/en/latest/render/shader_nodes/shader/principled.html) and [Fresnel node manual](https://docs.blender.org/manual/en/5.0/render/shader_nodes/input/fresnel.html). The BSDF exposes dielectric IOR/roughness and a coat layer; Fresnel reflectance increases at grazing angles.

**Calibration status:** no physical OBSIDIAN cup, exact glaze formulation, optical measurement or profilometer scan was supplied. Pass 4 therefore separates class-level references and artistic render settings. Nothing in this configuration should be represented as measured laboratory data, food-contact compliance or manufacturing certification.
