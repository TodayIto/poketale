#!/usr/bin/env python3
"""PokeTale persona sprite pack maker (needs Pillow).

Makes the zip PokeTale's settings window reads (Screen > My Sprite): front.png, back.png and persona.json.

  python make_pack.py --back throw.png --back-grid 5x1 \
                      --front pose.gif --name "Hana" --author "me" --out hana.zip
  python make_pack.py --check hana.zip

A picture source is a sheet (with --front-grid / --back-grid COLSxROWS, read left to right, top to bottom), a GIF / APNG / WebP (its own frames and
times), or a folder of pictures (by name). --front-ms / --back-ms: one number for every frame, or one a frame. --release: the back frame (from 1) in which the
ball leaves the hand. A throw of 5 frames needs neither: HeartGold's times and its 4th frame. Next to the zip it writes <name>-preview.png (every frame with its number), <name>-hand.png (the throwing
frame large, its pixels numbered, a red mark where the ball leaves) and <name>-front.gif / <name>-back.gif to look at. --hand X,Y: that place, read from
<name>-hand.png; left out, the frame's rightmost part.
"""
import argparse, io, json, sys, zipfile
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw, ImageSequence

FORMAT, VERSION = 'poketale-persona', 1
CELL_MIN, CELL_MAX, FRAMES_MAX, MS_MIN, MS_MAX, FILE_MAX, SIDE_MAX = 16, 160, 64, 10, 10000, 2 * 1024 * 1024, 4096
# HeartGold's back sprite throw (8, 16, 6, 2 and 60 sixtieths of a second), the hand opening in the 4th picture
THROW_MS, THROW_RELEASE = [133, 267, 100, 33, 1000], 4
PICTURES = {'.png', '.gif', '.webp', '.apng', '.jpg', '.jpeg', '.bmp'}


def stop(message):
    sys.exit(f'make_pack: {message}')


def natural(path):
    import re
    return [int(p) if p.isdigit() else p.lower() for p in re.split(r'(\d+)', path.name)]


def load(source, grid):
    """-> ([RGBA pictures], [ms] | None)"""
    path = Path(source)
    if path.is_dir():
        files = sorted((p for p in path.iterdir() if p.suffix.lower() in PICTURES), key=natural)
        if not files:
            stop(f'no pictures in {path}')
        return [Image.open(p).convert('RGBA') for p in files], None
    if not path.is_file():
        stop(f'no such file: {path}')
    image = Image.open(path)
    if grid:
        cols, rows = grid
        sheet = image.convert('RGBA')
        if sheet.width % cols or sheet.height % rows:
            print(f'note: {sheet.width}x{sheet.height} is not an even {cols}x{rows} grid - cells are cut at the nearest pixel', file=sys.stderr)
        w, h = sheet.width / cols, sheet.height / rows
        cells = [sheet.crop((round(c * w), round(r * h), round((c + 1) * w), round((r + 1) * h))) for r in range(rows) for c in range(cols)]
        return cells, None
    if getattr(image, 'n_frames', 1) > 1:
        frames, ms = [], []
        for frame in ImageSequence.Iterator(image):
            frames.append(frame.convert('RGBA').copy())
            ms.append(int(frame.info.get('duration') or 100))
        return frames, ms
    stop(f'{path.name} has one picture - give its grid (e.g. 5x1), a GIF, or a folder of frames')


def colour(text):
    text = text.lstrip('#')
    return tuple(int(text[i:i + 2], 16) for i in (0, 2, 4))


