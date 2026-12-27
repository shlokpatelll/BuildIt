# Voice interaction

Give the builder a natural way to work with the assistant while their hands are occupied.

## Intended behavior

- Accept spoken requests about the available parts, project ideas, current 3D model, and assembly steps.
- Use the conversation and current project context to understand references such as "move this part" or "make the base wider."
- Translate design requests into changes to the current proposed assembly.
- Present the revised model and explain the relevant changes.
- Ask for clarification when a request is too ambiguous to execute reliably.
- Let the builder confirm a design, ask further questions, or iterate again.

## Example requests

- "What can I make with these parts?"
- "Make the base wider."
- "Can we use this other motor instead?"
- "Show me how to attach the next piece."

Voice requests can update [project ideas](project-ideas.md), [3D models](3d-model-generation.md), and [build plans](build-planning.md).

## Prototype success

A builder describes a project by voice, requests a meaningful design revision, and sees the current 3D assembly reflect that revision.

## Open questions

- Should voice interaction use a push-to-talk control, continuous listening, or both?
- How can spoken references be grounded in the parts visible on the desk and components shown in the model?
