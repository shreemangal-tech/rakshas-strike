# Reality Strike V8 — Run locally

This is the complete portable game source from the deployed V8 revision 04d71ee34af86433e5d85dd5027c68e108bba352. It includes the vanilla JavaScript source, HTML/CSS, vendored Three.js with its license, original models, textures, animation atlases, art source materials and Blender Python generation scripts, and automated tests. Site-specific hosting identity and Git credentials are intentionally not included.

## Windows
1. Extract the ZIP.
2. Open PowerShell in the Reality-Strike-V8 folder.
3. If Python 3 is installed, run:
   `py -m http.server 8000 --directory dist`
4. Open http://localhost:8000 in Chrome, then choose Training arena.

## macOS / Linux
In the extracted folder run:
```sh
python3 -m http.server 8000 --directory dist
```
Open http://localhost:8000.

## Tests
With a modern Node.js version (22 or newer), from the extracted folder:
```sh
node --test
```

## Hosting and phone AR
Publish the contents of `dist/` using any HTTPS static host. Real camera access and WebXR require a supported browser and secure context; opening the HTML directly as a file or using an insecure phone-accessible LAN HTTP URL is not sufficient. Spatial AR requires compatible AR hardware and browser support. Camera Motion mode is an alternate rotation-only mode. No backend, React, Unity, npm installation or build step is needed for the existing game. Blender is only needed if regenerating the art, not to play.

The cloud browser playtest exercised the Lite training mode. Physical phone AR, camera and GPU validation remain outstanding.
