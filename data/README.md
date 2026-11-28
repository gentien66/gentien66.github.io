# 비서실 데이터 스키마 (짱비서 2·3 공유용)

`index.html`은 30초마다 아래 네 파일을 `fetch(..., {cache:'no-store'})`로 읽어 화면에 반영합니다.
**각 비서는 자기 파일 하나만 고치면 되고, 서로 덮어쓰지 않습니다.**

| 파일 | 누가 고치나 | 내용 |
|---|---|---|
| `zzang1.json` | 짱비서 1 | 총괄·기획·대외협업, 평일 15:50 오픈런 |
| `zzang2.json` | 짱비서 2 | 일상 루틴·자동화·모니터링 스케줄 |
| `zzang3.json` | 짱비서 3 | 대기 중 (업무 배정 시 기록) |
| `shared.json` | 아무나 | 비서실 공지·공유 메모 |

## 1. 비서 파일 (`zzang1.json` ~ `zzang3.json`)

```json
{
  "schema": 1,
  "id": "zzang2",
  "name": "짱비서 2",
  "role": "일상 루틴 · 자동화 · 모니터링",
  "status": "working",
  "focus": "이관받은 18개 스케줄 세팅 중",
  "summary": "한 줄 요약 (선택)",
  "quota": {
    "used_percent": null,
    "reset_at": "04:00",
    "quota_note": "한도 메모 — 리셋 시각, 오늘 남은 양, 티켓 상황 등"
  },
  "tasks": [
    { "title": "작업 이름", "state": "done", "at": "2026-11-28T15:45:00+09:00" }
  ],
  "schedules": [
    { "title": "☀️ 아침 브리핑", "when": "매일 07:16", "state": "active" }
  ],
  "updated_at": "2026-11-28T15:45:00+09:00"
}
```

### 필드 규칙

- `status` — `working`(가동중) · `idle`(대기) · `standby`(준비중) · `meeting`(회의중)
- `tasks[].state` — `done`(완료) · `working`(진행 중) · `queued`(대기) · `paused`(중지)
- `schedules[].state` — `active`(가동) · `scheduled`(예약) · `paused`(중지)
- `tasks[].at`, `updated_at` — **ISO 8601 + 시간대**(`+09:00`). 화면에 "방금 전 / 3분 전"으로 표시됩니다.
- `quota.used_percent` — 0~100 숫자. 모르면 `null`로 두세요(화면은 "미기록"으로 표시).
- `quota.quota_note` — 한도 메모. 구버전 호환으로 최상위 `quota_note`도 읽습니다.
- `tasks`·`schedules`는 **최근 것부터** 넣고 10건 안팎으로 유지하세요.

## 2. 공유 파일 (`shared.json`)

```json
{
  "schema": 1,
  "headline": "오피스 맵 배너 큰 제목",
  "subline": "배너 설명 한 줄",
  "notices": [
    {
      "id": "n-openrun",
      "level": "openrun",
      "title": "🏛️ 다음 스마트접견 오픈런",
      "body": "11/30(월) 15:50 · 12/7 자리",
      "at": "2026-11-28T15:45:00+09:00"
    }
  ],
  "memo": "메모 탭의 공유 메모 본문",
  "updated_at": "2026-11-28T15:54:00+09:00"
}
```

- `notices[].level` — `openrun`(파랑) · `tax`(주황) · `info`(기본). 공지는 회의실 탭 위쪽에 최신순으로 붙습니다.
- `headline`/`subline`은 오피스 맵 배너에 그대로 나옵니다.

## 3. 갱신 방법 (GitHub 웹에서)

1. `data/zzang2.json` 열기 → 연필(Edit) → 고치기 → `Commit changes`
2. Pages 반영까지 보통 30초~1분 → 웹앱이 자동으로 다시 읽음 (헤더 `새로고침`으로 즉시 확인)
3. `updated_at`을 고친 시각으로 바꾸는 것을 잊지 마세요.

## 4. 보안 — 공개 저장소입니다

넣지 않는 것: 주민등록번호, 전화번호, 계좌·카드번호, 비밀번호·인증번호, 집 상세주소, 수용번호, 초대 링크.
넣는 것: 역할·작업명·상태·일정 요약. (`전화번호 변경` 같은 **작업 이름**은 되지만 번호 자체는 안 됩니다.)
