#!/usr/bin/env python3
"""
Extract exact uppercase gothic iron glyphs from the Wrought Gates alphabet image
and compose the high-contrast dark-mode RICOCHET DUEL title lockup PNG.
"""

from pathlib import Path
from PIL import Image

SOURCE_IMAGE = Path(
    "/home/antigravity/upload/fb8be835-1491-44ea-870a-1daac46eafa6/057918702ff51c050a010113d62e0862.jpg"
)
OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "assets" / "title"
GLYPHS_DIR = OUT_DIR / "glyphs"

# Uppercase row bands (y_start, y_end, letters)
UPPERCASE_ROWS = [
    (332, 478, "ABCDEFGHI"),
    (478, 618, "JKLMNOPQR"),
    (618, 752, "STUVWXYZ"),
]

TARGET_LETTERS = set("RICOCHETDUL")
INK_RGB = (243, 244, 248)  # #F3F4F8
SHADOW_RGB = (9, 10, 14)   # #090A0E


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    if x <= edge0:
        return 0.0
    if x >= edge1:
        return 1.0
    t = (x - edge0) / (edge1 - edge0)
    return t * t * (3.0 - 2.0 * t)


def find_letter_x_spans(gray: Image.Image, y0: int, y1: int, expected_count: int) -> list[tuple[int, int]]:
    w, _ = gray.size
    px = gray.load()
    col_has_ink = [False] * w
    for x in range(w):
        dark_count = 0
        for y in range(y0, y1):
            if px[x, y] < 145:
                dark_count += 1
        col_has_ink[x] = dark_count >= 1

    # Bridge tiny 1-3px horizontal gaps within a single glyph (e.g. serif curls)
    bridged = col_has_ink[:]
    gap = 0
    last_ink = -1
    for x in range(w):
        if col_has_ink[x]:
            if last_ink >= 0 and 1 <= (x - last_ink - 1) <= 3:
                for gx in range(last_ink + 1, x):
                    bridged[gx] = True
            last_ink = x

    spans: list[tuple[int, int]] = []
    in_span = False
    start = 0
    for x, active in enumerate(bridged):
        if active and not in_span:
            in_span = True
            start = x
        elif not active and in_span:
            if x - start >= 10:
                spans.append((start, x))
            in_span = False
    if in_span and w - start >= 10:
        spans.append((start, w))

    if len(spans) != expected_count:
        raise RuntimeError(
            f"Expected {expected_count} glyphs in band y={y0}..{y1}, found {len(spans)}: {spans}"
        )
    return spans


def extract_glyph(gray: Image.Image, x0: int, y0: int, x1: int, y1: int) -> Image.Image:
    pad = 4
    w, h = gray.size
    bx0 = max(0, x0 - pad)
    by0 = max(0, y0 - pad)
    bx1 = min(w, x1 + pad)
    by1 = min(h, y1 + pad)

    crop = gray.crop((bx0, by0, bx1, by1))
    cw, ch = crop.size
    cpx = crop.load()

    rgba = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    out_px = rgba.load()

    # Smooth luminance-to-alpha matting:
    # Paper background ~185-225 -> alpha 0; anti-aliased edge ~75-178; solid ink <= 75 -> alpha 255
    paper_thresh = 176.0
    ink_thresh = 72.0

    for y in range(ch):
        for x in range(cw):
            lum = float(cpx[x, y])
            if lum >= paper_thresh:
                continue
            # Invert smoothstep: 1.0 when lum <= ink_thresh, 0.0 when lum >= paper_thresh
            alpha_f = 1.0 - smoothstep(ink_thresh, paper_thresh, lum)
            alpha = int(round(alpha_f * 255.0))
            if alpha <= 2:
                continue
            out_px[x, y] = (INK_RGB[0], INK_RGB[1], INK_RGB[2], alpha)

    # Remove tiny isolated paper speckles (< 6 connected pixels)
    visited = [[False] * cw for _ in range(ch)]
    for sy in range(ch):
        for sx in range(cw):
            if visited[sy][sx] or out_px[sx, sy][3] == 0:
                continue
            stack = [(sx, sy)]
            comp = []
            visited[sy][sx] = True
            while stack:
                cx, cy = stack.pop()
                comp.append((cx, cy))
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < cw and 0 <= ny < ch and not visited[ny][nx] and out_px[nx, ny][3] > 0:
                        visited[ny][nx] = True
                        stack.append((nx, ny))
            if len(comp) < 6:
                for cx, cy in comp:
                    out_px[cx, cy] = (0, 0, 0, 0)

    # Trim transparent borders with 2px safety margin
    bbox = rgba.getbbox()
    if bbox is None:
        raise RuntimeError(f"Empty glyph bbox at ({bx0},{by0},{bx1},{by1})")

    tx0 = max(0, bbox[0] - 2)
    ty0 = max(0, bbox[1] - 2)
    tx1 = min(cw, bbox[2] + 2)
    ty1 = min(ch, bbox[3] + 2)
    return rgba.crop((tx0, ty0, tx1, ty1))


