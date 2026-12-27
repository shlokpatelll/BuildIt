# Bob hardware rendering assets

Imported from the user-supplied Bob source archive, snapshot 27e5811b3202a3e6ddbfe51151ad867a6bdc91d3. The GLB meshes and materials are the original model library optimized for browser transmission (Meshopt, 512 px WebP textures, restrained geometry simplification). The same studio HDR image is downsampled in linear HDR to 512 × 256.

The full source and license notes for every part are preserved in manifest.json, including KiCad, Adafruit, Raspberry Pi and step.parts attributions and original Bob model notes. Do not remove those notices or treat the models as verified engineering specifications. Review upstream terms before public redistribution. Models are visual approximations; confirm the exact variant and real dimensions and pinouts before building.

The workbench uses Bob's supplied `studio_small_09_1k.hdr` (unmodified as `studio-1k.hdr`) and `oak_veneer_01_*` diffuse, roughness and OpenGL normal textures (resized to 1024px WebP). The files were taken directly from the user-supplied source archive under `web/scene/assets/`; consult the source asset terms before redistribution. The mat texture is generated in the browser using the original workbench styling.

Bob's supplied WebGL path tracer and mesh BVH are included under `src/vendor/bob/`, with original MIT notices. Only their module import paths have been adapted to the project's Three.js package.
