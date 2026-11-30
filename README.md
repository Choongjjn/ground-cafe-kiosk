# GROUND CAFE 키오스크 — Client · Application 서버 · MySQL

Node.js(Express)로 만든 3계층 키오스크입니다. 화면은 서버를 거쳐서만 데이터를 읽고 저장합니다.

```
[Client] GROUND_CAFE_Kiosk/   --HTTP(JSON)-->  [Application] server/   -->  [Data] MySQL (기본은 메모리, STORE=mysql로 전환)
```

## 학교 PC에서 교수님 DB 서버에 연결하기

준비물: Node.js 20.12 이상(22 LTS 권장), git (없으면 GitHub에서 ZIP으로 받아도 됩니다)
교수님께 받을 것: DB 서버 주소, 포트, 계정, 비밀번호, 사용할 DB 이름, MySQL 버전(8.0.16 이상이어야 합니다)

명령 프롬프트(cmd)에서:

```
git clone https://github.com/Choongjjn/ground-cafe-kiosk.git
cd ground-cafe-kiosk
npm run build
npm start
```

- `npm run build` = 패키지 설치(`npm ci`) + DB 연결 설정. `server/.env` 가 없으면 DB 정보를 바로 묻고, 있으면 설정은 건너뜁니다. (다시 설정: `npm run setup`)
- 그 밖에 맨 위 폴더에서 `npm run check`(DB 상태), `npm run extras`(뷰·트리거 설치), `npm test` 를 쓸 수 있습니다.

> Windows PowerShell 에서는 보안 정책(실행 정책) 때문에 `npm` 이 막힐 수 있습니다. 그때는 `npm.cmd run build`, `npm.cmd start` 처럼 `npm.cmd` 로 쓰거나 cmd 를 쓰세요.

- DB 연결 설정(`npm run build` 또는 `npm run setup`)이 주소 · 포트 · 계정 · 비밀번호 · DB 이름을 차례로 묻습니다. **DB 이름은 교수님이 정해 준 이름을 그대로** 입력하세요.
  연결을 시험하고, 테이블이 없으면 테이블 6개와 초기 데이터(카테고리 4, 메뉴 13)를 만든 뒤 `server/.env` 에 저장합니다. 테이블이 이미 있으면 데이터를 건드리지 않습니다.
- `npm start` 후 브라우저에서 `http://localhost:3000` 을 엽니다. 서버 창에 `데이터 저장소: MySQL` 이 보이면 연결된 것입니다. (Windows면 `2_서버실행_MySQL.bat` 더블클릭도 같습니다)
- (선택) `npm run db:check` : 테이블별 행 수, 뷰 · 트리거 설치 여부 확인
- (선택) `npm run db:extras` : `db/05_views_and_trigger.sql` 의 뷰 5개와 트리거를 `.env` 의 DB에 설치 (DB 이름이 달라도 됨). 권한이 없으면 건너뛰어도 서버는 정상 동작합니다.
- 통계 화면을 열 때 서버 창에 SQL을 보이게 하려면 `server/.env` 에 `LOG_SQL=1` 한 줄을 추가합니다. (bat 파일은 자동으로 켭니다)

주의
- `server/.env` 에는 비밀번호가 들어 있습니다. 깃에 올리지 마세요. (`.gitignore` 에 등록됨) 발표가 끝나면 학교 PC에서 지우세요.
- 교수님 서버에서 `npm run test:mysql`, `npm run db:init -- --reset`, `db/00_reset_DANGER.sql`, `db/run_all.sh`, `db/99_cleanup_demo.sql` 은 실행하지 마세요. 시험 · 초기화용입니다.
- 연결이 안 되면 서버가 원인을 한글로 알려 줍니다. 학교 네트워크에서 3306 포트가 막혀 있지 않은지, 계정이 학교 PC IP에서 접속 허용됐는지 확인하세요.

## 실행 방법

1. `서버실행.bat`을 더블클릭합니다. (처음 한 번은 필요한 패키지를 자동으로 설치합니다.)
2. 브라우저에서 `http://localhost:3000` 이 열립니다. 서버 창은 켜둔 채로 사용합니다.

`index.html`이나 `GROUND_CAFE_바로실행.html`을 직접 더블클릭하면 서버에 연결되지 않습니다. `바로실행.html`은 10/19 발표용 오프라인 버전 그대로입니다.

같은 와이파이의 다른 기기와 함께 쓸 때는 한 PC에서만 `공유용_서버실행.bat`을 실행하고, 다른 기기는 서버 창에 표시된 주소로 접속합니다. 관리자 기능에 로그인이 없으므로 시연할 때만 사용합니다.

