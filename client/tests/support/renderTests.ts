import { fileURLToPath } from "node:url";
import { createServer } from "vite";

/** The Node test glob loads .ts files. Vite resolves JSX and aliases for the tests that render a page. */
export async function loadRenderTests(path: string) {
  const vite = await createServer({
    root: fileURLToPath(new URL("../..", import.meta.url)),
    logLevel: "error",
    define: {
      "import.meta.env.VITE_SUPABASE_URL": JSON.stringify("https://example.invalid"),
      "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify("test-key"),
    },
    server: { middlewareMode: true, ws: false, watch: null },
  });
  try {
    await vite.ssrLoadModule(path);
  } finally {
    await vite.close();
  }
}
