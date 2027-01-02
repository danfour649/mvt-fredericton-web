# Spike: Rob's eyes in River Quest

This note records what Rob's eyes were, and how River Quest now drives a rebuilt face.

Reference motion: Hasan (dark13b), [eye-blink](https://github.com/dark13b/eye-blink), MIT licence. Timing, lid travel, eyeball retraction and the half-lid corrective come from that work. No Blender scripts from the reference are copied into this repository.

## What his eyes were

`public/riverquest/rob.glb` was one skinned mesh (`FishingRob`) with a 65-joint skeleton. The face primitive had shallow sockets, but the eyeball surface was the same skin as the lids, and the iris was painted into the albedo. The painted iris could not turn, blink, or look aside.

## What the rebuild changes

`tools/rebuild-rob-eyes.py` opens the original GLB and rebuilds the face:

- A tight mask of each painted opening is projected onto the face. Iris and sclera inside that opening are punched out of the albedo with alpha clip, so the sculpted lid rims stay intact.
- Separate left and right eyeballs sit in skin sockets. Each eyeball hangs from a pivot parented to `Head` (`EyeRightPivot`, `EyeLeftPivot`).
- Lid shape keys `eyeBlinkRight`, `eyeBlinkLeft`, `eyeBlinkRightHalf` and `eyeBlinkLeftHalf` roll the upper lid down over the ball. With closure `c` from 0 to 1, the runtime sets `blink = c` and `half = 4c(1-c)`.

`tools/pack-rob-eyes.py` then packs the export under the 2 MB River Quest asset limit: the punched albedo ships as WebP, and the face material uses alpha mask.

The web renderer finds those pivots and morph targets. The eyes look toward the camera or the water, make small saccades, and blink on the reference timing (80 ms close, 50 ms hold, soft reopen, gaps of about 2 to 5 seconds). During a blink the eyeball steps back slightly. Reduced motion and photo mode keep the eyes still and open.

## Licence

Blink timing and the motion rules used here follow Hasan's MIT-licensed eye-blink notes. The MIT notice is in `public/riverquest/notices.txt`.

## Rebuild captures on Google Drive

Drive folder: https://drive.google.com/drive/folders/1y7bjyVIyStgVHYjXRy1aIFLLDN1z53oX

- Face close-up with blinks, rebuilt eyeballs and lids (12 s, 1280x800, 2,590,150 bytes): https://drive.google.com/file/d/1ZCecVEgGaRYGkovhNTLnTJDuLEboqWXY/view
- Rebuild, eyes open: https://drive.google.com/file/d/1fYi0CTFtqlKd0cdRD8jCT0LsFw7Coxb6/view
- Rebuild, blink closed: https://drive.google.com/file/d/1De5XFzrIFzdZbp85u0pXiBnXV60tiFD2/view
- Earlier overlay stand-in, for comparison: https://drive.google.com/file/d/1OJ2T7aIkFK8gFlN1lLz1ztDGpkqbfHkh/view
- SHA-256 manifest: https://drive.google.com/file/d/13pWqxK0VaZDYqXDxyPtPDvccMoeC55iC/view

### Longer blink clips (capture mode)

Recorded with `?eyeCapture=1`, which shortens the blink gap to 2 to 4 seconds for capture only. The shipped timing is unchanged. The lids close fully on camera. At 30 fps each blink stays fully shut for 2 frames (about 67 ms) and at least half closed for 4 frames, which is why blinks are easy to miss at full speed.

- 30-second close-up with a timestamp (14,453,170 bytes): https://drive.google.com/file/d/1ODPTsiriATELVu6kEK6Ac1jhn41Ez9Nh/view
- The same close-up at quarter speed, 120 seconds, with the clock showing the original time (25,208,556 bytes): https://drive.google.com/file/d/1UfD0l5UDodE59WHx_g2RwMpq0tdN6ZNA/view
- Blinks fully closed at 0:00.6, 0:04.7, 0:07.9, 0:11.6, 0:15.2, 0:19.4, 0:23.8, 0:27.0 and 0:29.9
- Updated SHA-256 manifest: https://drive.google.com/file/d/1sGGrCkAr_xHCQ84sTbN_PoTR2slc_Bc5/view

### Longer breaks with live eyes

An unattended break and the toast after a tap each play three sips of beer or three puffs, then fishing resumes. Skip still ends either one. While the can or cigarette is at his mouth, the eyeBlink shapes stay fully shut and open again as it comes down. Between them Rob glances at the water or the camera, and blinks on the shipped timing. A cigarette exhale adds a slight squint.

- Full break clip (42 s, 960x720, 30 fps, 16,472,791 bytes): https://drive.google.com/file/d/1X4CDQSq3CKpDqeWm4NsOWPS4vdD00jNH/view
- Updated SHA-256 manifest: https://drive.google.com/file/d/1R3YhaPIhXbMAsupJbrsT3qKhlUYMTKG4/view

### Three sips or puffs, eyes shut at the mouth

In commit bcad7ac, both the tapped toast, which used to lift the can or cigarette once in 2.45 s, and the unattended break now play three drinks or three puffs before fishing resumes. Rob's lids stay shut while the can or cigarette is at his mouth. Skip still ends a break early.

- Three drinks in normal play (31.4 s, 12,627,362 bytes): https://drive.google.com/file/d/1oeeGF2Pjr-Az8-qLP8at3qqwhZf4zt8K/view
- Three puffs in normal play (32.4 s, 11,531,323 bytes): https://drive.google.com/file/d/10XWfNpON8PpIQqBkiWhHKXaZioOtX43U/view
- Updated SHA-256 manifest: https://drive.google.com/file/d/1v2gZAEJT-BXf8rWMkqaQobGCMfIGcSOB/view
