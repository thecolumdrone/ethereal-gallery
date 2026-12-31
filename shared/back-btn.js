(() => {
  if (document.getElementById("gallery-back-host")) return;
  if (new URLSearchParams(location.search).get("preview") === "1") return;

  const host = document.createElement("div");
  host.id = "gallery-back-host";
  host.style.position = "fixed";
  host.style.top = "16px";
  host.style.left = "16px";
  host.style.zIndex = "2147483647";

  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `
    <style>
      a {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 8px 14px;
        border-radius: 999px;
        text-decoration: none;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
        font-size: 13px;
        font-weight: 500;
        letter-spacing: 0.01em;
        color: rgba(245, 247, 255, 0.92);
        background: rgba(12, 14, 24, 0.58);
        border: 1px solid rgba(255, 255, 255, 0.16);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        box-shadow: 0 6px 24px rgba(0, 0, 0, 0.35);
        transition: transform 0.2s ease, background 0.2s ease, border-color 0.2s ease;
      }
      a:hover {
        background: rgba(22, 26, 44, 0.82);
        border-color: rgba(255, 255, 255, 0.38);
        transform: translateX(-2px);
      }
    </style>
    <a id="gallery-back-link" href="../../" aria-label="Back to Gallery">← Gallery</a>
  `;

  const link = shadow.getElementById("gallery-back-link");
  const isEmbedded = window.parent && window.parent !== window;

  link.addEventListener("click", (e) => {
    if (isEmbedded) {
      e.preventDefault();
      window.parent.postMessage({ type: "gallery:close" }, location.origin === "null" ? "*" : location.origin);
    }
  });

  if (isEmbedded) {
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        window.parent.postMessage({ type: "gallery:close" }, location.origin === "null" ? "*" : location.origin);
      }
    });
  }

  document.body.appendChild(host);
})();
