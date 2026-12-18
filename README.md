# ReelCam — Virtual Webcam for Chrome

Choose what you share from the Chrome toolbar while keeping your physical webcam off. ReelCam turns a video, still image, browser tab, window or entire screen into a camera feed on Windows 11. You can use it to demonstrate age checks that don’t require you to share your face with a private company. Your microphone settings stay untouched.

## What you can do

- **Run a demo.** Play a local recording or a direct video URL, then pause or loop the clip.
- **Share a workspace.** Show a single window or Chrome tab through the camera input.
- **Keep a standby screen ready.** Show a still image or looping video when you press Stop or a source disconnects.
- **Test camera workflows.** Replay the same clip to compare how your own app handles camera input.
- **Keep your face private.** Use ReelCam to demonstrate age-check options that let you verify your age without sharing your face with a private company.

## Get started

You need 64-bit Windows 11, Chrome 116 or later, Python 3.10 or later with Tk and Pillow, and FFmpeg on your PATH.

1. Keep the project in a permanent folder. Run `.\setup.ps1` there in 64-bit PowerShell as your normal Windows user.
2. Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select the `extension` folder.
3. Open ReelCam, select **File or image** and try `tests/sample.mp4` with **Loop** enabled.
4. Select **ReelCam** in the website’s camera menu. The test clip should appear as a solid red frame.

## Before sharing

Any app using ReelCam in your Windows session can see the same feed. Stop sharing before opening sensitive content. ReelCam tries to switch to black when the captured tab navigates, but the page can change before Chrome sends a notification.

Some websites reject virtual cameras. Protected video may appear black.

See the [user guide](GUIDE.md) for playback behavior, testing, removal and credits for the [UnityCapture](https://github.com/schellingb/UnityCapture) camera filter.
