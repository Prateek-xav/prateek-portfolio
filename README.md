# Prateek Kumar portfolio

An AI and automation portfolio with four project write-ups and an interactive Three.js hero. Contact and collaboration links point to public LinkedIn and GitHub profiles. The site has no backend, credentials, or third-party runtime scripts.

## Preview locally

Serve the prebuilt `site` directory. Python is one option.

```sh
python -m http.server 8080 --directory site
```

Open `http://localhost:8080`. The WebP hero appears first while the 3D scene starts automatically. The scene includes head tracking near the character, a purple cursor light, scroll-driven typing, and a right-shoulder camera transition. On a touch screen, tap near the character to aim the light and head. The WebP remains available if WebGL is unavailable. For a double-click offline preview, use the separate standalone HTML file.

## Package with Docker

```sh
docker build -t prateek-portfolio .
docker run --rm -p 8080:8080 prateek-portfolio
```

The image serves the prebuilt site through Nginx on port 8080. You can also publish the contents of `site/` to a static host without Docker. Use a host that serves the `.glb` file and supports relative asset paths.

## Edit

- `site/index.html` contains portfolio copy, project details, credentials, and links.
- `site/assets/site.css` contains layout and colors.
- `site/assets/site.js` controls filters, project dialogs, and lazy loading.
- `src/scene.js` and `src/character-controls.mjs` contain editable Three.js scene and interaction code.
- `site/assets/avatar.glb` contains the compressed character, with the head pivot and ten finger shape keys. `site/assets/hero.webp` is the static hero image.

After changing Three.js source, rebuild the browser bundle.

```sh
npm ci
npm run build
```
