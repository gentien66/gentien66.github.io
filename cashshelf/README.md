# CashShelf — 재고가 잡아먹는 현금

남는 장사인데 통장이 비는 이유를 계산하는 무료 도구입니다. 착지원가(관세·운임 포함), 안전재고와 발주점, EOQ와 **MOQ가 강제하는 주문량**, 재고회전·현금전환주기(DIO+DSO−DPO)를 한 화면에서 보여줍니다.

- 실행: [https://gentien66.github.io/cashshelf/](https://gentien66.github.io/cashshelf/)
- 유료 키트(CashShelf Kit, $39): [https://gentien.gumroad.com/l/cashshelf-kit](https://gentien.gumroad.com/l/cashshelf-kit)
- 허브: [https://gentien66.github.io/tools/](https://gentien66.github.io/tools/)

## 기본 예시가 내는 값

원가 $11.74 · 판매가 $34 · 하루 12개 · 리드타임 32일 · MOQ 1,000 → 재고자금 **$11,860**, 회전 **4.33회(84일)**, 현금주기 **68일**, MOQ 때문에 더 산 재고 **$1,174**(78일치).

## 계산 규칙

- 평균 재고 = 발주량/2 + 안전재고 + 리드타임 중 재고
- 안전재고 = z × √(리드타임 × σ²일수요 + 일수요² × σ²리드타임)
- 발주점 = 일수요 × 리드타임 + 안전재고
- EOQ = √(2 × 연수요 × 발주비용 ÷ (재고원가 × 보유비율))
- 현금전환주기 = 재고일수 + 정산지연 − 공급사 결제조건

단일 HTML, 의존성 0, 서버·계정·쿠키·분석 0. `file://`로 열어도 동작합니다.
