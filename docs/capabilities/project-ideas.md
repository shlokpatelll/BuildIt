# Project ideas

Help builders decide what to make, including situations where they have parts but no specific project in mind.

## Intended behavior

- Suggest projects based on the currently available hardware.
- Accept a goal or preference from the builder and refine the suggestions accordingly.
- Explain what each proposed project does and which parts it uses.
- Identify required parts that are missing and suggest feasible substitutions when supported by the inventory.
- Allow the builder to select an idea, combine ideas, or request another direction.

## Information passed to other capabilities

- The chosen project and its intended function.
- The available parts assigned to the project.
- Required additional parts, if any.
- The builder's design goals and constraints.

The chosen project becomes the starting point for [3D model generation](3d-model-generation.md).

## Prototype success

A builder shows a collection of compatible parts and asks, "What can I make with these?" The assistant proposes a plausible project, explains how the parts contribute, and lets the builder choose a design to develop.

## Open questions

- How should ideas be ranked based on available parts, complexity, and builder interests?
- How can the assistant assess which proposed projects are feasible before modeling them?
