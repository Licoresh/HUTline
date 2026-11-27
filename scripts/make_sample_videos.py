"""Render three 5-second animated SAMPLE evidence clips (illustrations, not real incidents).

Needs: pillow, numpy, imageio-ffmpeg.  Run: python scripts/make_sample_videos.py
Output: public/sample-videos/{no-water,low-pressure,leak}.{mp4,webm,jpg}  (450x800, 24 fps, exactly 120 frames = 5.000 s, no audio)
"""
import math, pathlib, random, subprocess
import imageio_ffmpeg
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H, FPS, N = 450, 800, 24, 120
OUT = pathlib.Path(__file__).resolve().parent.parent / "public" / "sample-videos"
OUT.mkdir(parents=True, exist_ok=True)
FF = imageio_ffmpeg.get_ffmpeg_exe()
FONT = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 17)
SS = 2  # supersample


def sway(t):  # gentle handheld motion
    return 3 * math.sin(t * 1.7) + 1.5 * math.sin(t * 4.1), 2.5 * math.sin(t * 1.3 + 1) + 1.2 * math.sin(t * 3.7)


def blob(d, x, y, r, fill):
    d.ellipse([x - r, y - r, x + r, y + r], fill=fill)


def sink_bg(d, ox, oy):
    d.rectangle([0, 0, W * SS, H * SS], fill=(214, 232, 235))
    for x in range(-60, W + 60, 50):
        d.line([(x + ox) * SS, 0, (x + ox) * SS, 560 * SS], fill=(190, 214, 219), width=2 * SS)
    for y in range(-40, 560, 50):
        d.line([0, (y + oy) * SS, W * SS, (y + oy) * SS], fill=(190, 214, 219), width=2 * SS)
    d.rectangle([0, (500 + oy) * SS, W * SS, H * SS], fill=(232, 238, 240))
    d.ellipse([(55 + ox) * SS, (560 + oy) * SS, (395 + ox) * SS, (730 + oy) * SS], fill=(190, 206, 211))
    d.ellipse([(75 + ox) * SS, (575 + oy) * SS, (375 + ox) * SS, (710 + oy) * SS], fill=(170, 190, 196))
    d.ellipse([(205 + ox) * SS, (640 + oy) * SS, (245 + ox) * SS, (650 + oy) * SS], fill=(90, 105, 112))


def draw_tap(d, ox, oy):
    ss = lambda *a: [v * SS for v in a]
    for box, r, fill in [((196, 300, 254, 392), 14, (150, 168, 175)), ((206, 300, 218, 392), 6, (205, 220, 225)),
                         ((200, 250, 330, 286), 18, (150, 168, 175)), ((206, 254, 330, 266), 6, (205, 220, 225)),
                         ((296, 268, 330, 330), 10, (150, 168, 175)), ((222, 268, 234, 300), 4, (120, 138, 145)),
                         ((150, 252, 232, 268), 8, (150, 168, 175))]:
        x0, y0, x1, y1 = box
        d.rounded_rectangle(ss(x0 + ox, y0 + oy, x1 + ox, y1 + oy), r * SS, fill=fill)
    d.rectangle(ss(300 + ox, 326 + oy, 326 + ox, 340 + oy), fill=(110, 128, 135))


def frame_sink(t, kind):
    ox, oy = sway(t)
    img = Image.new("RGB", (W * SS, H * SS))
    d = ImageDraw.Draw(img, "RGBA")
    sink_bg(d, ox, oy)
    draw_tap(d, ox, oy)
    nx, ny = 313 + ox, 340 + oy
    if kind == "no-water":
        if t < 3.6:
            r = 2 + 4.5 * min(1, t / 3.4)
            blob(d, nx * SS, (ny + r) * SS, r * SS, (130, 190, 215, 255))
        elif t < 4.1:
            k = (t - 3.6) / 0.5
            blob(d, nx * SS, (ny + 6 + 280 * k * k) * SS, 4.5 * SS, (130, 190, 215, 255))
        else:
            k = (t - 4.1) / 0.9
            for rr in (6, 14, 24):
                e = k * rr
                d.ellipse([(nx - e * 2) * SS, (640 + oy - e * 0.6) * SS, (nx + e * 2) * SS, (640 + oy + e * 0.6) * SS], outline=(120, 175, 195, int(255 * (1 - k))), width=2 * SS)
    else:  # low pressure: thin, wavering, sputtering trickle
        sput = 0.55 + 0.45 * math.sin(t * 7.0) * math.sin(t * 2.3 + 0.5)
        w = 2.2 + 2.2 * max(0, sput)
        pts_l, pts_r = [], []
        for i in range(0, 61):
            y = ny + (640 - 340) * i / 60 + 0
            wob = 3.0 * math.sin(i * 0.35 - t * 9) * (i / 60)
            fw = w * (1 - 0.35 * i / 60)
            pts_l.append(((nx + wob - fw) * SS, y * SS))
            pts_r.append(((nx + wob + fw) * SS, y * SS))
        d.polygon(pts_l + pts_r[::-1], fill=(120, 190, 220, 215))
        for rr in (8, 16, 26):
            ph = (t * 1.4 + rr / 40) % 1
            e = ph * rr
            d.ellipse([(nx - e * 2) * SS, (642 + oy - e * 0.6) * SS, (nx + e * 2) * SS, (642 + oy + e * 0.6) * SS], outline=(110, 170, 195, int(220 * (1 - ph))), width=2 * SS)
        d.ellipse([(nx - 22) * SS, (632 + oy) * SS, (nx + 22) * SS, (650 + oy) * SS], fill=(130, 195, 220, 120))
    return img


