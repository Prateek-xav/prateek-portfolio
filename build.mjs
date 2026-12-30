import { fileURLToPath } from "node:url";
import { build } from "esbuild";

await build({
  entryPoints: [fileURLToPath(new URL("./src/scene.js", import.meta.url))],
  outfile: fileURLToPath(new URL("./site/assets/scene.js", import.meta.url)),
  bundle: true,
  minify: true,
  legalComments: "inline",
  target: ["es2022"],
});
