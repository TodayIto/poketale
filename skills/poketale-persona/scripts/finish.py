"""새 그림 두 판을 묶고, 실제 ZIP에서 꺼낸 그림으로 비교표와 GIF를 만든다."""

import argparse
import json
import subprocess
import sys
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from PIL import Image

import make_pack
from join import join


def pack(*args):
    subprocess.run([sys.executable, make_pack.__file__, *args], check=True)


def edition(folder, name, hand, target):
    front, back = folder / 'pose.png', folder / 'throw.png'
    x, y = hand
    with Image.open(front) as pose, Image.open(back) as throw:
        if pose.size != (80, 80) or throw.size != (400, 120):
            raise SystemExit(f'{folder} — 앞 80×80, 뒤 400×120 PNG가 필요합니다.')
        if not (0 <= x < 80 and 0 <= y < 120 and throw.convert('RGBA').getpixel((240 + x, y))[3] >= 128):
            raise SystemExit(f'{folder} — 넷째 칸의 빈 손바닥 안에서 좌표를 읽으세요.')

    # --cell은 한 번에 한 크기만 받는다. 각 판의 미리보기와 손 표시를 따로 둔다.
    common = ['--background', 'none', '--name', name]
    a, b = folder / 'pose.zip', folder / 'throw.zip'
    pack('--front', front, '--front-grid', '1x1', '--cell', '80x80', *common, '--out', a)
    pack('--back', back, '--back-grid', '5x1', '--cell', '80x120', '--hand', f'{x},{y}', *common, '--out', b)
    join(a, b, target)
    pack('--check', target)

    with ZipFile(target) as z:
        meta = json.loads(z.read('persona.json'))
        f, t = meta['front'], meta['back']
        if (f['cell'] != [80, 80] or len(f['frames']) != 1 or t['cell'] != [80, 120]
                or t['frames'] != [[i, ms] for i, ms in enumerate(make_pack.THROW_MS)]
                or t['release'] != 4 or t['hand'] != hand):
            raise SystemExit(f'{folder} — 칸 순서, 시간과 손 위치를 다시 확인하세요.')
        images = []
        for side, path in ((f, front), (t, back)):
            saved = Image.open(BytesIO(z.read(side['file']))).convert('RGBA')
            with Image.open(path) as source:
                if saved.size != source.size or saved.tobytes() != source.convert('RGBA').tobytes():
                    raise SystemExit(f'{path} — ZIP 안에서 그림이 달라졌습니다. 아래 여백과 중복 칸을 확인하세요.')
            images.append(saved)
    pose, strip = images
    return [pose] + [strip.crop((i, 0, i + 80, 120)) for i in range(0, 400, 80)]


def previews(art, dots):
    # 원래 배율의 정지 비교표는 위아래, 함께 재생하는 GIF는 좌우로 놓는다.
    bg = '#bed2c9'
    sheet = Image.new('RGB', (480, 240), bg)
    for row, frames in enumerate((art, dots)):
        for i, frame in enumerate(frames):
            sheet.paste(frame, (80 * i, row * 120 + (20 if i == 0 else 0)), frame)
    sheet.save('frames.png')
    pages = []
    for i in range(1, 6):
        page = Image.new('RGB', (320, 120), bg)
        for x, frames in ((0, art), (160, dots)):
            page.paste(frames[0], (x, 20), frames[0])
            page.paste(frames[i], (x + 80, 0), frames[i])
        pages.append(page.resize((960, 360), Image.NEAREST))
    pages[0].save('comparison.gif', save_all=True, append_images=pages[1:],
                  duration=[round(ms / 10) * 10 for ms in make_pack.THROW_MS], loop=0)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--name', required=True)
    parser.add_argument('--no-original', action='store_true', help='생성 원본이 없는 경우에만 사용')
    for label in ('illustrated', 'classic'):
        parser.add_argument(f'--{label}-hand', type=make_pack.point, required=True, metavar='X,Y')
    args = parser.parse_args()
    if not args.no_original:
        if not Path('original.png').is_file():
            parser.error('생성 직후의 고해상도 PNG를 original.png로 복사하세요.')
        with Image.open('original.png', formats=['PNG']) as original:
            print(f'original.png — {original.width}×{original.height}')
            original.verify()
    name = args.name[:48]
    with TemporaryDirectory(dir='.') as work:
        a, b = Path(work) / 'illustrated.zip', Path(work) / 'classic.zip'
        art = edition(Path('illustrated'), name + ' · 일러스트', args.illustrated_hand, a)
        dots = edition(Path('classic'), name + ' · 클래식 도트', args.classic_hand, b)
        previews(art, dots)
        same = [i for i, (u, v) in enumerate(zip(art, dots))
                if u.convert('RGBa').tobytes() == v.convert('RGBa').tobytes()]
        if len(same) == 6:
            raise SystemExit('두 판의 그림이 같습니다. 폴더와 수정본을 확인하세요.')
        if same:
            print('두 판에서 같은 그림이 있습니다. 앞은 0, 투구는 1~5입니다.', same)
        for path in (a, b):
            path.replace(path.name)
    print('illustrated.zip, classic.zip — frames.png와 comparison.gif를 열어 확인하세요.')


if __name__ == '__main__':
    main()
