from pathlib import Path
from PIL import Image, ImageDraw


def build_icon(output_path: Path) -> None:
    size = 1024
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Diagonal blue gradient rounded square matching .brand-icon
    grad = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(grad)
    c1 = (37, 99, 235)   # #2563eb
    c2 = (29, 78, 216)   # #1d4ed8
    for y in range(size):
        t = y / (size - 1)
        r = int(c1[0] + (c2[0] - c1[0]) * t)
        g = int(c1[1] + (c2[1] - c1[1]) * t)
        b = int(c1[2] + (c2[2] - c1[2]) * t)
        gdraw.line([(0, y), (size, y)], fill=(r, g, b, 255))

    mask = Image.new("L", (size, size), 0)
    mdraw = ImageDraw.Draw(mask)
    pad = 48
    mdraw.rounded_rectangle([pad, pad, size - pad, size - pad], radius=220, fill=255)
    img.paste(grad, (0, 0), mask)

    # Subtle glossy border
    draw.rounded_rectangle(
        [pad + 10, pad + 10, size - pad - 10, size - pad - 10],
        radius=210,
        outline=(255, 255, 255, 55),
        width=12,
    )

    # Crisp centered white cross
    cx = size // 2
    v_w = 104
    v_top = 188
    v_bot = size - 188
    draw.rounded_rectangle(
        [cx - v_w // 2, v_top, cx + v_w // 2, v_bot],
        radius=28,
        fill=(255, 255, 255, 255),
    )

    h_w = 430
    h_h = 104
    h_cy = 392
    draw.rounded_rectangle(
        [cx - h_w // 2, h_cy - h_h // 2, cx + h_w // 2, h_cy + h_h // 2],
        radius=28,
        fill=(255, 255, 255, 255),
    )

    sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    output_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(output_path, format="ICO", sizes=sizes)
    print(f"Icon saved: {output_path}")


if __name__ == "__main__":
    build_icon(Path(__file__).resolve().parent / "app.ico")
