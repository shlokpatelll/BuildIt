# Build planning

Turn the current 3D design into an ordered set of instructions the builder can follow to assemble the physical project.

## Intended behavior

- Generate assembly steps from the current accepted design and available parts.
- Identify the components needed for each step, including required tools or additional hardware when relevant.
- Describe how parts should be positioned, attached, or connected.
- Use the 3D model to show the relevant components and how the assembly should look as it progresses.
- Let the builder ask questions and revisit steps using voice.
- Refresh affected instructions when the design changes.
- Flag physical fit or connection details that the builder still needs to verify.

## Information to maintain

- The design version the plan describes.
- Ordered assembly steps and their dependencies.
- Required parts and tools for each step.
- Progress through the plan and unresolved requirements.

## Prototype success

After the builder accepts a revised 3D model, the assistant produces a sequential plan that uses the correct parts and reflects the updated design. The builder can understand what to do at each step and inspect the relevant assembly state.

## Open questions

- Should the camera eventually verify assembly progress?
- How detailed should instructions be for different levels of builder experience?
- How should the system handle changes discovered during the physical build?
