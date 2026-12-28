"""make_pack.py가 서로 다른 칸 크기로 묶은 앞·뒤 zip을 한 인물로 합친다."""

import argparse
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

from make_pack import check


def join(front, back, out):
    if out.resolve() in (front.resolve(), back.resolve()):
        raise SystemExit('결과는 입력과 다른 이름으로 저장하세요.')
    for path in (front, back):
        errors = check(path)
        if errors:
            raise SystemExit(f'{path} — ' + ', '.join(errors))
    with ZipFile(front) as a, ZipFile(back) as b:
        if 'persona.json' not in a.namelist() or 'persona.json' not in b.namelist():
            raise SystemExit('make_pack.py로 만든 앞뒤 zip을 사용하세요.')
        info = json.loads(a.read('persona.json').decode('utf-8-sig'))
        other = json.loads(b.read('persona.json').decode('utf-8-sig'))
        if 'front' not in info or 'back' not in other:
            raise SystemExit('앞모습 zip을 먼저, 볼 던지기 zip을 그다음에 넣으세요.')
        info['back'] = other['back']
        images = {}
        for side, source in (('front', a), ('back', b)):
            filename = side + '.png'
            images[filename] = source.read(info[side]['file'])
            info[side]['file'] = filename
    with ZipFile(out, 'w', ZIP_DEFLATED) as pack:
        pack.writestr('persona.json', json.dumps(info, ensure_ascii=False, indent=2))
        for filename, data in images.items():
            pack.writestr(filename, data)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('front', 'back', 'out'):
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    join(args.front, args.back, args.out)
