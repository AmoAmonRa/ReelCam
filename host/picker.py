import sys
import tkinter as tk
from tkinter.filedialog import askopenfilename

root = tk.Tk()
root.withdraw()
root.attributes("-topmost", True)
path = askopenfilename(
    parent=root,
    title="ReelCam · Choose " + sys.argv[1],
    filetypes=[
        (
            "Video or image",
            "*.mp4 *.mov *.avi *.mkv *.webm *.m4v *.wmv *.png *.jpg *.jpeg *.bmp *.webp *.gif",
        ),
        ("All files", "*.*"),
    ],
)
root.destroy()
sys.stdout.buffer.write(path.encode("utf8"))
