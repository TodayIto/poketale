"""PokéTale과 같은 버전의 트레이너를 비교할 때만 쓴다. 원화나 작업 파일은 전송하지 않는다."""

import json
import tempfile
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPException
from io import BytesIO
from pathlib import Path
from urllib.request import urlopen

from PIL import Image, ImageDraw

REVISION = '37789817134f881da0a038af21991ccc93a66372'
BASE = f'https://raw.githubusercontent.com/pagefaultgames/pokerogue-assets/{REVISION}/images/trainer/'
# 작업 화면에서 얼굴을 확대할 중심점. 원래 칸의 좌우 여백과 아래 끝을 맞춘 88×84 안의 좌표다.
ROWS = {
    1: {'player_m': (45, 23), 'player_f': (40, 26), 'marley': (42, 20), 'backpacker_m': (37, 22)},
    2: {'red': (42, 26), 'riley': (48, 16), 'lance': (35, 22)},
    3: {'cheryl': (38, 15), 'skyla': (42, 23), 'caitlin': (47, 25)},
}
BACKS = ('trainer_m_back_pb', 'trainer_f_back_pb')


def _read(filename):
    with urlopen(BASE + filename, timeout=3) as response:
        data = response.read(512 * 1024 + 1)
    if len(data) > 512 * 1024:
        raise ValueError('참고 파일이 너무 큽니다.')
    return data


def _trainer(name):
    """시트에 놓인 순서와 재생 순서는 다르다. 칸을 복원하고 원래 배율을 유지한다."""
    meta = json.loads(_read(name + '.json'))
    frames = (meta['textures'][0] if 'textures' in meta else meta)['frames']
    frames = sorted(frames, key=lambda part: part['filename'])
    back = name in BACKS
    count, width, height = (3, 80, 120) if back else (1, 88, 84)
    if len(frames) < count:
        raise ValueError('칸이 부족합니다.')
    result = Image.new('RGBA', (width * count, height))
    with Image.open(BytesIO(_read(name + '.png')), formats=['PNG']) as sheet:
        if max(sheet.size) > 1024:
            raise ValueError('참고 시트가 너무 큽니다.')
        for i, part in enumerate(frames[:count]):
            size, offset, rect = part['sourceSize'], part['spriteSourceSize'], part['frame']
            x, y, w, h = (rect[k] for k in ('x', 'y', 'w', 'h'))
            dx = (width - size['w']) // 2 + offset['x']
            dy = height - size['h'] + offset['y']
            if (part['rotated'] or min(x, y, dx, dy) < 0 or min(w, h) <= 0
                    or x + w > sheet.width or y + h > sheet.height
                    or dx + w > width or dy + h > height):
                raise ValueError('칸 위치가 잘못되었습니다.')
            tile = sheet.crop((x, y, x + w, y + h)).convert('RGBA')
            result.paste(tile, (i * width + dx, dy))
    return result


def _try_trainer(name):
    try:
        return name, _trainer(name)
    except (OSError, HTTPException, ValueError, KeyError, IndexError, TypeError,
            Image.DecompressionBombError):
        return name, None


def prepare():
    """정해 둔 공개 파일만 읽는다. 꺼낸 칸과 비교 그림은 같은 임시 폴더에 둔다."""
    names = [name for row in ROWS.values() for name in row] + list(BACKS)
    # 연결이 막힌 경우 모든 파일의 타임아웃을 기다리지 않는다.
    with ThreadPoolExecutor(max_workers=4) as pool:
        probe = [next(iter(row)) for row in ROWS.values()] + [BACKS[0]]
        found = dict(pool.map(_try_trainer, probe))
        if not any(found.values()):
            print('게임 트레이너를 받을 수 없습니다. --refs를 빼고 현재 그림만 확인하세요.')
            return
        found.update(pool.map(_try_trainer, [name for name in names if name not in found]))
        missing = [name for name, im in found.items() if im is None]
        found.update(pool.map(_try_trainer, missing))
    folder = Path(tempfile.mkdtemp(prefix='poketale-review-'))
    page = Image.new('RGB', (1000, 850), '#bed2c9')
    draw = ImageDraw.Draw(page)
    for index, row in enumerate([*ROWS.values(), BACKS]):
        top = index * 196
        for col, name in enumerate(row):
            art = found[name]
            if art is None:
                print('건너뜀', name)
                continue
            art.save(folder / (name + '.png'))
            left = 500 - len(row) * art.width + col * art.width * 2
            label = f'{index + 1}   {name}' if index < 3 else name
            draw.text((left + 10, top + 2), label, fill='#203737')
            enlarged = art.resize((art.width * 2, art.height * 2), Image.NEAREST)
            page.paste(enlarged, (left, top + 18), enlarged)
    page.save(folder / 'trainers.png')
    print('작업용 비교 그림', folder / 'trainers.png')
    print(f'--refs "{folder}"')


if __name__ == '__main__':
    try:
        prepare()
    except (OSError, RuntimeError):
        print('게임 그림을 준비하지 못했습니다. --refs를 빼고 현재 그림만 확인하세요.')
