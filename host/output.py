"""ReelCam's UnityCapture slot 7 sender. Frames are bottom-up RGBA."""

import ctypes as c
import threading
import time
from ctypes import wintypes as w

W, H = 1280, 720
BLACK = bytes(W * H * 4)
k = c.WinDLL("kernel32", use_last_error=True)


def api(name, result, *args):
    f = getattr(k, name)
    f.restype, f.argtypes = result, args
    return f


handle, word, string = w.HANDLE, w.DWORD, w.LPCWSTR
owner = api("CreateMutexW", handle, c.c_void_p, w.BOOL, string)(
    None, True, "ReelCam_ActiveSender7"
)
if not owner or c.get_last_error() == 183:  # ERROR_ALREADY_EXISTS
    raise RuntimeError("ReelCam is already running in another browser profile.")
mutex = api("CreateMutexW", handle, c.c_void_p, w.BOOL, string)(
    None, False, "UnityCapture_Mutx7"
)
event = api("CreateEventW", handle, c.c_void_p, w.BOOL, w.BOOL, string)
want = event(None, False, False, "UnityCapture_Want7")
sent = event(None, False, False, "UnityCapture_Sent7")
wait = api("WaitForSingleObject", word, handle, word)
release = api("ReleaseMutex", w.BOOL, handle)
signal = api("SetEvent", w.BOOL, handle)
mapping = api(
    "CreateFileMappingW", handle, handle, c.c_void_p, word, word, word, string
)(-1, None, 4, 0, 3840 * 2160 * 8 + 36, "UnityCapture_Data7")
view = api("MapViewOfFile", c.c_void_p, handle, word, word, word, c.c_size_t)(
    mapping, 2, 0, 0, 32 + len(BLACK)
)
if not all((view, mutex, want, sent)):
    raise c.WinError(c.get_last_error())
header = (word * 8).from_address(view)
frame = BLACK


def publish():
    previous = None
    while True:
        # Keep the filter alive even with a still picture or paused source.
        wait(want, 40)
        if wait(mutex, 40) in (0, 128):
            try:
                current = frame
                if previous is not current:
                    header[:] = (3840 * 2160 * 8, W, H, W, 0, 1, 0, 1500)
                    c.memmove(view + 32, current, len(BLACK))
                    previous = current
            finally:
                release(mutex)
            signal(sent)
        time.sleep(0.002)


threading.Thread(target=publish, daemon=True).start()
