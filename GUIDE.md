# ReelCam user guide

Use a local video, still image, direct HTTP(S) media link, Chrome tab, window or screen as a video-only camera on 64-bit Windows 11.

## First use after setup

Run `.\setup.ps1` first if you have not registered the camera yet. Keep this project in place. The camera and Chrome companion use absolute paths.

1. In Chrome, open `chrome://extensions`, enable **Developer mode**, click **Load unpacked** and choose the **extension** folder beside this file.
2. Pin **ReelCam**. Open it once to start the companion. Under **Fallback media**, choose a local video or image. Close and reopen the popup after the file picker if necessary.
3. Choose **File or image** and try `tests/sample.mp4` with Loop enabled. It should show solid red. Use **Video URL** for a direct media link. For pages with a player, open the page and click **This tab**.
4. On a site that requests camera access, grant permission if appropriate and select **ReelCam** in its camera menu. You can also select it in `chrome://settings/content/camera`. The microphone stays as configured.
5. Check the site's preview before joining a call. Any app using ReelCam in your Windows session may see the same feed. Use one browser profile at a time.

## What to expect

- Local and URL videos support Play, Pause, Stop and Loop. Pause holds the last frame. Images stay on screen. Control a captured player on its own page.
- Stop, a disconnected source, a closed source tab or a finished non-looping file switches to your fallback. Fallback videos repeat independently. Missing or unreadable fallback media produces black.
- Switching tabs keeps sharing the original tab. Navigating it requests black output until you choose a source. This is best effort. Navigation notifications can arrive late, and a page can change without a navigation. Stop sharing before opening sensitive content.
- For a screen or window, choose a source in Chrome's picker. Leave the small control window open while sharing. Closing it stops sharing. Screen capture includes everything visible on that screen.
- Closing the toolbar popup leaves the feed running. Exiting Chrome or disabling ReelCam stops the companion. The underlying filter may show its own idle pattern while the companion is offline.
- Sources are fitted to 1280 × 720. Video decoding targets 30 fps. Captures target up to 20 fps and may slow under load. Websites may reject virtual cameras. Protected content may be blank. Direct URLs must be playable by FFmpeg without browser credentials.
- The companion only saves Loop and the fallback path in `%LOCALAPPDATA%\ReelCam\settings.json`. Chrome sends capture frames locally to the companion. A URL source connects directly to its media server. No audio is forwarded.

## Install again or remove

Run `.\setup.ps1` from this directory in 64-bit PowerShell as your normal Windows user after moving the project or changing Python or FFmpeg paths. Before moving, unregister from the old location. Use a path containing ASCII characters. Requires Chrome 116+, Python 3.10+ with Tk and Pillow, and FFmpeg on PATH. The setup script checks the included 64-bit camera filter hash and registers the camera and native messaging host under the current user. No OBS or system service is required.

To remove, remove ReelCam from Chrome, close apps using the camera and run `.\setup.ps1 -Uninstall`. This leaves your preference file intact. Do not run the vendor's separate installer.

## Components and tests

- `extension/` contains the Manifest V3 popup, service worker, offscreen tab capture and desktop picker. The manifest public key keeps the unpacked extension ID stable. The host accepts that ID only.
- `host/` contains the Python companion, media picker and shared memory sender. The DirectShow filter is [UnityCapture](https://github.com/schellingb/UnityCapture/tree/3ed54c325e0ad71afcf4f246c07e5e17b3d7f2d2) by Bernhard Schelling, based on UnityCam by MHD Yamen Saraiji. See the MIT notice in `vendor/UnityCapture/Source/UnityCaptureFilter.cpp`. ReelCam uses device slot 7. Keep it free in other UnityCapture applications.
- Close other ReelCam sessions before testing. From the project root run `python tests/feed.py` and `python tests/playback.py`. The first checks real DirectShow pixels. The second uses temporary settings for fallback and looping.
- Run `npm ci --prefix tests` and `node tests/browser.cjs` for the installed Chrome camera check. Set `REEL_BROWSER` to a Chromium test executable supporting unpacked extensions for the popup test and `node tests/capture.cjs`. The latter exercises the picker pipeline with a generated red tab. These browser tests assume default settings. Test the regular toolbar tab action, real monitor and window selection, and navigation separately before relying on them.


