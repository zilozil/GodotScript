(() => {
  const POLL_MS = 600;
  const STABLE_POLLS = 4;
  const REPLY_TIMEOUT_MS = 300000;
  const MAX_STEPS = 40;
  const MAX_NUDGES = 3;

  let running = false;
  let steps = 0;
  let nudges = 0;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const el = (id) => document.getElementById(id);
  const status = (text) => {
    const s = el("gs-status");
    if (s) s.textContent = text;
  };

  function setButtons() {
    const start = el("gs-start");
    const stop = el("gs-stop");
    if (start) start.disabled = running;
    if (stop) stop.disabled = !running;
  }

  function runtimeSend(msg) {
    const api = globalThis.browser || chrome;
    return api.runtime.sendMessage(msg);
  }

  function rpc(tool, args) {
    return runtimeSend({ type: "rpc", tool, args: args || {} }).then((r) => {
      if (!r) throw new Error("background page returned nothing");
      return r;
    });
  }

  function snapshot() {
    const texts = window.GS_ADAPTER.getAssistantTexts();
    return { count: texts.length, last: texts.length ? texts[texts.length - 1] : "" };
  }

  function inputHasText() {
    try {
      const el = window.GS_ADAPTER.findInput();
      if (!el) return false;
      const v = el.tagName === "TEXTAREA" || el.tagName === "INPUT" ? el.value : el.textContent || "";
      return v.trim().length > 0;
    } catch (e) {
      return false;
    }
  }

  async function waitForReply(prev) {
    const t0 = Date.now();
    let last = null;
    let stable = 0;
    while (Date.now() - t0 < REPLY_TIMEOUT_MS && running) {
      await sleep(POLL_MS);
      let texts;
      try {
        texts = window.GS_ADAPTER.getAssistantTexts();
      } catch (e) {
        status(`adapter error: ${e.message || e}`);
        return null;
      }
      const cur = texts.length ? texts[texts.length - 1] : "";
      const isNew = texts.length > prev.count || (cur && cur !== prev.last);
      if (!isNew) {
        stable = 0;
        last = null;
        continue;
      }
      if (window.GS_ADAPTER.isBusy && window.GS_ADAPTER.isBusy()) {
        stable = 0;
        last = cur;
        continue;
      }
      if (cur === last) {
        stable += 1;
      } else {
        stable = 1;
        last = cur;
      }
      if (stable >= STABLE_POLLS && cur) {
        return cur;
      }
    }
    return null;
  }

  async function run(task) {
    running = true;
    steps = 0;
    nudges = 0;
    setButtons();
    try {
      const health = await runtimeSend({ type: "health" });
      if (!health || !health.ok) {
        throw new Error("bridge not reachable - run ./install/start.sh");
      }
      if (!health.godot) {
        throw new Error("bridge is up but Godot is not - enable the GodotScript plugin in the editor");
      }
      status("connected, sending task");
      window.GS_ADAPTER.sendUserMessage(window.GS_PROTOCOL.buildFirstMessage(task));
      await sleep(900);
      if (inputHasText()) {
        status("typed into the chat but NOT submitted - press Enter in the chat box once");
      }
      let prev = snapshot();
      while (running) {
        if (steps >= MAX_STEPS) {
          status(`stopped: max steps (${MAX_STEPS}) reached`);
          break;
        }
        status(`waiting for AI reply (step ${steps + 1})`);
        const reply = await waitForReply(prev);
        if (!running) break;
        prev = snapshot();
        if (reply === null) {
          status("timed out waiting for reply");
          break;
        }
        const parsed = window.GS_PROTOCOL.parseCommand(reply);
        if (!parsed.ok) {
          nudges += 1;
          steps += 1;
          if (nudges > MAX_NUDGES) {
            status("stopped: AI keeps replying without a command block");
            break;
          }
          status("no command block, nudging AI");
          window.GS_ADAPTER.sendUserMessage(window.GS_PROTOCOL.nudgeMessage(parsed.reason));
          continue;
        }
        const cmd = parsed.command;
        if (cmd.tool === "done") {
          status(`done: ${(cmd.args && cmd.args.summary) || "task complete"}`);
          break;
        }
        steps += 1;
        status(`running tool ${cmd.tool} (step ${steps})`);
        const result = await rpc(cmd.tool, cmd.args);
        if (result && result.ok === false && result.error) {
          status(`tool error: ${String(result.error).slice(0, 120)}`);
        }
        window.GS_ADAPTER.sendUserMessage(window.GS_PROTOCOL.resultMessage(cmd.tool, result));
        await sleep(300);
      }
    } catch (e) {
      status(`error: ${(e && e.message) || e}`);
    } finally {
      running = false;
      setButtons();
    }
  }

  function start() {
    if (running) return;
    if (!window.GS_ADAPTER) {
      status("site adapter not loaded");
      return;
    }
    const task = el("gs-task").value.trim();
    if (!task) {
      status("describe what to build first");
      return;
    }
    el("gs-task").value = "";
    run(task);
  }

  function stop() {
    running = false;
    status("stopped by user");
    setButtons();
  }

  async function refreshHealth() {
    try {
      const h = await runtimeSend({ type: "health" });
      const dot = el("gs-dot");
      if (!h || !h.ok) {
        status("bridge: not running (./install/start.sh)");
        if (dot) dot.className = "gs-dot gs-red";
      } else if (!h.godot) {
        status("bridge: up | Godot: plugin not enabled");
        if (dot) dot.className = "gs-dot gs-yellow";
      } else {
        status("connected to Godot");
        if (dot) dot.className = "gs-dot gs-green";
      }
    } catch (e) {
      status("extension error: " + (e.message || e));
    }
  }

  function mount() {
    if (document.getElementById("gs-bar")) return;
    const bar = document.createElement("div");
    bar.id = "gs-bar";
    bar.innerHTML = `
      <div class="gs-head"><span class="gs-dot" id="gs-dot"></span><span class="gs-title">GodotScript</span></div>
      <textarea id="gs-task" rows="2" placeholder="Describe what to build in Godot..."></textarea>
      <div class="gs-row">
        <button id="gs-start">▶ Start</button>
        <button id="gs-stop" disabled>■ Stop</button>
      </div>
      <div id="gs-status">checking bridge...</div>
    `;
    document.body.appendChild(bar);
    el("gs-start").addEventListener("click", start);
    el("gs-stop").addEventListener("click", stop);
    refreshHealth();
    setInterval(refreshHealth, 10000);
  }

  function init() {
    if (!window.GS_PROTOCOL || !window.GS_ADAPTER) {
      setTimeout(init, 300);
      return;
    }
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", mount);
    } else {
      mount();
    }
  }

  init();
})();
