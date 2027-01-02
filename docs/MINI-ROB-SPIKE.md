# Spike: mini Rob in the street game

> Superseded by [STREET-3D.md](STREET-3D.md). Kept as the record of the first spike.

This note records a first pass at drawing River Quest's Rob as the on-foot player in the default Three.js street view.

## What was done

- The Three.js street layer now lazy-loads `public/riverquest/rob.glb` after that view starts. MapLibre (`?renderer=maplibre`) and Canvas (`?renderer=canvas`) never import this path, so they do not download the model.
- When the player is on foot and the model is ready, mini Rob replaces the yellow box character. Pedestrians stay as boxes.
- If the GLB fails to load, the box player stays in place.
- Rob is scaled with the same readability rule the box player used, faces the direction of travel, and keeps the existing ground shadow.
- `rob.glb` has no animation clips. Idle is a standing pose with arms lowered from the bind T-pose and a small breath. Walking and running use a procedural swing on the existing thigh, calf, arm and spine bones, driven by the game's walk phase and speed.

## Street scale

Rob's mesh is about 1.82 m tall. At the default street framing he reads as a small person beside the placeholder cars: cap, dark vest, tan waders and boots are visible, and the figure stays inside the spawn ring. The same zoomed-out scale boost as the old box keeps him from shrinking away when the camera pulls back. A closer zoom makes the face, pack and stride easy to read. From the tilted north-up camera, heading is clearest when he walks toward or away from the south edge; east and west read as profile.

## Performance notes

The shipped model is about 1.98 MB and roughly 45k triangles across 24 meshes, 20 of them skinned. Street materials are switched to Lambert to match the rest of the Three.js layer. Only one skinned character is drawn. Phone frame cost still needs a device check; this spike does not add pedestrians as Robs.

## Limits

- No authored walk or idle clips exist in the GLB, so the gait is procedural.
- Eyes stay in the bind pose. River Quest's blink and look-at code is not run on the street.
- Entering a car hides Rob because the player entity is absent while driving.
- The overview atlas still uses the old sprites.

## Next steps

1. Check idle, walk and car entry on a phone in the Facebook app and in Safari or Chrome.
2. If the skinned mesh is too costly, bake a cheaper street LOD from the same model.
3. Reuse one cloned Rob for nearby pedestrians only if the phone budget holds.
4. Author a short walk clip later if the procedural swing reads poorly from the tilted camera.

## Clips (Google Drive)

- [Folder](https://drive.google.com/drive/folders/1OKr0xYWg6_zGqpkurL9drp4bHYR5xkGf)
- [15 s downtown walk as mini Rob](https://drive.google.com/file/d/1UfANs45aGL-xzxf78RWS86JZeA_noLIo/view)
- [Close still](https://drive.google.com/file/d/1gw98J-YhmzuRswC2vAKWJe2p1yBMyuOO/view)
- [SHA-256 manifest](https://drive.google.com/file/d/1z9xZpduUMfF2ARCJAqPCoZXvBcLNqQHH/view)
- [HUD, phone portrait, after compacting and centring E](https://drive.google.com/file/d/1qY9c6UsG4NBUQK39XzszQVyzZIVoS0Ct/view)
- [Pager minimized under the cash](https://drive.google.com/file/d/169fi1HkJnLerSzmz0xUT7dTn-1saEF9s/view)
- [Pager glowing while idle](https://drive.google.com/file/d/1pJYjENgwx41KM4ujWgeLbcq_b4-lrKxv/view)
- [SHA-256 manifest, version 2](https://drive.google.com/file/d/1m1vMSmjqZ7v_9-dmpQi1qmNGAAGvUtfY/view)
- [HUD fix 2 on foot](https://drive.google.com/file/d/13rjqI1pPuOj8JS8HAvUDFI139AwVmir3/view)
- [HUD fix 2 driving](https://drive.google.com/file/d/1NMp0MYKi4DJrTA0PSim_Lj4CWeqM-rqO/view)
- [SHA-256 manifest, version 3](https://drive.google.com/file/d/1FFkcJdZ2KJmMl6yh-eg3XD9Ar7tYqBG1/view)
