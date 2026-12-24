#!/usr/bin/env python3
"""Draw the SpendIt logo and write every web, Android and iOS icon from it.

The mark is an S with the amber "today" dot from the Home chart. Edit the shape here, then run
this script; don't edit the generated files.
"""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
ANDROID_RES = ROOT / "android" / "app" / "src" / "main" / "res"
IOS_ICON = (
    ROOT / "ios" / "App" / "App" / "Assets.xcassets" / "AppIcon.appiconset" / "AppIcon-512@2x.png"
)

# The mark, on a 512 x 512 grid.
VIEW = 512
GREEN = "#0f4a37"
WHITE = "#ffffff"
AMBER = "#f5b73c"
STROKE = 54
START = (284, 126)
CURVES = [
    ((275, 124), (266, 123), (256, 123)),
    ((202, 123), (162, 151), (162, 191)),
    ((162, 235), (204, 246), (256, 256)),
    ((308, 266), (350, 280), (350, 324)),
    ((350, 364), (310, 390), (256, 390)),
    ((214, 390), (180, 372), (164, 340)),
]
DOT = (354, 172)
DOT_RADIUS = 34

SUPERSAMPLE = 4


def curve_points(steps: int = 160) -> list[tuple[float, float]]:
    points = [tuple(map(float, START))]
    p0 = START
    for p1, p2, p3 in CURVES:
        for i in range(1, steps + 1):
            t = i / steps
            u = 1 - t
            points.append(
                tuple(
                    u**3 * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t**3 * p3[k]
                    for k in (0, 1)
                )
            )
        p0 = p3
    return points


def draw(
    width: int,
    height: int | None = None,
    scale: float = 1.0,
    background: str | None = GREEN,
    corner: float = 0.0,
) -> Image.Image:
    """`scale` is the mark's grid relative to the short side; `corner` rounds the background."""
    height = height or width
    # Large images are smooth enough with less supersampling.
    ss = SUPERSAMPLE if max(width, height) <= 1024 else 2
    w, h = width * ss, height * ss
    img = Image.new("RGBA", (w, h), (255, 255, 255, 0))
    pen = ImageDraw.Draw(img)
    if background:
        pen.rounded_rectangle((0, 0, w - 1, h - 1), radius=corner * min(w, h), fill=background)

    unit = min(w, h) * scale / VIEW
    ox, oy = (w - VIEW * unit) / 2, (h - VIEW * unit) / 2

    def circle(x: float, y: float, r: float, fill: str) -> None:
        cx, cy, cr = ox + x * unit, oy + y * unit, r * unit
        pen.ellipse((cx - cr, cy - cr, cx + cr, cy + cr), fill=fill)

    for x, y in curve_points():
        circle(x, y, STROKE / 2, WHITE)
    circle(*DOT, DOT_RADIUS, AMBER)
    return img.resize((width, height), Image.Resampling.LANCZOS)


def svg() -> str:
    path = f"M{START[0]} {START[1]}" + "".join(
        "C" + " ".join(f"{x} {y}" for x, y in curve) for curve in CURVES
    )
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {VIEW} {VIEW}">'
        f'<rect width="{VIEW}" height="{VIEW}" rx="116" fill="{GREEN}"/>'
        f'<path d="{path}" fill="none" stroke="{WHITE}" stroke-width="{STROKE}" stroke-linecap="round"/>'
        f'<circle cx="{DOT[0]}" cy="{DOT[1]}" r="{DOT_RADIUS}" fill="{AMBER}"/>'
        "</svg>\n"
    )


def save_png(img: Image.Image, path: Path, mode: str = "RGBA") -> None:
    img.convert(mode).save(path, format="PNG", optimize=True)
    print(f"  wrote {path.relative_to(ROOT)}")


def main() -> None:
    print("Web")
    for name in ("logo.svg", "favicon.svg"):
        (PUBLIC / name).write_text(svg())
        print(f"  wrote public/{name}")
    # Full squares: phones cut these to their own shape.
    save_png(draw(192), PUBLIC / "icon-192.png", "RGB")
    save_png(draw(512), PUBLIC / "icon-512.png", "RGB")
    save_png(draw(32, scale=1.2, corner=0.22), PUBLIC / "favicon-32.png")

    print("Android")
    for density, ratio in {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}.items():
        folder = ANDROID_RES / f"mipmap-{density}"
        legacy = int(48 * ratio)
        save_png(draw(legacy, corner=0.22), folder / "ic_launcher.png")
        save_png(draw(legacy, corner=0.5), folder / "ic_launcher_round.png")
        # Only the middle 72 of 108 units of an adaptive icon are visible.
        save_png(
            draw(int(108 * ratio), scale=72 / 108, background=None),
            folder / "ic_launcher_foreground.png",
        )
    for path in sorted(ANDROID_RES.rglob("splash.png")):
        with Image.open(path) as existing:
            size = existing.size
        save_png(draw(*size, scale=0.6), path, "RGB")

    if IOS_ICON.parent.exists():
        print("iOS")
        save_png(draw(1024), IOS_ICON, "RGB")


if __name__ == "__main__":
    main()