def add_drop_shadow(glyph: Image.Image, offset_x: int = 3, offset_y: int = 4) -> Image.Image:
    gw, gh = glyph.size
    out = Image.new("RGBA", (gw + offset_x, gh + offset_y), (0, 0, 0, 0))
    shadow = Image.new("RGBA", (gw, gh), (SHADOW_RGB[0], SHADOW_RGB[1], SHADOW_RGB[2], 0))
    alpha = glyph.getchannel("A")
    shadow.putalpha(alpha)
    out.paste(shadow, (offset_x, offset_y), shadow)
    out.paste(glyph, (0, 0), glyph)
    return out


def compose_word(
    word: str,
    glyphs: dict[str, Image.Image],
    tracking: int = 6,
    scale: float = 1.5,
) -> Image.Image:
    scaled: list[tuple[str, Image.Image]] = []
    for ch in word:
        g = glyphs[ch]
        sw = max(1, int(round(g.width * scale)))
        sh = max(1, int(round(g.height * scale)))
        scaled.append((ch, g.resize((sw, sh), Image.Resampling.LANCZOS)))

    max_h = max(g.height for _, g in scaled)
    total_w = sum(g.width for _, g in scaled) + tracking * (len(scaled) - 1)

    canvas = Image.new("RGBA", (total_w, max_h), (0, 0, 0, 0))
    cursor_x = 0
    for ch, g in scaled:
        # Center vertically, nudging O and U slightly up so their cap body aligns with C/H/D/E
        y_off = (max_h - g.height) // 2
        if ch in ("O", "U"):
            y_off = max(0, y_off - int(round(6 * scale)))
        canvas.paste(g, (cursor_x, y_off), g)
        cursor_x += g.width + tracking
    return canvas


def main() -> None:
    if not SOURCE_IMAGE.exists():
        raise FileNotFoundError(f"Source alphabet image not found: {SOURCE_IMAGE}")

    GLYPHS_DIR.mkdir(parents=True, exist_ok=True)
    gray = Image.open(SOURCE_IMAGE).convert("L")

    extracted: dict[str, Image.Image] = {}
    for y0, y1, letters in UPPERCASE_ROWS:
        spans = find_letter_x_spans(gray, y0, y1, len(letters))
        for ch, (x0, x1) in zip(letters, spans):
            if ch in TARGET_LETTERS:
                glyph = extract_glyph(gray, x0, y0, x1, y1)
                glyph_path = GLYPHS_DIR / f"{ch}.png"
                glyph.save(glyph_path, "PNG", optimize=True)
                extracted[ch] = glyph
                print(f"Extracted {ch}: {glyph.size} -> {glyph_path}")

    missing = TARGET_LETTERS - set(extracted.keys())
    if missing:
        raise RuntimeError(f"Missing target glyphs: {missing}")

    # Compose 2-line lockup: RICOCHET over DUEL
    line1 = compose_word("RICOCHET", extracted, tracking=6, scale=1.5)
    line2 = compose_word("DUEL", extracted, tracking=10, scale=1.5)

    line_gap = 12
    lockup_w = max(line1.width, line2.width)
    lockup_h = line1.height + line_gap + line2.height
    lockup = Image.new("RGBA", (lockup_w, lockup_h), (0, 0, 0, 0))

    lockup.paste(line1, ((lockup_w - line1.width) // 2, 0), line1)
    lockup.paste(line2, ((lockup_w - line2.width) // 2, line1.height + line_gap), line2)

    lockup_shadowed = add_drop_shadow(lockup, offset_x=3, offset_y=4)
    out_path = OUT_DIR / "ricochet-duel-title.png"
    lockup_shadowed.save(out_path, "PNG", optimize=True)
    print(f"Composed title lockup: {lockup_shadowed.size} -> {out_path}")


if __name__ == "__main__":
    main()
