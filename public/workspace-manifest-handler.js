const WORKSPACE_MANIFEST_CACHE = "workspace-launcher-manifest-v1";
const WORKSPACE_MANIFEST_KEY = new Request(
  new URL("/__workspace-launcher-manifest__", self.location.origin),
);
const MANIFEST_PATH = "/manifest.webmanifest";

function createWorkspaceManifest(name) {
  const workspaceName =
    typeof name === "string" ? name.trim().slice(0, 160) : "";
  const displayName = workspaceName || "MattBees Water App";

  return {
    id: "/",
    name: displayName,
    short_name: displayName,
    description: "Offline-ready company water operations application",
    icons: [
      {
        src: "/mattbees-water-app.svg",
        type: "image/svg+xml",
        sizes: "any",
        purpose: "any maskable",
      },
    ],
    start_url: "/",
    scope: "/",
    background_color: "#0B3B45",
    theme_color: "#0B3B45",
    display: "standalone",
    orientation: "portrait",
  };
}

function manifestResponse(manifest) {
  return new Response(JSON.stringify(manifest), {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

self.addEventListener("fetch", (event) => {
  const requestUrl = new URL(event.request.url);
  if (
    event.request.method !== "GET" ||
    requestUrl.origin !== self.location.origin ||
    requestUrl.pathname !== MANIFEST_PATH
  ) {
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(WORKSPACE_MANIFEST_CACHE);
      const requestedName = requestUrl.searchParams.get("workspace");
      if (requestedName) {
        const response = manifestResponse(createWorkspaceManifest(requestedName));
        await cache.put(WORKSPACE_MANIFEST_KEY, response.clone());
        return response;
      }

      const savedManifest = await cache.match(WORKSPACE_MANIFEST_KEY);
      return savedManifest || manifestResponse(createWorkspaceManifest(""));
    })(),
  );
});
