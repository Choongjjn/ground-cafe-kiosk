# 다음 단계 API 및 MySQL 연동 계획 (현재 **미구현**)

현재 버전은 Frontend 단독 프로그램입니다. 이 문서는 이후 11월 9일/23일 발표에서 서버·DB를 연결할 때 참고하는 API 인터페이스 초안입니다.

| 역할 | 예정 HTTP API | 참고 |
|---|---|---|
| 카테고리 | `GET /api/categories`, `POST/PATCH/DELETE /api/admin/categories/:id` | CATEGORY |
| 메뉴 목록 | `GET /api/menus?category=...` | MENU |
| 관리자 메뉴 | `POST /api/admin/menus`, `PATCH/DELETE /api/admin/menus/:id` | 서버 재검증 |
| 주문 생성 | `POST /api/orders` | 서버에서 실제 가격 재계산 / INSERT 트랜잭션 |
| 주문 조회 | `GET /api/orders/:id` | 접근 제어 필요 |
| 관리자 주문 | `GET /api/admin/orders`, `PATCH /api/admin/orders/:id/status` | 인증 필요 |
| 통계 | `GET /api/admin/stats?from=...&to=...` | JOIN, GROUP BY, SUM, COUNT (MySQL이 집계, db/09_admin_stats_queries.sql) |
| 상단 카드 | `GET /api/admin/dashboard` | COUNT, SUM(CASE ...) |

## 예상 DB 테이블

- `CATEGORY(category_id, category_name)`
- `MENU(menu_id, category_id, menu_name, price, description, image, available, ...)`
- `ORDERS(order_id, order_time, total_price, order_status, order_mode, ...)`
- `ORDER_ITEM(order_item_id, order_id, menu_id, quantity, unit_price, ...)`
- `PAYMENT(payment_id, order_id, payment_method, payment_amount, payment_time, payment_status)`

**주의:** 현재 자바스크립트가 `localStorage`에 직접 기록하는 것을 유지한 채 클라이언트에서 MySQL로 연결하면 안 됩니다. 반드시 서버 API를 경유해야 합니다. 서버는 `POST /api/orders` 요청을 검증하고, 메뉴/옵션 가격을 다시 계산하고, 주문/주문상세를 **하나의 트랜잭션**으로 처리해야 합니다. 오류 시 `ROLLBACK`, 성공 시 `COMMIT` 합니다. 실제 카드 결제 연동은 별도 인증/보안/결제 계약이 필요한 향후 작업입니다.
