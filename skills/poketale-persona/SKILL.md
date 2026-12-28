---
name: poketale-persona
description: Make a PokéTale persona from one character picture or description. Generate one transparent sheet, then hand-retouch two sprite packs with Python and Pillow. Also pack finished sprites as supplied. Use for 내 스프라이트, 내 모습, 페르소나, 볼 던지기 or persona.json.
---

# PokéTale 내 스프라이트

원화 한 장이면 **이미지를 한 번 생성**하고 **고해상도 생성본 PNG, 일러스트판 ZIP, 클래식 도트판 ZIP**을 모두 준다. 사용자가 고른 범위가 있으면 그만큼만 한다. 중간 승인을 기다리지 않고 [PACK.md](PACK.md)의 확인과 전달까지 마친다.

**완성된 스프라이트**는 화풍·여백·동작·시간을 유지해 한 벌로 묶는다. [받은 그림](PACK.md#받은-그림)으로 바로 간다. 수정이나 빠진 쪽의 제작을 요청하면 그 부분만 원래 그림에 맞춘다.

## 1. 인물과 구도 고르기

- 표정과 눈길, 머리 모양, 체형, 옷의 큰 색면과 대표 장식을 한 줄로 잡는다. 원래의 나이와 가슴·허리·골반의 실루엣, 팔다리 비율, 보조기구를 살린다. 한쪽 장식은 인물 기준 좌우를 지키고 가려지면 생략한다.
- 새 폴더에 스킬을 풀고 `SKILL.md`가 있는 곳에서 Python 3.8 이상과 Pillow를 쓴다. 온라인이면 `python scripts/trainers.py`를 실행해 `trainers.png`에서 비슷한 얼굴 각도, 빛을 받는 선과 등 구도를 본다. **게임 그림은 눈으로만 비교한다. 생성에 첨부하거나 픽셀을 옮기지 않는다.** 아래 `--refs 경로`는 출력된 옵션으로 바꾼다. 오프라인 요청이나 연결 실패 시 생략한다.

## 2. 한 장에 여섯 자세

사용자 원화만 붙이고 대괄호를 채운다. 설명만 받았으면 인물 묘사를 넣는다. 앉은 인물은 standing과 구도를, 한쪽만 요청하면 칸 수와 배치를 맞춘다.

> Create one high-resolution square transparent RGBA pixel art sheet. The cell sizes below are final downsampling targets only. Exactly SIX separate sprites of the same character, THREE columns by TWO rows, with clear gaps. Use the reference for identity, age, build and outfit. Keep [features, expression, proportions, clothing and sides]. Small handheld RPG trainer art, expressive eyes, thin stepped dark outlines, broad flat colours, one main shadow per material and tiny highlights. Figures only.
>
> Top left ONLY: full body standing from crown to soles, front three-quarter view, [gaze and characteristic pose]. Compose for an 80 × 80 cell. Turn the fringe, eyes and jaw together.
>
> The other FIVE cells show one continuous throw, read left to right: top middle, top right, bottom left, bottom middle, bottom right. Larger rear three-quarter view facing screen RIGHT throughout. Each pose fits an 80 × 120 cell. Fixed camera behind the character, consistent head size and hip level, crop at mid-thigh. Keep the whole hand and ball inside each cell.
>
> Use the same [right/left] arm. 1. Hold a small red and cream ball low beside the hip. 2. Twist back, elbow bent, ball by the ear. 3. Ball directly above the crown. 4. Reach diagonally UP RIGHT with an OPEN EMPTY palm and spread fingers. 5. Lean forward, elbow ahead, EMPTY hand swinging down toward the hip. The ball is visible only in the gripping hand in poses 1–3.

생성 직후 **원래 해상도의 PNG를 그대로 `original.png`로 복사**한다. 자르기·배경 정리·수정은 사본에서만 한다. 칸이 어긋나면 높이마다 달라지는 빈틈을 따라 나눈다. 손끝·머리카락이 잘리거나 공이 잘못 그려졌으면 직접 이어 그린다. 두 판 모두 같은 시트를 쓰며 추가 생성하지 않는다.

생성이 불가능하거나 사용자가 원치 않으면 빈 투명 칸에 직접 찍는다. 생성 파일에 접근할 수 없으면 보이는 밑그림을 참고한다. 이때는 빠진 원본과 비교 단계를 알리고 가능한 파일만 준다. Python을 쓸 수 없으면 한계와 실행 방법을 안내한다.

## 3. 일러스트판부터 만들기

작업 사본의 배경과 남은 점을 투명하게 지운 뒤, 분리한 앞 한 장을 `front`, 뒤 다섯 장을 순서대로 `parts`에 연다. 사용자 원화는 줄이지 않는다. 한쪽만 만들 때는 나머지 쪽의 코드와 비교를 건너뛴다.

```python
from pathlib import Path
from PIL import Image, ImageDraw
from scripts.dots import drafts, grid, stamp, strip

for folder in ('illustrated', 'classic'):
    Path(folder).mkdir(exist_ok=True)
pose, = drafts([front])
frames = drafts(parts)
pose.save('base-front.png')
strip(frames).save('base-back.png')
grid(pose).save('face-grid.png')
```

**표정부터 확인한다.** 원화 → 큰 생성본 → 축소본을 나란히 본다. 생성 때부터 달라진 눈매·시선·입꼬리는 원화를 기준으로 게임용 사본에서 고친다. `face-grid.png`에서 좌표를 읽고 축소 후에도 닮은 점은 그대로 둔다.

- 앞머리, 가까운 눈과 먼 눈, 턱 끝이 같은 방향을 보는지 본다. 고개가 돌아가면 먼 볼과 눈은 좁아진다. 시선은 윗눈꺼풀의 기울기와 그 밑에 보이는 눈동자 위치로 살린다. 반쯤 감긴 눈이나 작은 입꼬리를 키우지 않는다.
- 축소로 뭉개진 자리만 큰 생성본의 같은 부분에서 색을 골라 다시 찍는다. 눈동자 색은 원화에 맞춘다. 모자챙·앞머리·안경테가 한 줄로 붙으면 그늘을 끊어 피부가 보일 틈을 낸다. 렌즈 반짝임이 눈보다 먼저 보이면 덜어낸다. 마스크에 가려진 입은 그리지 않는다.
- 1배에서 손질 전이 더 닮았으면 그 얼굴을 복원하고 사라진 점만 손본다. 얼굴 폭이나 색 개수로 채점하지 않는다.

**투구는 한 배율로 놓는다.** 칸마다 키를 맞추면 숙인 자세의 머리가 커진다. 대기 때 머리 위에 공을 들 여유를 둔다. 아래는 허벅지 중간에서 잘라 칸 끝에 붙인다. 손을 따라 몸이 튀면 골반을 맞춘다. 같은 어깨에서 팔꿈치와 손목을 따라가며 쥔 손가락, 넷째의 벌어진 엄지와 빈손, 마지막에 숙인 상체를 고친다.

생성본의 선과 명암을 살려 `illustrated/pose.png`와 `illustrated/throw.png`로 저장한다. 뒤는 `strip(frames)`로 잇는다.

## 4. 클래식 도트판으로 다듬기

`pose = pose.copy()`, `frames = [f.copy() for f in frames]`로 각각 복사한다. 표정과 체형, 자세를 지키며 **앞 한 장과 뒤 다섯 칸 모두** 직접 고친다.

1. 피부·머리·옷의 바탕과 그늘을 직접 골라 앞뒤에 같이 쓴다. `ImageDraw.Draw(pose)`로 잔주름과 광택을 큰 면으로 묶는다. 앞머리 밑, 소매가 겹친 곳처럼 빛이 막힌 자리에 그늘을 둔다. 빛 받는 뒷다리는 밝게 두고 볼 가장자리를 색 띠로 두르지 않는다.
2. 빛 쪽은 재질의 진한 색, 가려진 쪽은 가는 검정으로 선을 잇는다. 무릎과 종아리의 안팎 선은 다르게 꺾는다. 손가락과 겹친 선은 `grid(frames[3])`처럼 확대하고 `stamp(그림, x, y, 여러줄문자열, 색사전)`으로 찍는다. 한 글자가 한 점이고 `_`는 유지, `.`은 지우기다. 흐리기와 자동 색 줄이기는 쓰지 않는다.

`classic/pose.png`, `classic/throw.png`로 저장한다. 아래 숫자를 실제 눈 좌표와 비교할 줄(1~3)로 바꾼다.

```sh
python scripts/dots.py base-front.png illustrated/pose.png classic/pose.png --eye 40 16 --row 1 --refs 경로
python scripts/dots.py --throw classic/throw.png --before illustrated/throw.png --refs 경로
```

**출력된 `study.png`와 `motion.png`를 연다.** 1배에서 두 판의 인상과 동작을 보고, 확대해서 눈·손·끊긴 선을 확인한다. 어긋난 칸을 고친 뒤 **[PACK.md](PACK.md)로 묶고 세 파일을 전달한다.**
