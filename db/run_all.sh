#!/usr/bin/env bash
# 전체 실행·검증 스크립트 (연습용 DB 전용: 00_reset 으로 ground_cafe 를 삭제하고 다시 만든다)
# 사용: RESTART_CMD="sudo systemctl restart mysql" bash run_all.sh      결과는 results/ 에 저장
cd "$(dirname "$0")"; mkdir -p results
M="mysql --default-character-set=utf8mb4"
$M -e "DROP USER IF EXISTS 'gc_app'@'localhost'; DROP USER IF EXISTS 'gc_report'@'localhost';"   # (연습용 환경에서만) 이전 시험 계정 제거
$M < 00_reset_DANGER.sql && $M < 01_schema.sql && $M < 02_seed.sql
$M -t ground_cafe -e "SHOW TABLES; SELECT COUNT(*) AS menus FROM MENU; SELECT COUNT(*) AS categories FROM CATEGORY;" > results/01_schema_seed.txt 2>&1
$M -t < 03_transaction_and_queries.sql > results/03_transaction_and_queries.txt 2>&1
$M -t < 05_views_and_trigger.sql > results/05_views_and_trigger.txt 2>&1
$M < 06_accounts.sql
{
 echo "== 트리거: 2026-11-22 10:05 주문 (현재 조리중) =="
 echo "-- 조리중 -> 전달완료 (건너뛰기)";  $M ground_cafe -e "UPDATE ORDERS SET order_status='전달완료' WHERE order_time='2026-11-22 10:05:00';" 2>&1
 echo "-- 조리중 -> 조리완료 (정상)";      $M -t ground_cafe -e "UPDATE ORDERS SET order_status='조리완료' WHERE order_time='2026-11-22 10:05:00'; SELECT order_id, order_status FROM ORDERS WHERE order_time='2026-11-22 10:05:00';" 2>&1
 echo "-- 조리중(11:20 주문) -> 주문취소 (조리 시작 후 취소)"; $M ground_cafe -e "UPDATE ORDERS SET order_status='주문취소' WHERE order_time='2026-11-22 11:20:00';" 2>&1
 echo; echo "== 권한 =="
 echo "-- gc_report: 통계 뷰 조회";  mysql --default-character-set=utf8mb4 -t -ugc_report -pCHANGE_ME_report_pw ground_cafe -e "SELECT * FROM v_daily_sales;" 2>&1 | grep -v Warning
 echo "-- gc_report: INSERT";       mysql --default-character-set=utf8mb4 -ugc_report -pCHANGE_ME_report_pw ground_cafe -e "INSERT INTO CATEGORY(category_name) VALUES('x');" 2>&1 | grep -v Warning
 echo "-- gc_report: SELECT ORDERS"; mysql --default-character-set=utf8mb4 -ugc_report -pCHANGE_ME_report_pw ground_cafe -e "SELECT * FROM ORDERS;" 2>&1 | grep -v Warning
 echo "-- gc_app: DROP TABLE";      mysql --default-character-set=utf8mb4 -ugc_app -pCHANGE_ME_app_pw ground_cafe -e "DROP TABLE PAYMENT;" 2>&1 | grep -v Warning
 echo "-- gc_app: SELECT COUNT(*)"; mysql --default-character-set=utf8mb4 -t -ugc_app -pCHANGE_ME_app_pw ground_cafe -e "SELECT COUNT(*) AS orders FROM ORDERS;" 2>&1 | grep -v Warning
} > results/05_trigger_and_privileges.txt 2>&1
bash 07_acid_demo.sh > results/07_acid_demo.txt 2>&1
$M --force -t < 04_constraint_tests.sql > results/04_constraint_tests.txt 2>&1
$M -t < 99_cleanup_demo.sql > results/99_cleanup.txt 2>&1
echo done
