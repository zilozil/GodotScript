(() => {
  const ASSISTANT_SELECTORS = [
    "[data-message-author-role='assistant']",
    "[data-testid='assistant-message']",
    "main .ds-markdown",
    ".ds-markdown",
    "main [class*='markdown']"
  ];

  function findInput() {
    return (
      document.querySelector("textarea#chat-input") ||
      document.querySelector("textarea[placeholder]") ||
      document.querySelector("main textarea") ||
      [...document.querySelectorAll("[contenteditable='true']")].filter((e) => e.offsetHeight > 20).pop() ||
      null
    );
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
      "div[role='button'][aria-label*='stop' i], button[aria-label*='stop' i], [class*='stop-button']"
    );
  }

  window.GS_ADAPTER = {
    name: "deepseek",
    findInput,
    getAssistantTexts,
    isBusy,
    sendUserMessage(text) {
      const el = findInput();
      if (!el) throw new Error("chat input not found on chat.deepseek.com");
      el.focus();
      setText(el, text);
      setTimeout(() => clickSend(el), 150);
    }
  };
})();
