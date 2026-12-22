-- ---------------------------------------------------------
-- payment (결제)
-- 토스페이먼츠 결제 한 건. 예매 하나에 여러 건이 생길 수 있다
-- (결제창을 열 때마다 READY 한 건, 그중 승인된 것만 DONE)
--   READY    : 서버가 주문번호(order_id)와 금액을 정함. 아직 돈은 안 나감
--   DONE     : 토스 승인 API 성공. payment_key, approved_at 저장
--   CANCELED : 예매 취소로 토스 결제 취소(환불) 성공
-- 실행 전 확인: reservation 테이블이 있어야 한다 (FK)
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS payment (
    payment_id     BIGINT       NOT NULL AUTO_INCREMENT,
    reservation_id BIGINT       NOT NULL,
    order_id       VARCHAR(64)  NOT NULL COMMENT '주문 번호 (서버 발급, 토스 규칙 10~64자)',
    payment_key    VARCHAR(200) NULL     COMMENT '토스 결제 키 (승인 후 저장)',
    amount         INT          NOT NULL COMMENT '원',
    status         VARCHAR(10)  NOT NULL COMMENT 'READY, DONE, CANCELED',
    requested_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '결제 준비 시각',
    approved_at    DATETIME     NULL     COMMENT '승인 시각',
    canceled_at    DATETIME     NULL     COMMENT '취소(환불) 시각',
    PRIMARY KEY (payment_id),
    CONSTRAINT uk_payment_order_id UNIQUE (order_id),
    CONSTRAINT fk_payment_reservation FOREIGN KEY (reservation_id) REFERENCES reservation (reservation_id),
    CONSTRAINT ck_payment_status CHECK (status IN ('READY', 'DONE', 'CANCELED'))
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COMMENT = '결제';
