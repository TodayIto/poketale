"""투명 밑그림을 칸에 놓고, 직접 찍은 점을 수정 전 그림과 비교한다."""

import argparse
from pathlib import Path

from PIL import Image, ImageColor, ImageDraw

if __package__:
    from .trainers import BACKS, ROWS
else:
    from trainers import BACKS, ROWS


def drafts(parts):
    """직접 분리한 투명 밑그림을 같은 배율로 놓는다. 앞 한 장 또는 투구 다섯 장."""
    if len(parts) not in (1, 5):
        raise ValueError('앞 한 장 또는 분리한 투구 다섯 장을 넣으세요.')
    height = 80 if len(parts) == 1 else 120
    figures = []
    for i, part in enumerate(parts, 1):
        rgba = part.convert('RGBA')
        alpha = rgba.getchannel('A').point(lambda a: 255 if a >= 128 else 0)
        box = alpha.getbbox()
        if not box or alpha.getextrema()[0] == 255:
            raise ValueError(f'{i}번 밑그림의 인물과 투명 배경을 확인하세요.')
        rgba.putalpha(alpha)
        figures.append(rgba.crop(box))

    # 팔을 든 칸에 맞춰 나머지도 함께 줄인다. 칸마다 키를 맞추면 숙일 때 머리가 커진다.
    scale = min(78 / max(p.width for p in figures),
                (height - 4) / max(p.height for p in figures))
    cells = []
    for i, figure in enumerate(figures, 1):
        size = tuple(max(1, round(n * scale)) for n in figure.size)
        small = figure.resize(size, Image.NEAREST)
        box = small.getchannel('A').getbbox()
        if not box:
            raise ValueError(f'{i}번 인물이 사라졌습니다. 원본의 투명 영역을 확인하세요.')
        small = small.crop(box)
        # 뻗은 손에 몸이 끌려가지 않도록 아래쪽을 중심에 두되 양 끝은 보존한다.
        lower = small.getchannel('A').crop((0, small.height * 5 // 6, small.width, small.height))
        left, _, right, _ = lower.getbbox()
        x = max(1, min(79 - small.width, 40 - (left + right) // 2))
        cell = Image.new('RGBA', (80, height))
        cell.paste(small, (x, height - small.height))
        cells.append(cell)
    if len(cells) == 5 and cells[0].getchannel('A').getbbox()[1] > height // 4:
        print('대기 자세 위쪽이 많이 빕니다. 뻗은 팔이나 배경의 점 때문에 몸이 작아졌는지 확인하세요.')
    return cells


def grid(cell):
    """한 칸의 왼쪽 위를 (0, 0)으로 표시한 작업용 확대본. 원본에는 선을 긋지 않는다."""
    step, margin = 10, 28
    w, h = cell.size
    page = Image.new('RGB', (w * step + margin, h * step + margin), '#bdd0c7')
    tile = cell.convert('RGBA').resize((w * step, h * step), Image.NEAREST)
    page.paste(tile, (margin, margin), tile)
    pen = ImageDraw.Draw(page, 'RGBA')
    for x in range(0, w, 5):
        u = margin + x * step
        pen.line((u, margin, u, page.height - 1), (0, 0, 0, 56))
        pen.text((u, 7), str(x), '#203737')
    for y in range(0, h, 5):
        v = margin + y * step
        pen.line((margin, v, page.width - 1, v), (0, 0, 0, 56))
        pen.text((2, v), str(y), '#203737')
    return page


def stamp(image, x, y, rows, colors):
    """RGBA에 행을 직접 그린다. _는 아래 그림 유지, .은 투명하게 지우기."""
    ink = {k: ImageColor.getcolor(v, 'RGBA') if isinstance(v, str) else v
           for k, v in colors.items()}
    ink['.'] = (0, 0, 0, 0)
    for j, row in enumerate(rows.strip('\n').splitlines()):
        for i, key in enumerate(row.strip()):
            if key == '_':
                continue
            if not (0 <= x + i < image.width and 0 <= y + j < image.height):
                raise ValueError(f'그림 밖의 점 ({x + i}, {y + j})')
            image.putpixel((x + i, y + j), ink[key])


def strip(images):
    if not images or any(p.height != images[0].height for p in images):
        raise ValueError('높이가 같은 그림을 한 장 이상 넣으세요.')
    out = Image.new('RGBA', (sum(p.width for p in images), images[0].height))
    x = 0
    for p in images:
        out.paste(p, (x, 0))
        x += p.width
    return out


def _trainers(folder, names):
    """작업에 쓸 수 있는 트레이너만 고른다. 여기서는 네트워크에 접속하지 않는다."""
    frames = {}
    if folder:
        for name in names:
            try:
                with Image.open(folder / (name + '.png')) as im:
                    frames[name] = im.convert('RGBA')
            except OSError:
                continue
    if not frames:
        print('이 그림은 게임 트레이너 없이 작업 중인 칸만 봅니다.')
    return frames


def _page(parts):
    width = max(im.width * scale for im, scale in parts)
    height = sum(im.height * scale + 6 for im, scale in parts) + 6
    page = Image.new('RGB', (width, height), '#bdd0c7')
    top = 6
    for im, scale in parts:
        part = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
        page.paste(part, ((width - part.width) // 2, top), part)
        top += part.height + 6
    return page


def _unchanged(a, b):
    # 완전히 투명한 곳의 RGB 값만 달라졌으면 같은 그림이다.
    return a.convert('RGBa').tobytes() == b.convert('RGBa').tobytes()


def study(files, eye, row=1, refs=None):
    """두 후보를 비교하고, 게임 트레이너가 있으면 오른쪽에 나란히 둔다."""
    if not all(0 <= v < 80 for v in eye):
        raise ValueError('눈 위치를 80×80 칸 안에서 정하세요.')
    fronts = []
    for path in files:
        with Image.open(path) as im:
            if im.size != (80, 80):
                raise ValueError(f'{path} — 80×80 앞모습 한 장을 사용하세요.')
            fronts.append(im.convert('RGBA'))
    if len(fronts) == 2 and _unchanged(*fronts):
        print('앞모습 두 장이 같습니다. 수정본을 저장했는지 확인하세요.')
    games = _trainers(refs, ROWS[row])
    if games:
        # 일부 트레이너는 원래 칸이 85×80 또는 80×81이다. 크기를 바꾸지 않고 여백만 더한다.
        fronts = [im.crop((-4, -4, 84, 80)) for im in fronts]
        centers = [(eye[0] + 4, eye[1] + 4)] * len(fronts) + [ROWS[row][k] for k in games]
        fronts.extend(games.values())
    else:
        centers = [eye] * len(fronts)
    full = strip(fronts)
    faces = [im.crop((x - 15, y - 15, x + 15, y + 15))
             for im, (x, y) in zip(fronts, centers)]
    if games:
        # 8배 얼굴을 3배 전신과 같은 열에 맞춘다.
        faces = [im.crop((-1, 0, 32, 30)) for im in faces]
    return _page([(full, 1), (strip(faces), 8), (full, 3)])


def _throw(path):
    with Image.open(path) as im:
        if im.size != (400, 120):
            raise ValueError('80×120 다섯 칸을 한 줄로 붙인 그림을 사용하세요.')
        return im.convert('RGBA')


def motion(path, refs=None, before=None):
    """첫 줄은 원래 배율, 확대본은 밑그림과 수정본, 게임 트레이너 순이다."""
    own = _throw(path)
    first = [_throw(before)] if before else []
    if first:
        for i in range(5):
            box = (80 * i, 0, 80 * (i + 1), 120)
            if _unchanged(first[0].crop(box), own.crop(box)):
                print(f'투구 {i + 1}번 칸이 밑그림과 같습니다. 손질한 칸을 확인하세요.')
    games = list(_trainers(refs, BACKS).values())
    rows = [(strip([own, *games]), 1)]
    rows.extend((im, 2) for im in [*first, own])
    if games:
        rows.append((strip(games), 2))
    return _page(rows)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('fronts', nargs='*', type=Path, help='앞모습 PNG 한 장 또는 여러 후보')
    parser.add_argument('--eye', nargs=2, type=int, metavar=('X', 'Y'), help='눈 근처의 좌표')
    parser.add_argument('--row', type=int, choices=list(ROWS), default=1, help='비교할 게임 트레이너 줄 번호')
    parser.add_argument('--throw', type=Path, help='비교할 투구 다섯 칸')
    parser.add_argument('--before', type=Path, help='투구 수정 전 400×120 밑그림')
    parser.add_argument('--refs', type=Path, help='trainers.py가 안내한 임시 폴더')
    parser.add_argument('--out', type=Path, help='작업 중인 그림만 볼 때 쓸 출력 경로')
    args = parser.parse_args()
    if args.before and not args.throw:
        parser.error('--before는 --throw와 함께 사용하세요.')
    if args.throw and (args.fronts or args.eye):
        parser.error('앞모습과 투구는 따로 비교하세요.')
    if not args.throw and not (args.fronts and args.eye):
        parser.error('앞모습 그림과 --eye X Y 또는 --throw 그림을 넣으세요.')
    if args.refs and args.out:
        parser.error('게임 그림이 담긴 비교표는 임시 폴더에만 저장하세요.')
    if args.refs and not (args.refs / 'trainers.png').is_file():
        print('트레이너 폴더를 찾을 수 없어 작업 폴더에 현재 그림만 표시합니다.')
        args.refs = None
    name = 'motion.png' if args.throw else 'study.png'
    out = args.out or (args.refs or Path.cwd()) / name
    if out.resolve() in [p.resolve() for p in args.fronts + [args.throw, args.before] if p]:
        parser.error('비교 그림은 입력과 다른 이름으로 저장하세요.')
    page = (motion(args.throw, args.refs, args.before) if args.throw
            else study(args.fronts, args.eye, args.row, args.refs))
    page.save(out)
    print(out.resolve())
