// Only the generated test tab in a temporary browser profile is selected.
const { chromium } = require("playwright"),
  path = require("path");
(async () => {
  const ext = path.resolve("extension");
  const ctx = await chromium.launchPersistentContext("", {
    executablePath: process.env.REEL_BROWSER,
    headless: true,
    args: [
      "--load-extension=" + ext,
      "--disable-extensions-except=" + ext,
      "--auto-select-tab-capture-source-by-title=ReelCamSyntheticTab",
    ],
    ignoreDefaultArgs: ["--disable-extensions"],
  });
  try {
    const sw =
      ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
    const page = ctx.pages()[0];
    await page.goto(
      'data:text/html,<title>ReelCamSyntheticTab</title><body style="background:red">',
    );
    ctx.on("page", (p) => {
      p.on("pageerror", console.error);
      p.on("console", (m) => console.log(m.text()));
    });
    await sw.evaluate(async () => {
      await documentReady();
      const win = await chrome.windows.create({
        type: "popup",
        url: chrome.runtime.getURL("capture.html?tab"),
        width: 380,
        height: 225,
      });
      chooser = win.id;
    });
    await page.waitForTimeout(2500);
    console.log(await sw.evaluate(() => ({ last, active, chooser })));
    for (const p of ctx.pages())
      console.log(p.url(), await p.locator("body").innerText());
    const ok = await sw.evaluate(() => last?.mode === "Sharing");
    if (!ok) throw Error("Capture did not start");
    const bytes = require("child_process").execFileSync("ffmpeg", [
      "-v",
      "error",
      "-rtbufsize",
      "64M",
      "-f",
      "dshow",
      "-video_size",
      "1280x720",
      "-i",
      "video=ReelCam",
      "-frames:v",
      "1",
      "-vf",
      "scale=1:1",
      "-pix_fmt",
      "rgb24",
      "-f",
      "rawvideo",
      "-",
    ]);
    console.log(bytes);
    if (bytes[0] < 140 || bytes[1] > 40) throw Error("Expected red");
    await ctx.pages()[1].close();
    await page.waitForTimeout(400);
    console.log(await sw.evaluate(() => last.mode));
  } finally {
    await ctx.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
