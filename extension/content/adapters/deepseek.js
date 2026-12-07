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
    if (el.tagName === "TEXTAREA") {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
      setter.call(el, text);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    } else {
      el.focus();
      el.textContent = text;
      el.dispatchEvent(new InputEvent("input", { bubbles: true, data: text, inputType: "insertText" }));
    }
  }

  function clickSend(el) {
    const container = el.closest("form") || el.parentElement || document;
    const buttons = [...container.querySelectorAll("div[role='button'], button")].filter(
      (b) => !b.disabled && b.getAttribute("aria-disabled") !== "true"
    );
    const btn = buttons[buttons.length - 1];
    if (btn) {
      btn.click();
      return;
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