테스트는 `server` 폴더에서 `npm test`로 실행합니다.

## API 목록

| 방식 | 주소 | 기능 |
|---|---|---|
| GET | `/api/categories` | 카테고리 목록 |
| GET | `/api/menus?category=커피` | 메뉴 목록 (카테고리 선택 가능) |
| POST | `/api/orders` | 주문 생성 |
| GET | `/api/orders/:id` | 주문 조회 |
| POST | `/api/orders/:id/cancel` | 주문 취소 (주문접수 상태만) |
| POST | `/api/admin/categories` | 카테고리 추가 |
| PATCH, DELETE | `/api/admin/categories/:id` | 카테고리 수정, 삭제 |
| POST | `/api/admin/menus` | 메뉴 등록 |
| PATCH, DELETE | `/api/admin/menus/:id` | 메뉴 수정(품절 포함), 삭제 |
| GET, DELETE | `/api/admin/orders` | 주문 목록, 시연 주문 초기화 |
| PATCH | `/api/admin/orders/:id/status` | 주문 상태 변경 |
| GET | `/api/admin/stats?from=&to=` | 일별·메뉴별·카테고리별·시간대별·결제수단별 통계 (MySQL: SUM·COUNT·GROUP BY 결과) |
| GET | `/api/admin/dashboard` | 관리자 상단 카드: 누적 주문(취소 포함)·누적 매출(취소 제외)·전달 완료 (MySQL: COUNT·SUM·CASE) |
| GET | `/api/info` | 저장소 종류 (`mysql` / `memory`), 화면 표시용 |

주문 요청 예시:

```json
{
  "mode": "매장",
  "method": "카드",
  "expectedTotal": 11000,
  "items": [
    { "menuId": 2, "qty": 2, "temp": "ICE", "size": "V", "sugar": "기본", "extras": ["샷 추가"] }
  ]
}
```

오류는 `{ "error": { "code": "MENU_UNAVAILABLE", "message": "..." } }` 형식으로 돌려줍니다.
상태 코드: 400 입력 오류, 404 없는 대상, 409 현재 상태와 충돌(품절, 가격 변경, 잘못된 상태 변경).

## 서버가 처리하는 규칙

- 금액은 화면이 보낸 값을 쓰지 않고, 메뉴 가격과 옵션(사이즈 -500/+500원, 추가 옵션 각 +500원)으로 서버가 계산합니다.
- 없는 메뉴, 품절 메뉴, 잘못된 수량(1~30 정수만)과 옵션은 주문을 거절합니다.
- 화면에 보인 금액과 계산 결과가 다르면 저장하지 않고 다시 확인하게 합니다.
- 주문 상태는 주문접수 → 조리중 → 조리완료 → 전달완료 순서로 한 칸씩만 바뀝니다. 취소는 주문접수에서만 됩니다.
- 주문에는 당시 메뉴 이름과 가격을 함께 저장해서, 메뉴가 바뀌어도 기록이 유지됩니다.

## 폴더 구조

```
server/src/
  index.js                서버 시작
  app.js                  API 주소 연결, 오류 응답
  constants.js            상태, 옵션, 가격 규칙 값
  services/               요청 검증과 업무 규칙 (메뉴, 주문, 통계)
  store/memoryStore.js    데이터 저장 (11/23에 MySQL로 교체할 부분)
  store/seed.js           초기 메뉴 데이터
server/test/api.test.js   API 테스트
```

## MySQL 연동에서 한 일

1. `memoryStore.js`와 같은 함수 이름으로 `mysqlStore.js`를 만들고 `STORE=mysql`로 선택합니다.
2. `insertOrder`에서 ORDERS, ORDER_ITEM, ORDER_ITEM_EXTRA, PAYMENT 저장을 하나의 트랜잭션으로 묶었습니다. (COMMIT / ROLLBACK)
3. 관리자 통계는 저장소의 `aggregateStats()`가 계산합니다. MySQL 버전은 `SUM`·`COUNT`·`AVG`·`GROUP BY` 쿼리 6개를 읽기 전용 트랜잭션 하나에서 실행하고, 그 결과를 그대로 화면에 보냅니다. Express는 주문 목록을 받아 다시 더하지 않습니다. 같은 쿼리가 `db/09_admin_stats_queries.sql`에 있어 Workbench에서 화면 숫자와 비교할 수 있습니다.
4. 관리자 상단 카드 숫자(`/api/admin/dashboard`), 카테고리별 메뉴 수(`/api/categories`), 카테고리 필터(`/api/menus?category=`)도 MySQL의 COUNT·JOIN·WHERE로 처리합니다.
5. 주문 기록이 있는 메뉴를 지우면 ORDER_ITEM.menu_id만 NULL이 되고 주문 당시 이름·단가는 남습니다.

