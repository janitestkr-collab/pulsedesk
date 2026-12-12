import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("../", import.meta.url));
const dist = path.join(root, "apps/web/dist");
const types = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript",
  ".svg": "image/svg+xml", ".woff": "font/woff", ".woff2": "font/woff2",
};

async function assets(request) {
  const name = new URL(request.url).pathname;
  const target = path.resolve(dist, "." + (name.includes(".") ? name : "/index.html"));
  const mime = types[path.extname(target)];
  if (!target.startsWith(dist + path.sep) || !mime) return new Response(null, { status: 404 });
  try {
    return new Response(await readFile(target), { headers: { "Content-Type": mime, "Cache-Control": "no-store" } });
  } catch {
    return new Response("Build the web app first.", { status: 404 });
  }
}

export async function preview(port = 0) {
  const result = await build({
    entryPoints: [path.join(root, "apps/worker/src/index.ts")],
    bundle: true, minify: true, write: false, format: "esm", platform: "neutral",
    target: "es2022", mainFields: ["module", "main"],
  });
  const { default: worker } = await import("data:text/javascript;base64," +
    Buffer.from(result.outputFiles[0].contents).toString("base64"));
  const server = createServer(async (req, res) => {
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const request = new Request(new URL(req.url, origin), {
        method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined,
      });
      const response = await worker.fetch(request, { ASSETS: { fetch: assets } });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(new Uint8Array(await response.arrayBuffer()));
    } catch {
      res.writeHead(500).end("Local preview failed.");
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  const origin = "http://127.0.0.1:" + server.address().port;
  return { origin, close: () => new Promise(resolve => server.close(resolve)) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { origin } = await preview(Number(process.env.PREVIEW_PORT ?? 8787));
  console.log("PulseDesk local sandbox", origin);
}
