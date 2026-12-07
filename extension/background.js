const BRIDGE = "http://127.0.0.1:8766";
const api = globalThis.browser || chrome;

api.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === "rpc") {
    fetch(`${BRIDGE}/rpc`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tool: msg.tool, args: msg.args || {} })
    })
      .then(async (r) => {
        try {
          sendResponse(await r.json());
        } catch (e) {
          sendResponse({ ok: false, error: `bad bridge response (${r.status}): ${e}` });
        }
      })
      .catch((e) => {
        sendResponse({ ok: false, error: `cannot reach bridge at ${BRIDGE} - run ./install/start.sh (${e.message || e})` });
      });
    return true;
  }

  if (msg && msg.type === "health") {
    fetch(`${BRIDGE}/health`)
      .then((r) => r.json())
      .then(sendResponse)
      .catch((e) => sendResponse({ ok: false, bridge: false, godot: false, error: e.message || String(e) }));
    return true;
  }

  return undefined;
});
