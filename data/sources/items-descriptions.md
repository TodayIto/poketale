# 가방 도구 설명 출처

[기존 PokeAPI 고정본](pokeapi/source.json)의 한국어·영어 공식 설명을 우선한다. 원 PR #80이 직접 쓴 문구 중 이 고정본에 해당 언어의 원문이 없는 항목은 아래 자료에서 찾은 원문을 [보충 데이터](items-official-extra.json)에 기록했다. 표시용 줄바꿈과 2세대의 텍스트 종결 기호만 제거했다.

| 원작 | 한국어 | 영어 | 출처 |
| --- | ---: | ---: | --- |
| 포켓몬스터 금 (한국어판) | 13 | 0 | [도구 설명 디스어셈블리](https://github.com/Narishma-gb/pokegold-kr/blob/0002799e943a936fa538de2f5baccf95858dd1fb/data/items/descriptions.asm) |
| Pokémon Crystal | 0 | 13 | [도구 설명 디스어셈블리](https://github.com/pret/pokecrystal/blob/96e5274b540c3b7f82be6622c18b6c419ea81f72/data/items/descriptions.asm) |
| Pokémon LEGENDS 아르세우스 1.1.0 | 4 | 5 | [한국어](https://github.com/tanripj/pokemon_text_dumps/blob/d67e1c3cbcf56571b84b1951a4d2dfc6619dc468/la/1.1.0/gametext/la-1.1.0_gametext_korean.txt#L6932) · [영어](https://github.com/tanripj/pokemon_text_dumps/blob/d67e1c3cbcf56571b84b1951a4d2dfc6619dc468/la/1.1.0/gametext/la-1.1.0_gametext_english.txt#L6932) |
| 포켓몬스터 스칼렛·바이올렛 3.0.1 | 24 | 52 | [한국어](https://github.com/tanripj/pokemon_text_dumps/blob/d67e1c3cbcf56571b84b1951a4d2dfc6619dc468/sv/3.0.1/gametext/sv-3.0.1_gametext_korean.txt#L10614) · [영어](https://github.com/tanripj/pokemon_text_dumps/blob/d67e1c3cbcf56571b84b1951a4d2dfc6619dc468/sv/3.0.1/gametext/sv-3.0.1_gametext_english.txt#L10614) |
| Pokémon LEGENDS Z-A | 26 | 26 | [한국어](https://github.com/CPokemon/plza-text/blob/3f149c41285b9fb290ab0b303d578545f569b663/korean/common/iteminfo.txt#L2560) · [영어](https://github.com/CPokemon/plza-text/blob/3f149c41285b9fb290ab0b303d578545f569b663/english/common/iteminfo.txt#L2560) |
| Pokémon LEGENDS Z-A 추가 메가스톤 | 19 | 19 | [PokeAPI 원문 CSV](https://github.com/PokeAPI/pokeapi/blob/5787c890a4d0650e4c624bf1d17e5e7286b4500c/data/v2/csv/item_flavor_text.csv) · [도구 ID](https://github.com/PokeAPI/pokeapi/blob/5787c890a4d0650e4c624bf1d17e5e7286b4500c/data/v2/csv/items.csv) |

## 도구별 출처 행

게임 텍스트는 `iteminfo`의 1부터 세는 줄 번호, 2세대는 디스어셈블리의 설명 레이블 줄 번호다. 최신 PokeAPI는 `version_group_id=30`, 한국어 `language_id=3`, 영어 `language_id=9`를 사용했다.

| 도구 ID | 원작 | 한국어 행 | 영어 행 | PokeAPI 도구 ID |
| --- | --- | ---: | ---: | ---: |
| `berry` | 금 · Crystal | 885 | 922 |  |
| `berserkgene` | 금 · Crystal | 810 | 843 |  |
| `bitterberry` | 금 · Crystal | 559 | 585 |  |
| `burntberry` | 금 · Crystal | 543 | 569 |  |
| `goldberry` | 금 · Crystal | 889 | 926 |  |
| `iceberry` | 금 · Crystal | 547 | 573 |  |
| `mintberry` | 금 · Crystal | 563 | 589 |  |
| `miracleberry` | 금 · Crystal | 654 | 682 |  |
| `mysteryberry` | 금 · Crystal | 802 | 835 |  |
| `pinkbow` | 금 · Crystal | 634 | 662 |  |
| `polkadotbow` | 금 · Crystal | 874 | 911 |  |
| `przcureberry` | 금 · Crystal | 539 | 565 |  |
| `psncureberry` | 금 · Crystal | 524 | 549 |  |
| `blackaugurite` | 아르세우스 | 8625 | 8625 |  |
| `blankplate` | 아르세우스 | 8714 | 8714 |  |
| `legendplate` | 아르세우스 | 8762 | 8762 |  |
| `linkingcord` | 아르세우스 |  | 8545 |  |
| `peatblock` | 아르세우스 | 8626 | 8626 |  |
| `abilityshield` | 스칼렛·바이올렛 | 12497 | 12497 |  |
| `adamantcrystal` | 스칼렛·바이올렛 | 12393 | 12393 |  |
| `auspiciousarmor` | 스칼렛·바이올렛 | 12960 | 12960 |  |
| `boosterenergy` | 스칼렛·바이올렛 | 12496 | 12496 |  |
| `bugterashard` | 스칼렛·바이올렛 |  | 12489 |  |
| `clearamulet` | 스칼렛·바이올렛 | 12498 | 12498 |  |
| `clevermochi` | 스칼렛·바이올렛 |  | 13031 |  |
| `cornerstonemask` | 스칼렛·바이올렛 | 13022 | 13022 |  |
| `covertcloak` | 스칼렛·바이올렛 | 12501 | 12501 |  |
| `darkterashard` | 스칼렛·바이올렛 |  | 12493 |  |
| `dragonterashard` | 스칼렛·바이올렛 |  | 12492 |  |
| `electricterashard` | 스칼렛·바이올렛 |  | 12481 |  |
| `fairyfeather` | 스칼렛·바이올렛 | 13017 | 13017 |  |
| `fairyterashard` | 스칼렛·바이올렛 |  | 12495 |  |
| `fightingterashard` | 스칼렛·바이올렛 |  | 12484 |  |
| `fireterashard` | 스칼렛·바이올렛 |  | 12479 |  |
| `flyingterashard` | 스칼렛·바이올렛 |  | 12487 |  |
| `freshstartmochi` | 스칼렛·바이올렛 |  | 13095 |  |
| `geniusmochi` | 스칼렛·바이올렛 |  | 13030 |  |
| `ghostterashard` | 스칼렛·바이올렛 |  | 12491 |  |
| `gimmighoulcoin` | 스칼렛·바이올렛 |  | 12753 |  |
| `glimmeringcharm` | 스칼렛·바이올렛 | 13097 | 13097 |  |
| `grassterashard` | 스칼렛·바이올렛 |  | 12482 |  |
| `griseouscore` | 스칼렛·바이올렛 | 12395 | 12395 |  |
| `groundterashard` | 스칼렛·바이올렛 |  | 12486 |  |
| `healthmochi` | 스칼렛·바이올렛 |  | 13027 |  |
| `hearthflamemask` | 스칼렛·바이올렛 | 13024 | 13024 |  |
| `iceterashard` | 스칼렛·바이올렛 |  | 12483 |  |
| `loadeddice` | 스칼렛·바이올렛 | 12502 | 12502 |  |
| `lustrousglobe` | 스칼렛·바이올렛 | 12394 | 12394 |  |
| `maliciousarmor` | 스칼렛·바이올렛 | 12477 | 12477 |  |
| `masterpieceteacup` | 스칼렛·바이올렛 | 13020 | 13020 |  |
| `metalalloy` | 스칼렛·바이올렛 | 13098 | 13098 |  |
| `mirrorherb` | 스칼렛·바이올렛 | 12499 | 12499 |  |
| `musclemochi` | 스칼렛·바이올렛 |  | 13028 |  |
| `normalterashard` | 스칼렛·바이올렛 |  | 12478 |  |
| `poisonterashard` | 스칼렛·바이올렛 |  | 12485 |  |
| `psychicterashard` | 스칼렛·바이올렛 |  | 12488 |  |
| `punchingglove` | 스칼렛·바이올렛 | 12500 | 12500 |  |
| `resistmochi` | 스칼렛·바이올렛 |  | 13029 |  |
| `rockterashard` | 스칼렛·바이올렛 |  | 12490 |  |
| `scarletbook` | 스칼렛·바이올렛 | 12450 | 12450 |  |
| `steelterashard` | 스칼렛·바이올렛 |  | 12494 |  |
| `stellarterashard` | 스칼렛·바이올렛 |  | 13165 |  |
| `swiftmochi` | 스칼렛·바이올렛 |  | 13032 |  |
| `syrupyapple` | 스칼렛·바이올렛 | 13018 | 13018 |  |
| `tealmask` | 스칼렛·바이올렛 | 13021 | 13021 |  |
| `teraorb` | 스칼렛·바이올렛 |  | 12449 |  |
| `unremarkableteacup` | 스칼렛·바이올렛 | 13019 | 13019 |  |
| `violetbook` | 스칼렛·바이올렛 | 12451 | 12451 |  |
| `waterterashard` | 스칼렛·바이올렛 |  | 12480 |  |
| `wellspringmask` | 스칼렛·바이올렛 | 13023 | 13023 |  |
| `barbaracite` | Z-A | 2582 | 2582 |  |
| `chandelurite` | Z-A | 2575 | 2575 |  |
| `chesnaughtite` | Z-A | 2576 | 2576 |  |
| `clefablite` | Z-A | 2560 | 2560 |  |
| `delphoxite` | Z-A | 2577 | 2577 |  |
| `dragalgite` | Z-A | 2583 | 2583 |  |
| `dragoninite` | Z-A | 2563 | 2563 |  |
| `drampanite` | Z-A | 2586 | 2586 |  |
| `eelektrossite` | Z-A | 2574 | 2574 |  |
| `emboarite` | Z-A | 2570 | 2570 |  |
| `excadrite` | Z-A | 2571 | 2571 |  |
| `falinksite` | Z-A | 2588 | 2588 |  |
| `feraligite` | Z-A | 2565 | 2565 |  |
| `floettite` | Z-A | 2580 | 2580 |  |
| `froslassite` | Z-A | 2567 | 2567 |  |
| `greninjite` | Z-A | 2578 | 2578 |  |
| `hawluchanite` | Z-A | 2584 | 2584 |  |
| `malamarite` | Z-A | 2581 | 2581 |  |
| `meganiumite` | Z-A | 2564 | 2564 |  |
| `pyroarite` | Z-A | 2579 | 2579 |  |
| `scolipite` | Z-A | 2572 | 2572 |  |
| `scraftinite` | Z-A | 2573 | 2573 |  |
| `skarmorite` | Z-A | 2566 | 2566 |  |
| `starminite` | Z-A | 2562 | 2562 |  |
| `victreebelite` | Z-A | 2561 | 2561 |  |
| `zygardite` | Z-A | 2585 | 2585 |  |
| `absolitez` | Z-A |  |  | 2265 |
| `baxcalibrite` | Z-A |  |  | 2275 |
| `chimechite` | Z-A |  |  | 2264 |
| `crabominite` | Z-A |  |  | 2271 |
| `darkranite` | Z-A |  |  | 2242 |
| `garchompitez` | Z-A |  |  | 2267 |
| `glimmoranite` | Z-A |  |  | 2277 |
| `golisopite` | Z-A |  |  | 2272 |
| `golurkite` | Z-A |  |  | 2269 |
| `heatranite` | Z-A |  |  | 2241 |
| `lucarionitez` | Z-A |  |  | 2268 |
| `magearnite` | Z-A |  |  | 2273 |
| `meowsticite` | Z-A |  |  | 2270 |
| `raichunitex` | Z-A |  |  | 2262 |
| `raichunitey` | Z-A |  |  | 2263 |
| `scovillainite` | Z-A |  |  | 2274 |
| `staraptite` | Z-A |  |  | 2266 |
| `tatsugirinite` | Z-A |  |  | 2276 |
| `zeraorite` | Z-A |  |  | 2260 |

## 비전스파이스

스칼렛·바이올렛 3.0.1 가방 원문에서 이름과 설명을 확인했다. 한국어·영어의 줄 번호가 같다. 원작 분류는 피크닉 식재료다. 이 게임에서는 가방의 `기타`에서 바로 사용한다.

| 도구 ID | 원작 이름 | 이름 행 | 설명 행 | PokeAPI 도구 ID |
| --- | --- | ---: | ---: | ---: |
| `sweetherbamystica` | 비전 달콤스파이스 / Sweet Herba Mystica | 15081 | 12520 | 1719 |
| `saltyherbamystica` | 비전 짭짤스파이스 / Salty Herba Mystica | 15082 | 12521 | 1720 |
| `sourherbamystica` | 비전 새콤스파이스 / Sour Herba Mystica | 15083 | 12522 | 1721 |
| `bitterherbamystica` | 비전 쌉쌀스파이스 / Bitter Herba Mystica | 15084 | 12523 | 1722 |
| `spicyherbamystica` | 비전 매콤스파이스 / Spicy Herba Mystica | 15085 | 12524 | 1723 |

[한국어 이름](https://github.com/tanripj/pokemon_text_dumps/blob/d67e1c3cbcf56571b84b1951a4d2dfc6619dc468/sv/3.0.1/gametext/sv-3.0.1_gametext_korean.txt#L15081-L15085) · [한국어 설명](https://github.com/tanripj/pokemon_text_dumps/blob/d67e1c3cbcf56571b84b1951a4d2dfc6619dc468/sv/3.0.1/gametext/sv-3.0.1_gametext_korean.txt#L12520-L12524) · [영어 이름](https://github.com/tanripj/pokemon_text_dumps/blob/d67e1c3cbcf56571b84b1951a4d2dfc6619dc468/sv/3.0.1/gametext/sv-3.0.1_gametext_english.txt#L15081-L15085) · [영어 설명](https://github.com/tanripj/pokemon_text_dumps/blob/d67e1c3cbcf56571b84b1951a4d2dfc6619dc468/sv/3.0.1/gametext/sv-3.0.1_gametext_english.txt#L12520-L12524)

원작 한국어의 버프 이름은 `반짝반짝 파워`다. 여정 탭에는 기획서의 표기 `빛나는 파워`를 사용한다. [원작 한국어](https://github.com/tanripj/pokemon_text_dumps/blob/d67e1c3cbcf56571b84b1951a4d2dfc6619dc468/sv/3.0.1/gametext/sv-3.0.1_gametext_korean.txt#L25954)

## 직접 쓴 설명

| 도구 ID | 언어 | 근거 |
| --- | --- | --- |
| `mail` | 한국어·영어 | 배틀 엔진이 여러 종류의 편지를 하나의 ID로 다룬다. 원작 설명은 편지 종류별로 있다. [크리스탈 도구 설명](https://github.com/pret/pokecrystal/blob/96e5274b540c3b7f82be6622c18b6c419ea81f72/data/items/descriptions.asm#L864) |
| `strangeball` | 한국어·영어 | 확인한 원작 게임의 도구 설명에는 자리 표시 문자만 있다. [Bulbapedia 게임별 설명](https://bulbapedia.bulbagarden.net/wiki/Strange_Ball#Description) |
