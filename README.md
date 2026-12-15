# Clearsky ☁️

A clean, sky-blue glow-up site with a private face scan and personalized recommendations.

## Features
- **On-device analysis**: MediaPipe Face Landmarker (478 points) runs in the browser. Images are never uploaded.
- **Geometry**: the portrait is levelled and normalised, then 14 measurements are taken: face shape, symmetry, facial thirds, canthal tilt, width-to-height, eye spacing and openness, brow position, nose, mouth and lip ratios, chin-to-philtrum and jaw contour, each against a reference range.
- **Skin reading**: CIELAB sampling of cheeks, forehead, nose and under-eye for redness, texture (high-pass), T-zone shine and under-eye contrast.
- **Scale**: iris-calibrated (11.7 mm) pupillary distance and face width, used for exact frame sizing.
- **Colour**: skin undertone (CIELAB hue angle), hair, iris and lip colour, and skin-to-hair contrast set a personal palette, metals, frame colours and lip shades.
- **Ranked advice**: 22 haircuts, 12 frame shapes and 8 beard styles are scored against the measured needs of each face. The top picks and the worst fit are shown with the numbers that chose them.
- **Report**: capture confidence, ranked priorities, a morning and evening regimen, and hair, frames, facial hair, brows and makeup recommendations, each with the measurement behind it. Can be saved as a PDF.

## Run locally
The camera needs `https://` or `localhost`:
```bash
python3 -m http.server 8000
```

## Deploy
Static, no build step: GitHub Pages, Netlify or Vercel.

## Files
- `analysis.js`: alignment, geometry, skin and scale engine
- `engine.js`: reference ranges and the rules-based recommendation engine
- `app.js`: camera and upload, pipeline, report rendering
- `index.html`, `styles.css`: liquid-glass interface

*Estimates from a 2D image. Not medical advice.*
