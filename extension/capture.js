let session;
const canvas = document.createElement("canvas");
canvas.width = 1280;
canvas.height = 720;
const ctx = canvas.getContext("2d", { alpha: false });
function closeSource() {
  const old = session;
  session = null;
  if (!old) return;
  clearInterval(old.timer);
  old.video.srcObject?.getTracks().forEach((t) => t.stop());
  old.video.srcObject = null;
  ctx.clearRect(0, 0, 1280, 720);
}
async function openSource({ id, source, tabMode }) {
  closeSource();
  const video = document.createElement("video");
  video.muted = true;
  const current = (session = { id, video, busy: false });
  function finish(error) {
    if (session !== current) return;
    closeSource();
    chrome.runtime.sendMessage({ op: "ended", id, error });
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        mandatory: {
          chromeMediaSource: tabMode ? "tab" : "desktop",
          chromeMediaSourceId: source,
          maxWidth: 1280,
          maxHeight: 720,
          maxFrameRate: 24,
        },
      },
    });
    if (session !== current) return stream.getTracks().forEach((t) => t.stop());
    stream.getVideoTracks()[0].onended = () => finish();
    video.srcObject = stream;
    await video.play();
    if (session !== current) return;
    current.timer = setInterval(() => {
      if (current.busy || !video.videoWidth || session !== current) return;
      const scale = Math.min(1280 / video.videoWidth, 720 / video.videoHeight);
      const w = video.videoWidth * scale,
        h = video.videoHeight * scale;
      ctx.clearRect(0, 0, 1280, 720);
      ctx.drawImage(video, (1280 - w) / 2, (720 - h) / 2, w, h);
      current.busy = true;
      const data = canvas.toDataURL("image/jpeg", 0.84).split(",")[1];
      chrome.runtime
        .sendMessage({ op: "frame", id, data })
        .catch(() => finish());
    }, 50);
  } catch (e) {
    finish(e.message);
  }
}
chrome.runtime.onMessage.addListener((m) => {
  if (m.to !== "offscreen") return;
  if (m.op === "open" && !location.search) openSource(m);
  if (session?.id !== m.id) return;
  if (m.op === "close") {
    closeSource();
    if (location.search) window.close();
  }
  if (m.op === "ack") session.busy = false;
});

if (location.search) {
  const kind = location.search.slice(1);
  document.querySelector("main").hidden = false;
  const label = document.querySelector("p");
  const stop = document.querySelector("button");
  stop.onclick = () => window.close();
  chrome.desktopCapture.chooseDesktopMedia([kind], async (source) => {
    if (!source) {
      if (chrome.runtime.lastError)
        label.textContent = chrome.runtime.lastError.message;
      else window.close();
      return;
    }
    const id = crypto.randomUUID();
    if (!(await chrome.runtime.sendMessage({ op: "desktop", id })))
      return window.close();
    await openSource({ id, source, tabMode: false });
    label.textContent = session
      ? "Sharing your " + kind + ". Keep this window open."
      : "Capture ended. You can close this window.";
    stop.textContent = session ? "Stop sharing" : "Close";
  });
}
