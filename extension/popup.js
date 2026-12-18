const $ = (s) => document.querySelector(s);
const port = chrome.runtime.connect({ name: "panel" });
function send(op, extra = {}) {
  $("#error").textContent = "";
  port.postMessage({ op, ...extra });
}
port.onMessage.addListener((m) => {
  if (m.mode) {
    $("#status").textContent = m.mode;
    $("#loop").checked = m.loop;
    $("#pause").disabled = !m.canPause || m.mode === "Paused";
    $("#play").disabled =
      !m.source || ["Playing", "Sharing", "Loading", "Image"].includes(m.mode);
    $("#source").textContent =
      m.mode === "Sharing"
        ? "Live capture"
        : m.mode === "Fallback"
          ? "Fallback · " + m.fallback
          : m.source || "Choose a source";
    $("#fallback").textContent = m.fallback || "Black screen";
  }
  $("#error").textContent = m.error || "";
});
port.onDisconnect.addListener(
  () => ($("#status").textContent = "Disconnected"),
);
for (const op of ["play", "pause", "stop"])
  $("#" + op).onclick = () => send(op);
$("#loop").onchange = (e) => send("loop", { value: e.target.checked });
$("#pick").onclick = () => send("pick", { fallback: true });
$("#file").onclick = () => send("pick");
$("#link").onclick = () => {
  $("form").hidden = !$("form").hidden;
  $("input").focus();
};
$("form").onsubmit = (e) => {
  e.preventDefault();
  const url = $("input").value.trim();
  if (!/^https?:\/\//.test(url)) {
    $("#error").textContent = "Enter an HTTP or HTTPS video link.";
    return;
  }
  send("url", { url });
  $("form").hidden = true;
};
document
  .querySelectorAll("[data-share]")
  .forEach((b) => (b.onclick = () => send("share", { kind: b.dataset.share })));
