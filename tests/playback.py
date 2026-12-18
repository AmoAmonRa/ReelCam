"""Exercise natural end, loop, stop, disconnect and failed fallback with isolated preferences."""

import json
import os
import struct
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from queue import Empty, Queue
from threading import Thread

from PIL import Image


def run(directory):
    settings = directory / "ReelCam"
    settings.mkdir()
    video = Path("tests/sample.mp4").resolve()
    still = directory / "fallback.png"
    Image.new("RGB", (160, 90), "lime").save(still)
    (settings / "settings.json").write_text(json.dumps({"fallback": str(video)}))
    proc = subprocess.Popen(
        [sys.executable, "-u", "host/camera.py"],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        env={**os.environ, "LOCALAPPDATA": str(directory)},
    )
    messages = Queue()

    def receive():
        while prefix := proc.stdout.read(4):
            messages.put(json.loads(proc.stdout.read(struct.unpack("<I", prefix)[0])))

    Thread(target=receive, daemon=True).start()

    def check(op, expected, **extra):
        payload = json.dumps(dict(op=op, **extra)).encode()
        proc.stdin.write(struct.pack("<I", len(payload)) + payload)
        proc.stdin.flush()
        m = messages.get(timeout=4)
        assert m["mode"] == expected and not m["error"], m

    try:
        check("stop", "Fallback")
        for _ in range(3):
            m = messages.get(timeout=4)
            assert m["mode"] == "Fallback" and not m["error"], m
        check("capture", "Sharing", id="test")
        check("black", "Black")
        try:
            raise AssertionError(messages.get(timeout=0.3))
        except Empty:
            pass
    finally:
        proc.stdin.close()
        proc.wait(timeout=4)
    # Run media state tests in this process without using the user's settings.
    os.environ["LOCALAPPDATA"] = str(directory)
    sys.path.insert(0, str(Path("host").resolve()))
    import camera as c

    c.send = lambda **msg: None
    c.fallback = str(still)
    c.selected = str(video)

    def until(mode):
        for _ in range(100):
            if c.mode == mode:
                return
            time.sleep(0.05)
        raise AssertionError((mode, c.mode))

    c.command(dict(op="play"))
    until("Playing")
    until("Fallback")
    time.sleep(0.3)
    assert c.output.frame[1] == 255
    c.loop = True
    c.command(dict(op="play"))
    until("Playing")
    time.sleep(1.4)
    assert c.mode == "Playing"
    c.command(dict(op="stop"))
    until("Fallback")
    c.fallback = str(directory / "missing.png")
    c.command(dict(op="stop"))
    until("Black")
    assert c.output.frame == c.output.BLACK
    print("Playback and fallback tests passed.")


with tempfile.TemporaryDirectory() as directory:
    run(Path(directory))
