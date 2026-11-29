GROUND CAFE · DB 스크립트 (MySQL 8.0)

⚠ 먼저 읽어 주세요
 - 01_schema.sql 은 기존 데이터를 지우지 않고, 여러 번 실행해도 오류가 나지 않습니다. (CREATE ... IF NOT EXISTS)
   처음부터 다시 만들고 싶을 때만 00_reset_DANGER.sql 을 먼저 실행하세요. ground_cafe DB 전체가 삭제됩니다.
 - 02_seed.sql 은 빈 DB에 한 번만 실행합니다. 다시 실행하면 UNIQUE 오류가 납니다. (그때는 00 → 01 → 02)
 - 03, 07 은 시연용 가상 주문 데이터를 넣습니다. 팀 공용 DB가 아닌 연습용 DB에서 실행하고,
   끝나면 99_cleanup_demo.sql 로 정리하세요. (메뉴 13개 · 주문 0건 · 주문번호 1001부터로 복구)
 - 06_accounts.sql 의 비밀번호(CHANGE_ME_...)는 실행 전에 반드시 바꾸세요.
 - 모든 파일이 첫 줄에서 USE ground_cafe 를 하므로 같은 서버의 다른 스키마(univ_db 등)는 건드리지 않습니다.

실행 순서 · 명령줄 (한글 깨짐 방지를 위해 utf8mb4 지정, Windows 는 PowerShell 이 아닌 cmd 에서)
  mysql -u root -p --default-character-set=utf8mb4 < 01_schema.sql                        테이블 6개 생성
  mysql -u root -p --default-character-set=utf8mb4 < 02_seed.sql                          카테고리 4 · 메뉴 13 (빈 DB에 한 번만)
  mysql -u root -p --default-character-set=utf8mb4 -t < 03_transaction_and_queries.sql    주문 트랜잭션 · ROLLBACK · JOIN · GROUP BY (시연용 주문 4건)
  mysql -u root -p --default-character-set=utf8mb4 -t < 05_views_and_trigger.sql          뷰 5개 · 상태 변경 트리거
  mysql -u root -p --default-character-set=utf8mb4 < 06_accounts.sql                      계정 2개와 권한 (비밀번호 수정 후)
  mysql -u root -p --default-character-set=utf8mb4 -t < 08_trigger_and_privilege_tests.sql 트리거 시험 4건 · 계정 권한 목록 (ROLLBACK 하므로 데이터 그대로)
  mysql -u root -p --default-character-set=utf8mb4 -t < 09_admin_stats_queries.sql      관리자 통계 화면이 실행하는 집계 쿼리 (화면 숫자와 비교용)
  bash 07_acid_demo.sh                                                                     고립성 · 지속성 (RESTART_CMD 로 MySQL 재시작 명령 지정)
  mysql -u root -p --default-character-set=utf8mb4 --force -t < 04_constraint_tests.sql   제약조건 위반 8건 (트랜잭션 안에서 실행 후 ROLLBACK)
  mysql -u root -p --default-character-set=utf8mb4 -t < 99_cleanup_demo.sql               시연 데이터 정리

MySQL Workbench 에서 실행할 때
  - File → Open SQL Script 로 파일을 열고 ⚡(Execute) 를 누릅니다. 위와 같은 순서로 실행하세요.
  - 04 는 일부러 오류를 내는 파일입니다. Workbench 는 첫 오류에서 멈추므로, 툴바의
    "Toggle whether execution of SQL script should continue after failed statements" 버튼을 켜고 실행하세요.
    중간에 멈췄다면 마지막 줄 ROLLBACK; 에 커서를 두고 Ctrl+Enter 로 꼭 실행하세요.
  - 08 은 오류가 나는 시험도 표로 결과를 보여 주므로 ⚡ 한 번이면 됩니다.
  - 99 는 Workbench 의 Safe Updates(WHERE 없는 DELETE 차단)를 파일 안에서 잠시 끄고 되돌립니다.
  - 일부 줄만 골라 Ctrl+Enter 로 실행할 때는 SCHEMAS 에서 ground_cafe 를 더블클릭(굵게)해 기본 스키마로 두세요.
  - 고립성 시연은 홈에서 같은 연결을 한 번 더 열어 연결 탭 2개로 합니다. (SELECT CONNECTION_ID(); 로 번호가 다른지 확인)

run_all.sh : 위 과정을 연습용 DB에서 한 번에 실행하고 결과를 results/ 에 저장합니다 (ground_cafe 를 삭제하고 다시 만듦).
results/   : 발표 자료의 실행 결과 원본 출력 (03 의 ⑩~⑫ 추가 통계 쿼리는 이후에 추가되어 이 출력에는 없습니다)

ACID 확인
  원자성  03 의 sp_place_bad_order() — 실패 이유(CHECK 위반)와 ROLLBACK 후 건수 확인
  일관성  04 의 제약조건 위반 거부, 03 ⑨ 의 정합성 검사(총액 = 항목 합계 = 결제 금액), 08 의 트리거 시험
  고립성  07 — 세션 A 의 미커밋 INSERT 가 세션 B 에는 보이지 않음 (03 직후 주문 4건 기준 A 5건, B 4건)
  지속성  07 — COMMIT 후 MySQL 을 재시작해도 건수 유지

통계 쿼리 (03)
  ⑤ 일별 매출  ⑥ 메뉴별 판매량  ⑦ 카테고리별 매출  ⑩ 기간별 매출  ⑪ 시간대별 주문 수  ⑫ 결제수단별 매출

관리자 통계 화면 (09)
  서버의 GET /api/admin/stats 가 실행하는 쿼리와 같습니다 (server/src/store/mysqlStore.js 의 STATS_SQL).
  화면의 "아메리카노 3개"는 Express 가 더한 값이 아니라 ② 메뉴별 판매량 쿼리의 SUM(i.quantity) 결과입니다.
  @from / @to 에 날짜를 넣으면 화면의 기간 선택과 같은 조건으로 조회합니다.

참고: 롤백된 주문도 AUTO_INCREMENT 번호를 소비하므로 주문번호가 건너뛸 수 있습니다 (중복은 없음).
