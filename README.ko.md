<p align="center">
  <img src="docs/images/poketale.png" alt="PokéTale  |  RisuAI 포켓몬 플러그인" width="860">
</p>

<p align="center">
  <a href="CHANGELOG.md"><img alt="PokéTale 1.0.0" src="https://img.shields.io/badge/Pok%C3%A9Tale-1.0.0-df334b"></a>
  <img alt="RisuAI Plugin API 3.0" src="https://img.shields.io/badge/RisuAI-API%203.0-1b65bd">
  <a href="LICENSE"><img alt="AGPL-3.0-only" src="https://img.shields.io/badge/License-AGPL--3.0--only-19365d"></a>
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>한국어</strong>
</p>

**PokéTale**은 RisuAI 채팅에서 포켓몬을 잡고 키우며 직접 배틀하는 플러그인입니다. 지도에서 어디로 이동했는지, 배틀에서 어떤 일이 있었는지 채팅에 남길 수 있습니다. 한국어와 영어를 지원합니다.

**[다운로드](https://github.com/TodayIto/poketale/releases/latest/download/poke-battle.js)** · [플레이 가이드](docs/guide.ko.md) · [변경 내역](CHANGELOG.md)

## 설치와 업데이트

1. [poke-battle.js](https://github.com/TodayIto/poketale/releases/latest/download/poke-battle.js) 파일을 받습니다. 플러그인 API 3.0을 지원하는 RisuAI에서 사용할 수 있습니다.
2. RisuAI에서 **설정 → 플러그인 → 가져오기**를 열고 받은 파일을 선택합니다.
3. 이름에 **포켓몬**, **Poké**, **Pokemon** 중 하나가 들어간 봇에서는 자동으로 켜집니다. 다른 봇에서는 채팅 입력창 메뉴의 **PokéTale → 봇 → 이 봇에 기능 적용**을 켭니다.

새 버전이 나오면 **설정 → 플러그인**에서 PokéTale의 업데이트 버튼을 누릅니다.

[기존 채팅에서 이어 하기](docs/guide.ko.md#시작하기) · [이야기와 캐싱 설정](docs/guide.ko.md#이야기와-캐싱)

## 태초마을에서 상록시티까지

<p>
  <img src="docs/images/kanto-ko.png" alt="태초마을에서 상록시티로 이어지는 관동 1번도로에 현재 위치가 표시된 지도" width="860">
</p>

**여행 → 지도·여정**을 열면 빨간 핀이 지금 있는 곳을 가리킵니다. 태초마을을 나와 1번도로에 들어섰다면 **상록시티 → 이동하기 → 걸어서**를 선택해 북쪽으로 향할 수 있습니다.

관동지방과 팔데아지방, 북신의고장 등 12개 지역을 여행할 수 있습니다. 파도타기로 바다를 건너거나 공중날기로 전에 들른 마을에 돌아갈 수도 있습니다. [지도에서 길 찾기](docs/guide.ko.md#지도에서-길-찾기)

## 채팅에서 배틀까지

![풀숲에서 야생 망키를 만난 장면과 피카츄·갸라도스가 함께하는 더블배틀](docs/images/battle.png)

봇의 답변 아래에 배틀 카드가 뜨면 **배틀 시작**을 누릅니다. 기술을 고르거나 포켓몬을 교체하고, 야생 포켓몬에게 볼을 던질 수도 있습니다. 승부가 끝나면 **이야기로 보내기**로 결과를 채팅에 남깁니다.

- **[야생 탐사와 낚시](docs/guide.ko.md#야생-탐사와-레이드배틀)** — 야생 구역에서 원하는 포켓몬을 찾아보거나 물가에서 낚싯줄을 던집니다.
- **[배틀 설정](docs/guide.ko.md#배틀-설정)** — 세대별 규칙을 고르고 상대 팀의 난이도와 레벨, 배틀 AI를 따로 조절합니다.

![포켓파를레에서 간식을 먹는 피카츄와 거다이맥스 팬텀을 상대하는 네 마리의 포켓몬](docs/images/amie-raid.png)

- **[포켓몬 키우기](docs/guide.ko.md#포켓몬-키우기)** — 포켓파를레에서 포켓몬을 쓰다듬고, 트레이닝으로 능력치를 키웁니다.
- **[레이드배틀](docs/guide.ko.md#야생-탐사와-레이드배틀)** — 가라르지방의 포켓몬 굴에서 맥스 레이드배틀에 도전하거나 팔데아지방에서 테라 레이드배틀에 참가합니다.
- **[나만의 트레이너](docs/guide.ko.md#내-모습과-소리)** — [페르소나 스킬](skills/poketale-persona/FOR-GPT.md)에 캐릭터 그림 한 장을 주면 트레이너의 앞모습과 볼을 던지는 동작을 만들어 줍니다.

## 참여와 기여

오류를 발견하셨다면 [GitHub 이슈](https://github.com/TodayIto/poketale/issues/new)에 사용 중인 버전과 오류가 발생한 상황을 적어 주십시오. 소스 코드로 직접 빌드하는 방법과 변경 사항을 제안하는 절차는 [기여 안내](CONTRIBUTING.md)에 있습니다.

### Special Thanks

12개 지역의 지도를 그리고 마을 사이의 경로와 이동 조건을 정리해 주신 [marv435624q](https://github.com/TodayIto/poketale/pull/109) 님께 감사드립니다.

세대별 배틀 규칙과 레이드배틀을 구현하고 배틀 속도와 연출을 다듬어 주신 [기여자 여러분](https://github.com/TodayIto/poketale/graphs/contributors), 그동안 함께해 주신 무급 QA팀 여러분께도 감사드립니다.

## 라이선스와 출처

지도 표시와 경로 탐색을 포함한 PokéTale 코드는 [AGPL-3.0-only](LICENSE)로 배포합니다. 외부 코드와 데이터, 폰트, 그림, 소리는 각 자료의 이용 조건을 따릅니다.

**[지도 자료 이용 조건](https://poke-region-maps.pages.dev/)** — marv435624q 님이 만든 지도 그림과 아이콘, 장소와 경로 데이터에는 별도의 조건이 적용됩니다. 지도가 나오는 플레이 화면은 캡처하거나 녹화해 공유할 수 있습니다.

지도 자료를 수정·재배포하거나 다른 프로젝트에서 사용하려면 [사전 서면 승인](https://github.com/marv435624q/poke-region-maps/issues)이 필요합니다. 이 자료를 사용하는 PokéTale 수정본을 다른 사람에게 배포할 때도 마찬가지입니다.

[외부 자료 고지](THIRD-PARTY-NOTICES.md) · [PokeRogue](view/LICENSE-NOTE.md) · [이미지 출처](docs/images/README.md)

PokéTale은 비공식 팬 프로젝트입니다. Nintendo, Creatures Inc., GAME FREAK inc., The Pokémon Company, Pokémon Showdown, PokeRogue와 제휴하거나 공식 승인을 받은 프로젝트가 아닙니다. Pokémon 및 포켓몬 이름은 Nintendo의 상표입니다.

Pokémon © Nintendo, Creatures Inc., GAME FREAK inc.
