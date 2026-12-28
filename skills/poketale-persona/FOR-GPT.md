# 내 캐릭터로 시작하기

이미지 생성 결과를 파일로 열 수 있고 Python과 Pillow를 쓸 수 있는 새 대화에 **스킬 ZIP과 캐릭터 그림 한 장**을 올린다. 그림 대신 설명을 적어도 된다.

> 이 스킬로 내 스프라이트를 만들어 줘.

이미지를 한 번 생성해 세 파일을 받는다.

| 파일 | 쓰임 |
|---|---|
| `original.png` | 앞모습과 투구 다섯 자세를 한 장에 담은 고해상도 생성 원본. 감상·보관용 |
| `illustrated.zip` | 생성본의 섬세한 선과 명암을 살린 게임용 일러스트판 |
| `classic.zip` | 게임 트레이너에 맞춰 색면과 윤곽을 직접 다듬은 게임용 도트판 |

두 ZIP 모두 배틀 준비용 정지 앞모습 한 장과 투구 다섯 칸이 들어 있다. 미리보기에서 마음에 드는 판을 골라 **PokéTale 설정 → 화면 → 내 모습 → 목록 → +**에서 해당 ZIP을 연다.

“앞모습만”, “클래식 도트판만”, “이미지 생성 없이 직접 찍어 줘”처럼 요청해도 된다. 완성된 스프라이트를 주면 원래 화풍과 움직임을 유지해 한 벌로 묶는다.

온라인이면 [공개 트레이너 그림](https://github.com/pagefaultgames/pokerogue-assets/tree/37789817134f881da0a038af21991ccc93a66372/images/trainer)을 임시 폴더에 받아 눈으로만 견준다. 비교 도구는 사용자 그림을 전송하지 않는다. 게임 그림에는 [원 출처의 권리 조건](https://github.com/pagefaultgames/pokerogue-assets/blob/37789817134f881da0a038af21991ccc93a66372/README.md#license)이 적용된다. 오프라인에서는 내려받지 않는다.

스킬을 다시 압축할 때는 `poketale-persona/` 아래 문서 세 개와 `scripts/`의 `dots.py`, `trainers.py`, `finish.py`, `make_pack.py`, `join.py`만 넣는다.
