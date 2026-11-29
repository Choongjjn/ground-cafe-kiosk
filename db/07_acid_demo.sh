#!/usr/bin/env bash
# 고립성·지속성 시연 (원자성은 03, 일관성은 04 와 03 ⑨ 에서 확인)
# 사용: 03 을 실행한 직후(주문 4건 상태)에  bash 07_acid_demo.sh
#       MySQL 재시작 명령은 환경에 맞게 RESTART_CMD 로 지정 (예: RESTART_CMD="sudo systemctl restart mysql")
M="mysql --default-character-set=utf8mb4 -N ground_cafe"
echo "처음 ORDERS 건수:      $($M -e 'SELECT COUNT(*) FROM ORDERS')"
echo "[고립성] 세션 A가 커밋하지 않은 주문을 INSERT 하고 4초 동안 열어 둡니다."
( $M -e "START TRANSACTION; INSERT INTO ORDERS(order_time,order_mode,total_price) VALUES('2026-11-23 13:00:00','매장',4000);
         SELECT CONCAT('세션 A(미커밋)가 보는 건수: ', COUNT(*)) FROM ORDERS; SELECT SLEEP(4); ROLLBACK;" | grep -v '^0$' ) &
sleep 2
echo "세션 B(다른 세션)가 보는 건수: $($M -e 'SELECT COUNT(*) FROM ORDERS')"
wait
echo "ROLLBACK 후 건수:      $($M -e 'SELECT COUNT(*) FROM ORDERS')"
echo "[지속성] 주문 1건을 COMMIT 한 뒤 MySQL 을 재시작합니다."
$M -e "START TRANSACTION; INSERT INTO ORDERS(order_time,order_mode,total_price) VALUES('2026-11-23 13:00:00','매장',4000); COMMIT;"
echo "COMMIT 직후 건수:      $($M -e 'SELECT COUNT(*) FROM ORDERS')"
if [ -n "$RESTART_CMD" ]; then eval "$RESTART_CMD"; sleep 5; else echo "(RESTART_CMD 가 없어 재시작은 직접 하세요)"; fi
echo "재시작 후 건수:        $($M -e 'SELECT COUNT(*) FROM ORDERS')"
