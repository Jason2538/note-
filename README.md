# Notes+ S9 (Galaxy Tab S9+ S펜 최적화 디지털 필기 & PDF 학습 앱)

## 주요 기능
- **S펜 정밀 필기 엔진**: `PointerEvent` 기반 팜 리젝션, 필압(만년필), 기울기(연필), `multiply` 형광펜(0.4초 직선 보정), Hold-to-Shape(0.5초 도형 자동 보정), 3종 지우개, 올가미(이동/크기/회전/색상/복사/추출/AI 질문), S펜 사이드 버튼 지원
- **오프라인 영구 저장**: `IndexedDB(Dexie.js)` 기반 폴더·노트·대용량 PDF·음성 녹음 로컬 저장 + `.zip`/`.json` 백업/복원
- **12.4인치 스플릿 뷰 & 학습 위젯**: 좌측 PDF + 우측 요약 노트 동시 필기, 플로팅 공학용 계산기, 뽀모도로 타이머, 음성 녹음·필기 동기화
- **Notes+ AI 어시스턴트**: Google Gemini API Key 연동 요약, 개념 노트 삽입, 암기 플래시카드, 실전 퀴즈 5문제
- **Android APK 자동 빌드**: Capacitor + GitHub Actions(`.github/workflows/build-apk.yml`)

## GitHub Actions로 `.apk` 자동 빌드 및 갤럭시 탭 S9+ 설치 방법
1. GitHub에 새 저장소(Repository)를 만들고 이 프로젝트 폴더의 모든 파일(숨김 폴더 `.github/` 포함)을 업로드(Push)합니다.
2. GitHub 저장소 상단 **Actions** 탭 → **Build Android Debug APK** 워크플로우가 자동 실행됩니다.
3. 빌드가 완료(초록색 체크)되면 **Artifacts** 섹션에서 `NotesPlus-S9-Debug-APK`를 다운로드하고 압축을 풀어 `app-debug.apk`를 확인합니다.
4. `app-debug.apk`를 갤럭시 탭 S9+로 전송한 뒤 **내 파일** 앱에서 실행하여 **"출처를 알 수 없는 앱 설치"**를 허용하고 설치합니다.
