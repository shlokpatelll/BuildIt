# Live desk feed

The camera provides a view of the parts and the workspace throughout a building session.

## Intended behavior

- Display a live view of the desk.
- Make visible objects available to the part-identification system.
- Update the workspace inventory when parts are added, removed, or rearranged.
- Keep track of previously seen parts so moving a part does not unnecessarily duplicate it in the inventory.
- Allow the builder to reposition parts or bring them closer when additional visual information is needed.

## Information passed to other capabilities

- Current camera observations.
- Visible objects and their approximate locations.
- Changes to previously observed objects.

The [part-identification system](part-identification.md) uses these observations to maintain the inventory of hardware.

## Prototype success

A builder can show several parts to the camera, move them around, and add a new part. The system reflects those changes without requiring the builder to enter each item manually.

## Open questions

- What camera setup provides a usable view of the desk?
- How frequently does the system need to process the live feed?
- How should the system handle overlapping or temporarily obscured parts?
