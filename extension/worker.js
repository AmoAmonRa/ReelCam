let port, last, active, creating, chooser;
const ui = new Set();
const tell = (msg) => {
  for (const client of ui) client.postMessage(msg);
};
const error = (e) => tell({ error: e.message || String(e) });
function native(msg) {
  if (!port) {
    port = chrome.runtime.connectNative("app.reelcam.host");
    port.onMessage.addListener((m) => {
      if (m.ack) {
        if (active?.id === m.ack) relay({ op: "ack", id: m.ack });
      } else if (m.chosen) {
        end("play");
      } else {
        last = m;
        tell(m);
      }
    });
    port.onDisconnect.addListener(() => {
      const reason = chrome.runtime.lastError?.message;
      port = last = null;
      end();
      error(new Error(reason || "Companion disconnected. Reopen ReelCam."));
    });
  }
  port.postMessage(msg);
}
const relay = (m) =>
  chrome.runtime.sendMessage({ ...m, to: "offscreen" }).catch(() => {});
function end(op) {
  if (chooser) {
    chrome.windows.remove(chooser).catch(() => {});
    chooser = null;
  }
  const old = active;
  active = null;
  if (old) relay({ op: "close", id: old.id });
  if (op) native({ op });
}
async function documentReady() {
  if (await chrome.offscreen.hasDocument()) return;
  creating ??= chrome.offscreen
    .createDocument({
      url: "capture.html",
      reasons: ["USER_MEDIA", "DISPLAY_MEDIA"],
      justification:
        "Keep the chosen video source running after the popup closes.",
    })
    .finally(() => (creating = null));
  await creating;
}
async function share(kind) {
  if (kind !== "tab") {
    if (chooser) await chrome.windows.remove(chooser).catch(() => {});
    const win = await chrome.windows.create({
      type: "popup",
      url: chrome.runtime.getURL("capture.html?" + kind),
      width: 380,
      height: 225,
    });
    chooser = win.id;
    return;
  }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const id = crypto.randomUUID();
  end("black");
  active = { id, tab: tab.id };
  try {
    const source = await chrome.tabCapture.getMediaStreamId({
      targetTabId: tab.id,
    });
    await documentReady();
    if (active?.id !== id) return;
    native({ op: "capture", id });
    await chrome.runtime.sendMessage({
      to: "offscreen",
      op: "open",
      id,
      source,
      tabMode: true,
    });
  } catch (e) {
    if (active?.id === id) end("stop");
    throw e;
  }
}
chrome.runtime.onConnect.addListener((client) => {
  if (client.name !== "panel") return;
  ui.add(client);
  client.onDisconnect.addListener(() => ui.delete(client));
  client.onMessage.addListener((m) => {
    if (m.op === "share") share(m.kind).catch(error);
    else {
      if (["play", "url", "stop"].includes(m.op)) end();
      native(m);
    }
  });
  if (last) client.postMessage(last);
  native({ op: "status" });
});
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (sender.url?.split("?")[0] !== chrome.runtime.getURL("capture.html"))
    return;
  if (m.op === "desktop" && sender.tab && sender.tab.windowId === chooser) {
    chooser = null;
    end("black");
    active = { id: m.id, window: sender.tab.windowId };
    native({ op: "capture", id: m.id });
    reply(true);
    return;
  }
  if (active?.id !== m.id) return;
  if (m.op === "frame") native(m);
  if (m.op === "ended") {
    end("stop");
    if (m.error) error(Error(m.error));
  }
});
chrome.windows.onRemoved.addListener((id) => {
  if (chooser === id) chooser = null;
  if (active?.window === id) end("stop");
});
function navigation(e) {
  if (active?.tab === e.tabId && e.frameId === 0) end("black");
}
for (const event of [
  "onBeforeNavigate",
  "onCommitted",
  "onHistoryStateUpdated",
  "onReferenceFragmentUpdated",
]) {
  chrome.webNavigation[event].addListener(navigation);
}
chrome.tabs.onRemoved.addListener((id) => {
  if (active?.tab === id) end("stop");
});
chrome.tabs.onReplaced.addListener((_, id) => {
  if (active?.tab === id) end("black");
});
