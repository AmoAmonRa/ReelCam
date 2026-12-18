import base64
import io
import json
import struct
import subprocess as sp
import time
from pathlib import Path

from PIL import Image

p = sp.Popen([str(Path("host/launch.cmd").resolve())], stdin=sp.PIPE, stdout=sp.PIPE)


def msg(**kw):
    b = json.dumps(kw).encode()
    p.stdin.write(struct.pack("<I", len(b)) + b)
    p.stdin.flush()
    response = json.loads(p.stdout.read(struct.unpack("<I", p.stdout.read(4))[0]))
    print(response)
    return response


def pixels():
    time.sleep(0.15)
    out = sp.check_output(
        [
            "ffmpeg",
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
            "-pix_fmt",
            "rgb24",
            "-f",
            "rawvideo",
            "-",
        ],
        timeout=10,
    )
    print(out[:3], out[-3:])
    return out


try:
    msg(op="status")
    msg(op="capture", id="a")
    im = Image.new("RGB", (1280, 720), "blue")
    im.paste("red", (0, 0, 1280, 360))
    b = io.BytesIO()
    im.save(b, "JPEG")
    data = base64.b64encode(b.getvalue()).decode()
    msg(op="frame", id="a", data=data)
    out = pixels()
    assert out[0] > 240 and out[-1] > 240
    msg(op="black")
    msg(op="frame", id="a", data=data)
    assert not any(pixels())
finally:
    p.stdin.close()
    p.wait(timeout=5)
