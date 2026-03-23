import esbuild from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(__dirname, "..");

// Resolve @paperclipai/shared to the hoisted copy to avoid pnpm resolution issues
const sharedPath = path.join(packageRoot, "node_modules", "@paperclipai", "shared");

await esbuild.build({
  entryPoints: [path.join(packageRoot, "src/worker.ts")],
  outfile: path.join(packageRoot, "dist/worker.js"),
  bundle: true,
  format: "esm",
  platform: "node",
  target: ["node20"],
  sourcemap: true,
  alias: {
    "@paperclipai/shared": sharedPath,
  },
});

console.log("Worker bundled successfully");
