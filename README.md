# 영선경제

국내 경제 뉴스 RSS를 1시간마다 모아 섹션별(경제·증권·부동산·금융·오피니언·기업·테크·세계)로 보여주는 개인용 웹앱입니다.
언론사: 매일경제, 세계파이낸스(오피니언), 세계일보(국제). RSS의 제목·요약·링크만 사용하고 기사 본문은 가져오지 않습니다. 기본 기능은 API 키나 비용 없이 동작합니다.

## 실행

```bash
npm install
npm run dev
```

http://localhost:3000 을 열면 됩니다. 서버가 켜져 있는 동안 매시 정각에 자동 수집합니다.

## 명령어

| 명령 | 하는 일 |
|---|---|
| `npm run dev` | 웹 서버 + 1시간 자동 수집 |
| `npm run collect` | 지금 바로 한 번 수집 |
| `npm run db:stats` | 저장된 기사 수, 섹션·피드별 분포, 최근 수집 기록 |
| `npm run check:feeds` | RSS 피드가 정상인지 검사 (`-- --all`, `-- --verbose`) |
| `npm run reclassify` | 분류 규칙을 바꾼 뒤 저장된 기사 재분류 |
| `npm run db:studio` | 브라우저에서 DB 테이블 보기 |
| `npm run trades -- --raw 11680 202411` | 실거래가 API 원문 응답 확인 (인증키 확인용) |
| `npm run trades -- 11680` | 한 지역(시군구 코드) 10년치 실거래가 받기 |
| `npm run trades` | MY 단지가 있는 지역 전부 갱신 |

## 서울 구별 아파트값 (홈 맨 위)

- 국토부 실거래가로 자체 계산: 직전 1개월(지난달 vs 그 전달), 직전 3개월, 1년 전 대비 (이번 달은 신고가 덜 돼서 제외)
- 같은 단지·같은 전용면적 묶음끼리만 비교해서 "비싼 단지가 많이 팔린 달" 착시를 줄임. 계산식은 [`src/lib/district.ts`](src/lib/district.ts)
- 한국부동산원 공식 지수와는 계산법이 달라 숫자가 다를 수 있음
- 매일 아침 6시 30분 자동 갱신. 수동: `npm run trades -- --seoul` (dev 서버를 끄고 실행 권장)

## MY 관심 단지 (아파트 실거래가)

- 데이터: 국토교통부 [아파트 매매 실거래가 상세 자료](https://www.data.go.kr/data/15126468/openapi.do) (공공데이터포털, 무료)
- 준비: data.go.kr에서 위 API를 활용신청한 뒤, 발급받은 "일반 인증키(Decoding)"를 `.env`에 `DATA_GO_KR_SERVICE_KEY=...`로 넣고 서버 재시작
- 사용: MY 탭에서 지역과 단지 이름을 검색해 추가하면 10년치를 받아 그래프로 보여 줌. 매일 아침 6시 30분에 최근 3개월치를 다시 받음
- 매물: 공식 API가 없어 직접 가져오지 않음. 단지 카드의 "현재 매물 보기"는 네이버 검색으로 연결되고, 설정에서 네이버 부동산 단지 주소를 넣으면 그 페이지로 연결됨
- 세대수: K-apt [단지 목록](https://www.data.go.kr/data/15057332/openapi.do)·[기본 정보](https://www.data.go.kr/data/15058453/openapi.do) API를 같은 인증키로 활용신청하면 자동으로 채움. 신청 전에는 카드의 "설정"에서 직접 입력
- 환금성(1~10): 최근 12개월 거래 ÷ 세대수(연간 회전율)를 점수로 바꾸고 단지 규모·최근 3개월 거래로 보정. 계산식은 [`src/lib/liquidity.ts`](src/lib/liquidity.ts)
- 지역 목록은 [`src/config/regions.ts`](src/config/regions.ts). 목록에 없는 지역은 화면에서 시군구 코드 5자리를 직접 입력

## 언론사 추가

[`src/config/feeds.ts`](src/config/feeds.ts)의 `FEEDS`에 한 줄 추가하고 `enabled: true`로 두면 됩니다. 피드 전체가 한 섹션이면 `section`을 지정하세요.

## AI 요약 (선택, 기본 꺼짐)

`.env`에 `AI_ENABLED=1`과 Claude API 자격 증명을 넣으면 수집 후 Claude가 섹션 분류와 2~3줄 요약을 합니다 (유료). 자세한 내용은 [docs/PLAN.md](docs/PLAN.md).
