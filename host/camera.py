"""Chrome Native Messaging companion. Only the picker can introduce local paths."""

import base64
import io
import json
import os
import struct
import subprocess
import sys
import threading
import time
from pathlib import Path
from urllib.parse import urlsplit

import output
from PIL import Image, ImageOps

lock = threading.RLock()
prefs = Path(os.environ["LOCALAPPDATA"]) / "ReelCam" / "settings.json"
try:
    settings = json.loads(prefs.read_text(encoding="utf8"))
except (OSError, ValueError):
    settings = {}
fallback = settings.get("fallback", "")
loop = settings.get("loop", False)
selected = ""
mode = "Ready"
paused = False
generation = 0
process = None
capture = None
picker = threading.Lock()
pictures = {".png", ".jpg", ".jpeg", ".bmp", ".webp", ".gif", ".tiff"}


def send(**msg):
    data = json.dumps(msg).encode()
    with lock:
        sys.stdout.buffer.write(struct.pack("<I", len(data)) + data)
        sys.stdout.buffer.flush()


def status(error=""):
    send(
        mode="Paused" if paused else mode,
        loop=loop,
        fallback=Path(fallback).name,
        source="Online video"
        if selected.startswith(("http:", "https:"))
        else Path(selected).name,
        canPause=mode == "Playing",
        error=error,
    )


def save():
    prefs.parent.mkdir(exist_ok=True)
    prefs.write_text(json.dumps(dict(fallback=fallback, loop=loop)), encoding="utf8")


def convert(image):
    image = ImageOps.pad(image.convert("RGB"), (output.W, output.H), color="black")
    return image.convert("RGBA").tobytes("raw", "RGBA", 0, -1)


def reset():
    global generation, process, paused, capture, mode
    generation += 1
    if process and process.poll() is None:
        process.kill()
    process = capture = None
    paused = False
    mode = "Black"
    output.frame = output.BLACK


def start(path, standby=False, error=""):
    global mode
    reset()
    if path:
        mode = "Fallback" if standby else "Loading"
        threading.Thread(
            target=decode, args=(path, standby, generation), daemon=True
        ).start()
    status(error)


def decode(path, standby, ticket):
    global mode, process
    try:
        remote = path.startswith(("http://", "https://"))
        if not remote and Path(path).suffix.lower() in pictures:
            with Image.open(path) as image:
                data = convert(ImageOps.exif_transpose(image))
            with lock:
                if ticket == generation:
                    output.frame = data
                    mode = "Fallback" if standby else "Image"
                    status()
            return
        cmd = [
            os.getenv("REEL_FFMPEG", "ffmpeg"),
            "-v",
            "error",
            "-nostdin",
            "-protocol_whitelist",
            "http,https,tcp,tls" if remote else "file",
            "-format_whitelist",
            "mov,matroska,webm,avi,mpeg,mpegts,flv,asf,ogg,mp4",
        ]
        if remote:
            cmd += ["-rw_timeout", "10000000"]
        cmd += [
            "-i",
            path,
            "-an",
            "-sn",
            "-dn",
            "-vf",
            "fps=30,scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,vflip",
            "-pix_fmt",
            "rgba",
            "-f",
            "rawvideo",
            "pipe:1",
        ]
        while True:
            with lock:
                if ticket != generation:
                    return
                process = p = subprocess.Popen(
                    cmd,
                    stdout=subprocess.PIPE,
                    stdin=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    creationflags=subprocess.CREATE_NO_WINDOW,
                )
            deadline = time.monotonic()
            count = 0
            with p, p.stdout:
                while True:
                    data = p.stdout.read(len(output.BLACK))
                    if len(data) != len(output.BLACK):
                        break
                    while paused and generation == ticket:
                        time.sleep(0.04)
                        deadline = time.monotonic()
                    time.sleep(max(0, deadline - time.monotonic()))
                    with lock:
                        if ticket != generation:
                            return
                        if not paused:
                            output.frame = data
                        if not count:
                            mode = "Fallback" if standby else "Playing"
                            status()
                    count += 1
                    deadline = max(deadline + 1 / 30, time.monotonic())
            with lock:
                if ticket != generation:
                    return
                if not count or p.returncode:
                    raise ValueError()
                if not standby and not loop:
                    start(fallback, True)
                    return
    except Exception:
        with lock:
            if ticket == generation:
                start(
                    "" if standby else fallback,
                    True,
                    "Fallback unavailable" if standby else "Media unavailable",
                )


def choose(standby):
    global fallback, selected
    if not picker.acquire(False):
        return
    try:
        # Tk owns its own main thread. The messaging pipe remains responsive.
        path = subprocess.check_output(
            [
                sys.executable,
                str(Path(__file__).with_name("picker.py")),
                "fallback" if standby else "source",
            ],
            stdin=subprocess.DEVNULL,
            creationflags=subprocess.CREATE_NO_WINDOW,
        ).decode("utf8")
        with lock:
            if path and standby:
                fallback = path
                save()
                if mode == "Fallback":
                    start(path, True)
            elif path:
                selected = path
                send(chosen=True)
            status()
    except Exception:
        status("Could not open file picker")
    finally:
        picker.release()


def command(m):
    global loop, selected, paused, mode, capture
    op = m["op"]
    if op == "pick":
        threading.Thread(
            target=choose, args=(bool(m.get("fallback")),), daemon=True
        ).start()
    elif op == "url":
        url = m["url"].strip()
        if not url.startswith(("http://", "https://")) or not urlsplit(url).hostname:
            return status("Use an HTTP or HTTPS media link")
        selected = url
        start(url)
    elif op == "loop":
        loop = bool(m["value"])
        save()
        status()
    elif op == "pause" and mode == "Playing":
        paused = True
        status()
    elif op == "play":
        if paused:
            paused = False
            status()
        elif selected:
            start(selected)
        else:
            status("Choose a video or image first")
    elif op == "stop":
        start(fallback, True)
    elif op == "black":
        start("")
    elif op == "capture":
        reset()
        capture = m["id"]
        mode = "Sharing"
        status()
    elif op == "frame":
        if capture and capture == m["id"]:
            with Image.open(io.BytesIO(base64.b64decode(m["data"]))) as image:
                if image.size != (1280, 720):
                    raise ValueError()
                output.frame = convert(image)
        send(ack=m["id"])
    else:
        status()


if __name__ == "__main__":
    try:
        while prefix := sys.stdin.buffer.read(4):
            (length,) = struct.unpack("<I", prefix)
            if length > 4000000:
                break
            raw = sys.stdin.buffer.read(length)
            if len(raw) != length:
                break
            with lock:
                try:
                    command(json.loads(raw))
                except Exception:
                    status("Unable to process request")
    finally:
        with lock:
            reset()
        time.sleep(0.08)
