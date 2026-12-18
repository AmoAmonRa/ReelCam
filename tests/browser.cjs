const { chromium } = require("playwright"),
  path = require("path");
(async () => {
  const ext = path.resolve("extension");
  const ctx = await chromium.launchPersistentContext("", {
    ...(process.env.REEL_BROWSER
      ? { executablePath: process.env.REEL_BROWSER }
      : { channel: process.env.REEL_CHANNEL || "chrome" }),
    headless: true,
    args: [
      "--load-extension=" + ext,
      "--disable-extensions-except=" + ext,
    ],
    ignoreDefaultArgs: ["--disable-extensions"],
  });
  try {
    const page = ctx.pages()[0];
    const server = require("http")
      .createServer((req, res) => {
        if (req.url === "/sample.mp4") {
          res.setHeader("Content-Type", "video/mp4");
          return res.end(require("fs").readFileSync("tests/sample.mp4"));
        }
        res.end("<title>Camera test</title>");
      })
      .listen(0, "127.0.0.1");
    try {
      await new Promise((r) => server.once("listening", r));
      const origin = "http://127.0.0.1:" + server.address().port;
      await ctx.grantPermissions(["camera"], { origin });
      await page.goto(origin);
      console.log(
        "camera",
        await page.evaluate(async () => {
          const cam = (await navigator.mediaDevices.enumerateDevices()).find(
            (x) => x.label.includes("ReelCam"),
          );
          if (!cam) throw Error("Camera missing");
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { deviceId: { exact: cam.deviceId } },
          });
          const track = stream.getVideoTracks()[0];
          const label = track.label;
          window.testVideo = document.createElement("video");
          testVideo.srcObject = stream;
          await testVideo.play();
          return label;
        }),
      );
      if (!process.env.REEL_CHANNEL && !process.env.REEL_BROWSER) return;
      const panel = await ctx.newPage();
      panel.on("pageerror", console.error);
      await panel.goto(
        "chrome-extension://gakokahjmnjggfnhnhpclmbkahmndlhg/popup.html",
      );
      const mode = async (name) => {
        await panel
          .locator("#status")
          .getByText(name, { exact: true })
          .waitFor({ timeout: 6000 });
        console.log(name);
      };
      await mode("Ready");
      await panel.click("#link");
      await panel.fill("input[type=url]", origin + "/sample.mp4");
      await panel.click("form button");
      await mode("Playing");
      await panel.click("#pause");
      await mode("Paused");
      await page.waitForFunction(
        () => {
          const ctx = document.createElement("canvas").getContext("2d");
          ctx.drawImage(testVideo, 0, 0, 20, 20);
          const [r, g, b] = ctx.getImageData(10, 10, 1, 1).data;
          return r > 200 && g < 50 && b < 50;
        },
        null,
        { timeout: 4000 },
      );
      console.log("Camera received red frame");
      await panel.click("#play");
      await mode("Playing");
      await panel.click("#stop");
      await mode("Black");
    } finally {
      server.close();
    }
  } finally {
    await ctx.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
