# youngseon-economy 개발 계획

국내 경제 뉴스를 RSS로 모아 AI(Claude Haiku)로 섹션 분류·요약하고, 첫 화면에 주요 이슈 브리핑을 보여주는 개인용 웹앱.

## 기술 스택

| 영역 | 선택 | 이유 |
|---|---|---|
| 웹 | Next.js 16 (App Router) + TypeScript + Tailwind 4 | 화면과 API를 한 프로젝트에서, 서버 컴포넌트로 DB 직접 조회 |
| RSS 파싱 | rss-parser | 제목/요약/링크/날짜만 추출 (본문 크롤링 안 함) |
| DB | SQLite + Drizzle ORM (better-sqlite3) | 개인용이라 파일 하나로 충분, 서버 불필요 |
| 스케줄 | node-cron (매시 정각) | 별도 인프라 없이 로컬에서 1시간 주기 |
| AI | @anthropic-ai/sdk, `claude-haiku-5-5` | 분류+짧은 요약은 Haiku로 충분, 저렴 |
| 스크립트 실행 | tsx | `.ts` 스크립트 바로 실행 |

## 뉴스 소스 (무료 RSS)

| 언론사 | 상태 | 비고 |
|---|---|---|
| 매일경제 | ✅ 활성 (4개 피드) | 기본 UA는 403 차단 → 식별용 User-Agent 사용 |
| 세계일보 경제 | ⏸ 대기 (검증 통과) | 필요 시 `enabled: true` |
| 세계파이낸스 (5개) | ⚠️ 대기 | 서버 SSL 인증서가 segyebiz.com용이라 접속 실패 — 사이트 측 문제 |
| 추가 후보 | 미검증 | 한국경제, 연합뉴스 경제, 이데일리, 머니투데이 등 (각 사 RSS 이용약관 확인 후 추가) |

피드 목록은 [`src/config/feeds.ts`](../src/config/feeds.ts) 하나만 수정하면 됩니다.

## 단계

### 1) RSS 피드 검증 스크립트 ✅
- `scripts/check-feeds.ts`: 피드별 HTTP 상태, 인코딩, 기사 수, 최신 시각, 필드 채움률, 피드 간 중복 수
- 확인: `npm run check:feeds` / `-- --verbose` / `-- --all`

### 2) 수집 + DB ✅
- `src/db/schema.ts`: `articles` (link UNIQUE = 중복 제거 키, AI 결과 칼럼은 null로 대기), `fetch_runs` (수집 기록)
- `src/lib/collect.ts`: 활성 피드 동시 요청 → link 기준 `ON CONFLICT DO NOTHING` 저장, 피드 하나 실패해도 계속
- `src/lib/scheduler.ts` + `src/instrumentation.ts`: 서버 시작 시 node-cron `0 * * * *`(KST) 등록, 마지막 수집이 55분 넘었으면 즉시 1회 실행
- DB 파일 `data/news.db`는 첫 실행 때 자동 생성·마이그레이션 (git 제외)
- 확인:
  - `npm run collect` 두 번 → 두 번째는 "신규 0건"
  - `npm run db:stats` → 건수, 피드별 분포, 수집 기록, 최신 기사
  - `npm run dev` → 터미널에 `[scheduler] 등록됨 ... 다음 실행: ...` 로그
  - `npm run db:studio` → 브라우저에서 테이블 직접 보기
- 스키마를 바꾸면 `npm run db:generate`로 마이그레이션 파일 생성

### 3) AI 처리 (분류 + 요약) ✅ (실제 API 호출 검증은 자격 증명 설정 후)
- `src/lib/ai.ts`: `processed_at IS NULL`인 기사만 최신순으로 20건씩 `claude-haiku-5-5`에 전송 → 이미 처리한 기사는 재호출 안 함
- 입력: 제목 + RSS 요약 + 카테고리 / 출력: 구조화 출력(zod 스키마)으로 `{results: [{id, section, summary}]}`
- 섹션: 경제·증권·부동산·금융·오피니언·기업·테크 + `제외`(경제 무관 기사, 화면에서 숨김)
- effort `low` (분류·짧은 요약이라 깊은 추론 불필요 → 비용·속도 절약)
- 응답에서 빠진 기사는 `ai_attempts`만 올리고 다음 실행 때 재시도, 3회 실패하면 포기
- 인증 실패 시 시도 횟수를 올리지 않고 중단 (스케줄러는 수집만 하고 계속 돎)
- 스케줄러: 매시 수집 직후 자동으로 AI 처리
- 확인:
  - 자격 증명: `.env`에 `ANTHROPIC_API_KEY=...` 또는 `ant auth login`
  - `npm run process -- --dry-run` → API 호출 없이 보낼 내용 확인
  - `npm run process -- --limit 20` → 1배치 처리, 토큰 사용량·섹션 분포·예시 요약 출력
  - `npm run process` → 나머지 전부, 다시 실행하면 "처리할 기사 없음"

### 4) 브리핑
- 최근 6시간 기사(제목+AI요약)를 보내 "여러 언론사가 다룬" 주요 이슈 5개를 묶고 이슈별 브리핑 생성
- `briefings` 테이블에 시간대별 저장 (화면은 최신 1개만 읽음, 매 요청마다 AI 호출 안 함)
- 주의: 매일경제 단독일 땐 "여러 언론사" 조건을 못 채움 → 소스 2곳 이상 활성화 후 조건 적용, 그 전엔 기사 수 기준
- 확인: `npm run briefing` → 콘솔에 이슈 5개와 근거 기사 링크 출력

### 5) 화면
- `/` : 상단 AI 브리핑 5개 + 마지막 갱신 시각
- `/section/[name]` : 탭(경제→테크 순), 기사 카드 = 제목 + AI 요약 + 언론사명 + 원문 링크(새 탭)
- 모바일 우선 레이아웃
- 확인: `npm run dev` → http://localhost:3000

## 규칙
- API 키는 `.env`에만 (`.gitignore`에 `.env*` 포함, `.env.example`만 커밋)
- RSS의 제목/요약/링크만 사용, 기사 본문 크롤링 금지
- 원문 링크는 항상 언론사 사이트로 연결
