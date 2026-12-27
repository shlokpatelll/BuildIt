# 3D model generation

Construct a 3D representation of the proposed hardware project so the builder can understand and refine it before assembly.

## Intended behavior

- Generate a 3D assembly from the selected project idea and the known parts.
- Model the placement, orientation, and connections of individual components.
- Display the model so the builder can inspect it from different viewpoints.
- Update the assembly when the builder requests a design change or replaces a part.
- Track which parts in the model correspond to the physical inventory.
- Identify uncertain dimensions, fit, or connection details that need confirmation.

## Information to maintain

- Components represented in the design.
- Geometry, approximate or confirmed dimensions, and component positions.
- Connections and relationships between components.
- Current design version and unresolved constraints.

The current model feeds into [build planning](build-planning.md) and can be revised through [voice interaction](voice-interaction.md).

## Prototype success

The assistant constructs and displays a recognizable assembly using parts from the desk, then visibly updates it when the builder requests a change to the design.

## Open questions

- What 3D representation best supports interactive viewing and later assembly planning?
- How should the system obtain or construct component geometry?
- How can physical fit and connection accuracy be assessed before assembly?
