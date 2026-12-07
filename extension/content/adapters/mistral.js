(() => {
  const ASSISTANT_SELECTORS = [
    "[data-message-author-role='assistant']",
    "[data-testid='assistant-message']",
    "main [class*='assistant'] [class*='markdown']",
    "main .prose",
    "main [class*='message'] [class*='markdown']"
  ];

  const INPUT_SELECTORS = [
    "main textarea",
    "form textarea",
    "textarea[placeholder]",
    "[contenteditable='true'][role='textbox']"
  ];

  function findInput() {
    for (const sel of INPUT_SELECTORS) {
      const nodes = [...document.querySelectorAll(sel)].filter((e) => e.offsetHeight > 10);
      if (nodes.length > 0) return nodes[nodes.length - 1];
    }
    return [...document.querySelectorAll("[contenteditable='true']")].filter((e) => e.offsetHeight > 20).pop() || null;
  }

  function setText(el, text) {
    el.focus();
    if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") {
      const proto = el.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value").set.call(el, text);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    } else {
      document.execCommand("selectAll", false, null);
      document.execCommand("insertText", false, text);
      el.dispatchEvent(new InputEvent("input", { bubbles: true }));
    }
  }

  function composerOf(el) {
    return (
      el.closest("form") ||
      el.closest("[class*='composer' i], [class*='input-container' i], [class*='chat-input' i]") ||
      el.parentElement ||
      document
    );
  }

  function clickSend(el) {
    const scopes = [composerOf(el), el.closest("main") || document, document];
    for (const scope of scopes) {
      const byLabel = [
        ...scope.querySelectorAll("button[aria-label*='send' i], button[type='submit'], div[role='button'][aria-label*='send' i]")
      ].find((b) => !b.disabled && b.getAttribute("aria-disabled") !== "true");
      if (byLabel) {
        byLabel.click();
        return;
      }
    }
    for (const scope of scopes) {
      const iconButtons = [...scope.querySelectorAll("div[role='button'], button")].filter(
        (b) => !b.disabled && b.getAttribute("aria-disabled") !== "true" && b.querySelector("svg")
      );
      const btn = iconButtons[iconButtons.length - 1];
      if (btn) {
        btn.click();
        return;
      }
    }
    el.focus();
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true }));
  }

  function getAssistantTexts() {
    for (const sel of ASSISTANT_SELECTORS) {
      const nodes = [...document.querySelectorAll(sel)];
      if (nodes.length > 0) {
        return nodes.map((n) => (n.innerText || n.textContent || "").trim()).filter((t) => t.length > 0);
      }
    }
    return [];
  }

  function isBusy() {
    return !!document.querySelector(
      "button[aria-label*='stop' i], div[role='button'][aria-label*='stop' i], [data-testid*='stop' i]"
    );
  }

  window.GS_ADAPTER = {
    name: "mistral",
    findInput,
    getAssistantTexts,
    isBusy,
    sendUserMessage(text) {
      const el = findInput();
      if (!el) throw new Error("chat input not found on chat.mistral.ai");
      el.focus();
      setText(el, text);
      setTimeout(() => clickSend(el), 150);
    }
  };
})();
