# 기여하기

Random Dice 2의 비공식 팬 위키입니다. 게임 개발사와는 관련이 없습니다.
데이터는 게임 클라이언트에서 가져오며, 사이트는 플레이어들이
[GitHub](https://github.com/NatsuYukiowob/rd2-wiki)에서 관리하고 있습니다.

## 데이터 오류 제보

사이트의 수치, 이름, 설명이 게임과 다르다면
[이슈를 열고](https://github.com/NatsuYukiowob/rd2-wiki/issues/new) 게임 화면에 실제로 표시되는 내용이 담긴 스크린샷을
첨부해 주세요. 영어로 작성해도 괜찮습니다.

## 번역

한국어 버전의 사이트 문구는 원어민이 아닌 사람이 번역했기 때문에 어색한 표현이 있을 수 있습니다. 번역 진행 상황과 논의는
[issue #146](https://github.com/NatsuYukiowob/rd2-wiki/issues/146)에서 확인할 수 있습니다.

- **게임 텍스트**(노드 이름, 설명, 키워드, 전술, 몬스터, 아티팩트, 보상)는 게임 클라이언트의
  공식 언어 데이터에서 생성되므로 항상 게임 화면과 같습니다. `data/locales/`는 직접 수정하지 말아 주세요.
  번역된 이름이 이상해 보이면 대신 스크린샷과 함께 이슈를 열어 주세요.
- **사이트 텍스트**(메뉴, 버튼, 설명 문구)는 `src/lib/i18n-dicts.ts`와 `src/lib/*-i18n.ts` 파일에 있습니다. Pull Request를 환영합니다.
  번역되지 않은 문구는 중국어 번체로 표시되므로 일부만 번역해도 괜찮습니다.
- **새 언어**: 게임 클라이언트에는 일본어, 독일어, 프랑스어, 러시아어, 포르투갈어, 스페인어도 있습니다.
  게임 텍스트를 먼저 생성할 수 있도록 사이트 텍스트를 번역하기 전에 이슈를 먼저 열어 주세요.

## 전체 기여 가이드

전체 가이드(데이터 구성 방식, CI가 확인하는 항목, Pull Request 보내는 방법)는 중국어 번체로 작성되어 있습니다:
[기여하기 (중국어 번체)](https://rd2wiki.org/about/) 또는 GitHub의
[CONTRIBUTING.md](https://github.com/NatsuYukiowob/rd2-wiki/blob/main/CONTRIBUTING.md).