def frame_leak(t):
    ox, oy = sway(t)
    img = Image.new("RGB", (W * SS, H * SS))
    d = ImageDraw.Draw(img, "RGBA")
    d.rectangle([0, 0, W * SS, H * SS], fill=(58, 74, 79))
    for x in range(0, W + 60, 90):
        d.rectangle([(x + ox) * SS, 0, (x + ox + 4) * SS, 600 * SS], fill=(44, 58, 62))
    d.rectangle([0, (600 + oy) * SS, W * SS, H * SS], fill=(86, 98, 102))
    # puddle grows
    g = min(1, t / 4.5)
    rx, ry = 40 + 150 * g, 10 + 28 * g
    d.ellipse([(225 + ox - rx) * SS, (700 + oy - ry) * SS, (225 + ox + rx) * SS, (700 + oy + ry) * SS], fill=(95, 150, 175, 200))
    d.ellipse([(225 + ox - rx * 0.7) * SS, (700 + oy - ry * 0.55) * SS, (225 + ox + rx * 0.7) * SS, (700 + oy + ry * 0.55) * SS], fill=(135, 190, 212, 130))
    # pipe with fitting and crack
    d.rounded_rectangle([(-20 + ox) * SS, (400 + oy) * SS, (W + 20 + ox) * SS, (446 + oy) * SS], 10 * SS, fill=(138, 152, 158))
    d.rectangle([(-20 + ox) * SS, (408 + oy) * SS, (W + 20 + ox) * SS, (418 + oy) * SS], fill=(190, 204, 209))
    d.rounded_rectangle([(190 + ox) * SS, (392 + oy) * SS, (262 + ox) * SS, (454 + oy) * SS], 8 * SS, fill=(112, 126, 132))
    d.line([(226 + ox) * SS, (440 + oy) * SS, (232 + ox) * SS, (452 + oy) * SS], fill=(40, 48, 52), width=3 * SS)
    rnd = random.Random(7)
    for k in range(70):
        sp = 0.8 + rnd.random() * 0.6
        ph = (t * sp * 1.5 + k / 70) % 1
        vx = (rnd.random() - 0.5) * 150
        x = 229 + ox + vx * ph
        y = 450 + oy + (-40 * ph + 560 * ph * ph) * (0.7 + 0.5 * rnd.random())
        if y > 700 + oy:
            continue
        r = 2.2 + 2.2 * rnd.random()
        blob(d, x * SS, y * SS, r * SS, (150, 205, 228, 210))
    for rr in (10, 22, 36):
        ph = (t * 1.2 + rr / 50) % 1
        e = ph * rr
        d.ellipse([(229 + ox - e * 2.2) * SS, (700 + oy - e * 0.6) * SS, (229 + ox + e * 2.2) * SS, (700 + oy + e * 0.6) * SS], outline=(190, 225, 238, int(220 * (1 - ph))), width=2 * SS)
    return img


def finish(img, t):
    img = img.resize((W, H), Image.LANCZOS)
    d = ImageDraw.Draw(img, "RGBA")
    d.text((16, 16), "REC", font=FONT, fill=(255, 255, 255, 230))
    if int(t * 2) % 2 == 0:
        blob(d, 62, 26, 6, (225, 80, 70, 255))
    return img


def render(name, fn):
    frames = [np.asarray(finish(fn(i / FPS), i / FPS)) for i in range(N)]
    Image.fromarray(frames[int(1.4 * FPS)]).save(OUT / f"{name}.jpg", quality=82)
    raw = b"".join(f.tobytes() for f in frames)
    base = [FF, "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-frames:v", str(N), "-an"]
    subprocess.run(base + ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "30", "-preset", "slow", "-movflags", "+faststart", str(OUT / f"{name}.mp4")], input=raw, check=True)
    subprocess.run(base + ["-c:v", "libvpx-vp9", "-crf", "38", "-b:v", "0", "-pix_fmt", "yuv420p", str(OUT / f"{name}.webm")], input=raw, check=True)
    print(name, [round((OUT / f"{name}.{e}").stat().st_size / 1024) for e in ("mp4", "webm", "jpg")], "KB")


render("no-water", lambda t: frame_sink(t, "no-water"))
render("low-pressure", lambda t: frame_sink(t, "low"))
render("leak", frame_leak)
(OUT / "README.txt").write_text("Illustrated SAMPLE evidence clips for HUTline prototype demonstrations. They are animations, not footage of real incidents in Iligan City.\n")