시연할 때 `LOG_SQL=1`을 켜면 통계 화면을 열 때마다 서버 콘솔에 실행한 SQL과 값이 출력됩니다.

## 아직 없는 것

- 메모리 모드에서는 서버를 끄면 주문과 수정한 메뉴가 초기화됩니다 (MySQL 모드는 유지)
- 관리자 로그인 (주문번호만 알면 누구나 주문을 조회, 취소할 수 있습니다)
- 실제 결제 (모의 결제), 실제 멤버십 조회 (화면 안에서만 동작하는 시연)


## MySQL 연결 (11/23)

서버는 데이터 저장소를 두 가지로 쓸 수 있다. 서비스 코드는 그대로이고 `server/src/store/` 만 바뀐다.

| STORE | 저장소 | 특징 |
|---|---|---|
| memory (기본) | 메모리 | 설치 없이 바로 실행, 서버를 끄면 데이터 사라짐 (Render 무료 배포용) |
| mysql | MySQL 8.0 | 서버를 껐다 켜도 데이터 유지, db/ 폴더의 스키마 사용 |

### 바로 연결하기 (Windows, 3단계)
1. MySQL 8.0 이 켜져 있는지 확인한다 (Workbench 로 접속되면 OK). Node.js 22 LTS 가 필요하다.
2. `1_DB연결설정.bat` 더블클릭 → MySQL 주소·계정·비밀번호를 입력 (엔터만 치면 기본값). 연결을 시험하고, 성공하면 데이터베이스와 테이블 6개, 초기 데이터를 만들고 `server/.env` 에 저장한다.
3. `2_서버실행_MySQL.bat` 더블클릭 → 브라우저가 열린다. 화면에 `데이터 저장소: MySQL (ground_cafe)` 가 보이면 연결된 것이다.

연결 상태만 보고 싶으면 `3_DB연결확인.bat` (테이블별 행 수를 보여 준다). 오류가 나면 원인과 확인할 곳을 한글로 알려 준다.
설정이 이미 `server/.env` 에 있으면 환경변수를 따로 넣을 필요가 없다. (`server/.env.example` 참고, 비밀번호가 들어 있으니 깃에 올리지 않는다)

명령줄로 하려면: `cd server` → `npm install` → `npm run db:setup` → `npm start`

### 환경변수
`DB_HOST`(127.0.0.1) `DB_PORT`(3306) `DB_USER`(root) `DB_PASSWORD`(없음) `DB_NAME`(ground_cafe) `DB_POOL`(10) `DB_SSL`(true면 SSL)
비밀번호를 코드나 깃에 넣지 말고 환경변수로만 넣는다. 실서비스에서는 root 대신 `db/06_accounts.sql`의 gc_app 계정을 쓰고 CHANGE_ME_* 비밀번호를 바꾼다.

### 시험
- `npm test` : 메모리 저장소로 API 시험 (17개 중 16개 실행, MySQL 전용 1개는 건너뜀)
- `npm run test:mysql` : 같은 시험을 MySQL로 실행 (17개. 통계 API 결과와 SQL 직접 실행 결과 비교, CHECK 위반 시 ROLLBACK 확인 포함)
  시험용 DB(`DB_NAME_TEST`, 기본 `ground_cafe_test`)를 지우고 다시 만듭니다. 실수로 실제 DB를 지우지 않도록 이름이 `_test` 로 끝나지 않거나 `DB_NAME` 과 같으면 시작하지 않습니다. `server/.env` 의 접속 정보를 사용합니다.
- 두 명령 모두 시험이 하나라도 실패하면 종료 코드 1을 돌려줍니다.

### 메모리 버전과 달라진 점
- 메뉴 이름은 중복 불가 (UNIQUE) → 같은 이름이면 409
- 통계는 MySQL이 집계한다 (메모리 모드에서는 서버가 메모리의 주문으로 같은 결과를 계산)
- 메뉴를 삭제하면 지난 주문 기록은 남지만 통계의 카테고리는 `삭제된 메뉴`로 묶인다 (카테고리는 현재 MENU→CATEGORY 기준)
- 주문번호는 1001부터, 주문 초기화 후에도 재사용하지 않는다 (AUTO_INCREMENT)
