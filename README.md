# 장근서 비서실

비서 오피스 대시보드 웹앱입니다. 단일 `index.html`(HTML + CSS + JavaScript)로 동작하며 GitHub Pages로 배포됩니다.

- 🗺️ 오피스 맵 · 💬 회의실 · 📋 작업실 · 📊 비서현황 · ⚡ AI한도 · 📝 메모
- **📋 작업실 맨 위 「진행 중인 프로젝트」**: `data/shared.json`의 `projects`를 읽어 프로젝트별 담당·진행 상태를 보여 줍니다. 여러 비서가 나눠 맡는 일(예: 접견 5대 분산 오픈런)은 담당별 **정각 클릭 시각과 맡는 시간대**까지 표로 나옵니다.
- **법무부 스마트·화상접견 5대 분산 전략 문서**: [`docs/visitation-strategy.md`](docs/visitation-strategy.md)
- **짱비서 1·2·3 실시간 자동 동기화**: 페이지를 열면 `data/zzang1.json` · `data/zzang2.json` · `data/zzang3.json` · `data/shared.json`을 읽어 6개 탭에 반영합니다. 30초 자동 갱신(켜고 끌 수 있음) + 상단 `새로고침`.
- 대장님 개인 메모·회의실·내 작업은 브라우저 localStorage에만 저장됩니다.
- 백업: 메모 → 데이터 관리 → JSON 백업 / 복원

## 데이터 고치기

각 비서는 자기 JSON 하나만 고칩니다. 필드 구조는 [`data/README.md`](data/README.md)를 보세요.

| 파일 | 담당 |
|---|---|
| `data/zzang1.json` | 짱비서 1 — 총괄·기획·대외협업, 평일 15:50 오픈런 |
| `data/zzang2.json` | 짱비서 2 — 일상 루틴·자동화·모니터링 |
| `data/zzang3.json` | 짱비서 3 — 대기 |
| `data/shared.json` | 비서실 공지·공유 메모·진행 중인 프로젝트(`projects`) |

> ⚠️ 공개 저장소입니다. 주민등록번호·전화번호·계좌/카드번호·비밀번호·상세주소·수용번호는 넣지 마세요.