def clear_background(image, wanted, tolerance):
    """The background from the edges in: the corner colour (auto) or the given one. A picture with see-through corners is left as it is"""
    if wanted == 'none':
        return image
    px, (w, h) = image.load(), image.size
    corners = [px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]]
    if wanted == 'auto' and sum(c[3] < 128 for c in corners) >= 2:
        return image
    base = colour(wanted) if wanted != 'auto' else max((c[:3] for c in corners), key=[c[:3] for c in corners].count)
    near = lambda c: c[3] < 128 or max(abs(c[i] - base[i]) for i in range(3)) <= tolerance
    seen, todo = set(), deque((x, y) for x in range(w) for y in (0, h - 1)) + deque((x, y) for y in range(h) for x in (0, w - 1))
    while todo:
        x, y = todo.popleft()
        if (x, y) in seen or not (0 <= x < w and 0 <= y < h) or not near(px[x, y]):
            continue
        seen.add((x, y))
        px[x, y] = (0, 0, 0, 0)
        todo.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    return image


def box_of(image):
    return image.getchannel('A').point(lambda a: 255 if a >= 128 else 0).getbbox()


def fit(frames, cell, align):
    """Every frame to a cell of the same size: one scale for them all, the feet on the bottom row. align 'keep': as they stand in their frames (the
    motion stays); 'feet': each figure's own feet centred (for frames drawn apart, whose places jump)"""
    cw, ch = cell
    boxes = [box_of(f) for f in frames]
    if not any(boxes):
        stop('every frame is empty after the background was cleared - try --background none')
    filled = [b for b in boxes if b]
    if align == 'keep' and all(f.size == cell for f in frames) and max(b[3] for b in filled) == ch:
        return [f.convert('RGBA') for f in frames]  # drawn for this cell already
    if align == 'keep' and len({f.size for f in frames}) == 1:
        crop = (min(b[0] for b in filled), min(b[1] for b in filled), max(b[2] for b in filled), max(b[3] for b in filled))
        crops = [crop] * len(frames)
    else:
        crops = [b or filled[0] for b in boxes]
    widest, tallest = max(c[2] - c[0] for c in crops), max(c[3] - c[1] for c in crops)
    scale = min(cw / widest, ch / tallest)
    if scale > 1:
        scale = int(scale) or 1  # pixel art grows by whole steps only
    out = []
    for frame, crop, box in zip(frames, crops, boxes):
        canvas = Image.new('RGBA', cell)
        if box:
            part = frame.crop(crop)
            size = max(1, round(part.width * scale)), max(1, round(part.height * scale))
            if size != part.size:
                part = part.resize(size, Image.NEAREST if scale > 1 else Image.BOX)
            part.putalpha(part.getchannel('A').point(lambda a: 255 if a >= 128 else 0))
            canvas.alpha_composite(part, ((cw - part.width) // 2, ch - part.height))
        out.append(canvas)
    return out


def shifted(frames, text):
    """Each frame moved right by its pixels (left: below 0), on a canvas wide enough on both sides"""
    moves = [int(v) for v in text.split(',')]
    if len(moves) != len(frames):
        stop(f'{len(moves)} shifts for {len(frames)} frames')
    room, out = max(map(abs, moves)), []
    for frame, move in zip(frames, moves):
        canvas = Image.new('RGBA', (frame.width + 2 * room, frame.height))
        canvas.paste(frame, (room + move, 0))
        out.append(canvas)
    return out, room


def times(text, count, own, fallback):
    if text:
        values = [int(v) for v in text.split(',')]
        if len(values) == 1:
            values *= count
        if len(values) != count:
            stop(f'{len(values)} times for {count} frames')
        return values
    return own or [fallback] * count


def sheet_of(frames, ms):
    """The different frames once each -> (sheet, [[cell, ms], ...] in playing order)"""
    cells, order = [], []
    for frame, time in zip(frames, ms):
        data = frame.tobytes()
        at = next((i for i, c in enumerate(cells) if c.tobytes() == data), None)
        if at is None:
            at = len(cells)
            cells.append(frame)
        order.append([at, max(MS_MIN, min(MS_MAX, time))])
    cols = min(len(cells), 8)
    rows = -(-len(cells) // cols)
    w, h = cells[0].size
    sheet = Image.new('RGBA', (cols * w, rows * h))
    for i, c in enumerate(cells):
        sheet.paste(c, ((i % cols) * w, (i // cols) * h))
    return sheet, order


def side(args, name):
    source = getattr(args, name)
    if not source:
        return None
    frames, own = load(source, getattr(args, f'{name}_grid'))
    if getattr(args, f'{name}_pick'):
        pick = [int(v) - 1 for v in getattr(args, f'{name}_pick').split(',')]
        if any(not 0 <= i < len(frames) for i in pick):
            stop(f'--{name}-pick: frames are 1 to {len(frames)}')
        frames, own = [frames[i] for i in pick], [own[i] for i in pick] if own else None
    if len(frames) > FRAMES_MAX:
        stop(f'{len(frames)} {name} frames - {FRAMES_MAX} at most')
    frames, cell = [clear_background(f.copy(), args.background, args.tolerance) for f in frames], args.cell or (80, 80)
    if name == 'back' and args.back_shift:
        frames, room = shifted(frames, args.back_shift)
        if not args.cell:
            cell = (min(CELL_MAX, cell[0] + 2 * room), cell[1])
    frames = fit(frames, cell, args.align)
    if name == 'back' and not own and len(frames) == len(THROW_MS):
        own = THROW_MS
    return frames, times(getattr(args, f'{name}_ms'), len(frames), own, 120)


def hand_of(frame):
    """The rightmost part of a frame -> [x, y] (PokeTale's own guess when a pack names no hand: view/encounter.js handOf)"""
    alpha, (w, h) = frame.getchannel('A').load(), frame.size
    rows = lambda x: [y for y in range(h) if alpha[x, y] >= 128]
    for x in range(w - 1, -1, -1):
        if rows(x):
            at = [v for v in (x, x - 1, x - 2) if v >= 0]
            ys = [y for v in at for y in rows(v)]
            return [at[-1], int(sum(ys) / len(ys) + 0.5)]
    return None  # an empty frame


def hand_page(path, frame, hand, zoom=10, edge=26):
    """The throwing frame large, a line and a number every 10 pixels, a red cross on the hand"""
    w, h = frame.size
    page = Image.new('RGBA', (w * zoom + edge, h * zoom + edge), (40, 48, 60, 255))
    page.paste((148, 190, 160, 255), (edge, edge, edge + w * zoom, edge + h * zoom))
    page.alpha_composite(frame.resize((w * zoom, h * zoom), Image.NEAREST), (edge, edge))
    lines = Image.new('RGBA', page.size)
    draw, text = ImageDraw.Draw(lines), ImageDraw.Draw(page)
    for v in range(0, w, 10):
        draw.line((edge + v * zoom, edge, edge + v * zoom, page.height), fill=(20, 30, 60, 110))
        text.text((edge + v * zoom, 8), str(v), fill=(255, 255, 255, 255))
    for v in range(0, h, 10):
        draw.line((edge, edge + v * zoom, page.width, edge + v * zoom), fill=(20, 30, 60, 110))
        text.text((4, edge + v * zoom), str(v), fill=(255, 255, 255, 255))
    x, y = edge + hand[0] * zoom + zoom // 2, edge + hand[1] * zoom + zoom // 2
    for size, colour in ((5, (255, 255, 255, 255)), (3, (230, 30, 40, 255))):
        draw.line((x - 22, y, x + 22, y), fill=colour, width=size)
        draw.line((x, y - 22, x, y + 22), fill=colour, width=size)
    page.alpha_composite(lines)
    page.save(path)
    return path


def previews(out, sides):
    done, zoom = [], 3
    for name, (frames, ms) in sides.items():
        gif = out.with_name(f'{out.stem}-{name}.gif')
        shown = []
        for f in frames:
            back = Image.new('RGBA', f.size, (148, 190, 160, 255))
            back.alpha_composite(f)
            shown.append(back.resize((f.width * zoom, f.height * zoom), Image.NEAREST).convert('P', palette=Image.ADAPTIVE))
        shown[0].save(gif, save_all=True, append_images=shown[1:], duration=ms, loop=0, disposal=1)
        done.append(gif)
    cols = min(6, max(len(f) for f, _ in sides.values()))
    w, h = next(iter(sides.values()))[0][0].size
    step = (w * zoom + 8, h * zoom + 24)
    rows = sum(-(-len(f) // cols) for f, _ in sides.values())
    page = Image.new('RGBA', (cols * step[0], rows * step[1]), (40, 48, 60, 255))
    draw, row = ImageDraw.Draw(page), 0
    for name, (frames, ms) in sides.items():
        for i, f in enumerate(frames):
            x, y = (i % cols) * step[0] + 4, (row + i // cols) * step[1] + 20
            draw.text((x, y - 14), f'{name} {i + 1}  {ms[i]}ms', fill=(255, 255, 255, 255))
            page.paste((148, 190, 160, 255), (x, y, x + w * zoom, y + h * zoom))
            page.alpha_composite(f.resize((w * zoom, h * zoom), Image.NEAREST), (x, y))
        row += -(-len(frames) // cols)
    sheet = out.with_name(f'{out.stem}-preview.png')
    page.save(sheet)
    return [sheet, *done]


def png_whole(data):
    """Whether a PNG has all its parts, to its end (as PokeTale reads it - Pillow forgives a missing end)"""
    at, pixels = 8, False
    while at + 12 <= len(data):
        size, name = int.from_bytes(data[at:at + 4], 'big'), data[at + 4:at + 8]
        at += size + 12
        if at > len(data):
            return False
        pixels = pixels or name == b'IDAT'
        if name == b'IEND':
            return pixels
    return False


def check(path):
    """The same checks PokeTale makes -> [problems]"""
    try:
        pack = zipfile.ZipFile(path)
        found = [n for n in pack.namelist() if n.split('/')[-1] == 'persona.json' and '__MACOSX' not in n.split('/')]
        at = min(found, key=len) if found else 'persona.json'  # the files may sit in a folder of the zip
        home, info = at[:-len('persona.json')], json.loads(pack.read(at).decode('utf-8-sig'))
    except Exception as error:
        return [f'not a pack: {error}']
    bad = []
    if info.get('format') != FORMAT or info.get('version') != VERSION:
        bad.append('persona.json: format or version')
    if not (info.get('front') or info.get('back')):
        bad.append('neither front nor back')
    for name in ('front', 'back'):
        part = info.get(name)
        if not part:
            continue
        try:
            data = pack.read(home + part['file'])
            image = Image.open(io.BytesIO(data))
            image.load()  # one cut short opens, and fails here
            w, h = part['cell']
            whole = lambda *values: all(type(v) is int for v in values)
            if not whole(w, h) or not all(len(f) == 2 and whole(*f) for f in part['frames']) or not whole(part.get('release') or 0):
                bad.append(f'{name}: cell, frames and release are whole numbers')
                continue
            cells = (image.width // w) * (image.height // h)
            if image.format != 'PNG' or not png_whole(data) or len(data) > FILE_MAX or max(image.size) > SIDE_MAX:
                bad.append(f'{name}: a whole PNG of {SIDE_MAX}px a side and {FILE_MAX // 1024}KB at most')
            if not all(CELL_MIN <= v <= CELL_MAX for v in (w, h)) or image.width % w or image.height % h:
                bad.append(f'{name}: the cell size does not fit the sheet')
            if not 1 <= len(part['frames']) <= FRAMES_MAX or any(not 0 <= c < cells or not MS_MIN <= ms <= MS_MAX for c, ms in part['frames']):
                bad.append(f'{name}: frames')
            if name == 'back' and part.get('release') is not None and not 1 <= part['release'] <= len(part['frames']):
                bad.append('back: release')
            hand = part.get('hand') if name == 'back' else None
            if hand is not None and not (len(hand) == 2 and whole(*hand) and 0 <= hand[0] < w and 0 <= hand[1] < h):
                bad.append('back: hand')
        except Exception as error:
            bad.append(f'{name}: {error}')
    return bad


def grid(text):
    cols, rows = (int(v) for v in text.lower().split('x'))
    return cols, rows


def point(text):
    x, y = (int(v) for v in text.split(','))
    return [x, y]


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--check', metavar='ZIP', help='check a finished pack')
    for name in ('front', 'back'):
        p.add_argument(f'--{name}', help='sheet, GIF or folder')
        p.add_argument(f'--{name}-grid', type=grid, metavar='COLSxROWS')
        p.add_argument(f'--{name}-ms', metavar='MS[,MS...]')
        p.add_argument(f'--{name}-pick', metavar='N[,N...]', help='play these frames of the source, in this order (from 1; a frame may come twice)')
    p.add_argument('--release', type=int, help='the back frame (from 1) in which the ball leaves the hand; left out: the 4th of 5, else the last')
    p.add_argument('--hand', type=point, metavar='X,Y', help="where the ball leaves in that frame, in the finished cell's pixels (read them from <name>-hand.png); left out: its rightmost part")
    p.add_argument('--cell', type=grid, metavar='WxH', help='default 80x80 (wider with --back-shift)')
    p.add_argument('--back-shift', metavar='PX[,PX...]', help="pixels to the right for each back frame; HeartGold's own cells: 0,0,0,16,16")
    p.add_argument('--align', choices=('keep', 'feet'), default='keep', help='feet: frames whose figure jumps about (drawn apart)')
    p.add_argument('--background', default='auto', help='auto (the corner colour), none, or #rrggbb')
    p.add_argument('--tolerance', type=int, default=24)
    p.add_argument('--name', default='')
    p.add_argument('--author', default='')
    p.add_argument('--out', default='persona.zip')
    args = p.parse_args()
    if args.check:
        bad = check(args.check)
        print('\n'.join(bad) if bad else 'ok')
        sys.exit(1 if bad else 0)
    sides = {name: made for name in ('front', 'back') if (made := side(args, name))}
    if not sides:
        stop('give --front, --back or both')
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    info = {'format': FORMAT, 'version': VERSION, 'name': args.name[:60], 'author': args.author[:60]}
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as pack:
        for name, (frames, ms) in sides.items():
            sheet, order = sheet_of(frames, ms)
            data = io.BytesIO()
            sheet.save(data, 'PNG', optimize=True)
            pack.writestr(f'{name}.png', data.getvalue())
            info[name] = {'file': f'{name}.png', 'cell': list(frames[0].size), 'frames': order}
            if name == 'back':
                release = args.release or (THROW_RELEASE if len(order) == len(THROW_MS) else len(order))
                if not 1 <= release <= len(order):
                    stop(f'--release: frames are 1 to {len(order)}')
                info[name]['release'] = release
                thrower, hand = frames[release - 1], args.hand or hand_of(frames[release - 1])
                if not hand:
                    stop(f'back frame {release}, in which the ball leaves the hand, is empty - give another --release')
                if not (0 <= hand[0] < thrower.width and 0 <= hand[1] < thrower.height):
                    stop(f'--hand: the cell is {thrower.width}x{thrower.height}')
                info[name]['hand'] = hand
        pack.writestr('persona.json', json.dumps(info, ensure_ascii=False, indent=1))
    bad = check(out)
    if bad:
        stop('; '.join(bad))
    print(f'{out} ({out.stat().st_size // 1024 + 1}KB): ' + ', '.join(f'{n} {len(f)} frames {sum(ms)}ms' for n, (f, ms) in sides.items()))
    if 'back' in sides:
        print(f"hand: {hand[0]},{hand[1]}" + ('' if args.hand else ' (a guess - the rightmost part of the frame)'))
        print(f"look at: {hand_page(out.with_name(f'{out.stem}-hand.png'), thrower, hand)}")
    for path in previews(out, sides):
        print(f'look at: {path}')


if __name__ == '__main__':
    main()
