# Spike: Rob's eyes in River Quest

This note records what Rob's eyes are today, what the web renderer can change without a new model, and what a full blink still needs.

Reference motion: Hasan (dark13b), [eye-blink](https://github.com/dark13b/eye-blink), MIT licence. Timing, lid travel, eyeball retraction and pupil delay come from that work. No Blender scripts from the reference are copied into this repository.

## What his eyes are now

`public/riverquest/rob.glb` is one skinned mesh (`FishingRob`) with 31 material primitives and a 65-joint skeleton. The joints run from the root through the spine, arms, fingers, legs and `Head`. There are no eye bones, no eyelid bones, and no morph targets.

The face is the `Rob` primitive: 6,465 vertices, all weighted to `Head`. The eyes are painted into the 1024 JPEG albedo (`Rob0`). The mesh has shallow sockets, but the eyeball surface is part of the same skin as the lids, so the painted iris cannot turn. Sunglasses sit on the cap and do not cover the eyes.

That is why they look bad up close: a still painted stare, JPEG compression on the iris, no saccades, no look-at, and no blink.

## What this spike changes

The web renderer adds overlay eyes parented to `Head`: separate eyeballs that look toward the camera or the water, small saccades, and a blink. Blink timing follows the reference game formula (80 ms close, 50 ms hold, soft reopen, gaps of about 2 to 5 seconds). During a blink the eyeball steps back slightly and the lower lid slides toward the nose. Overlay lids cover the painted sockets while the eyes are shut, because the face mesh has no lid shapes. Reduced motion keeps the eyes still and open.

## What the full model still needs

A production blink needs the face rebuilt:

- Separate left and right eyeball meshes with pivots at the socket centres, plus iris and pupil that can turn.
- Upper and lower lid geometry that can close, either as bones or as blend shapes (`eyeBlinkLeft`, `eyeBlinkRight`, and a half-way shape for each so the lid rolls over the ball).
- Enough lid edge loops (about 1.2 mm) for a clean closing line.
- A second skin map for the shut lids, because the open fold cannot also look right when the eye is shut.

The MIT Blender scripts in `dark13b/eye-blink` can add the game blink (method A) once the open face has separate eyes, lashes and a named skin material. They expect Blender 5.2 and a prepared `.blend`. They do not run on the current web GLB as it stands: the eyes are painted, joined to the face, and have no lid shapes. Method B (clear cornea, reacting pupil) is for offline close-up films, not this real-time page.

## Licence

Blink timing and the motion rules used here follow Hasan's MIT-licensed eye-blink notes. The MIT notice is in `public/riverquest/notices.txt`.
