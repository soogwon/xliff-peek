# XLIFF Peek

[한국어](#한국어) · [English](#english)

## 한국어

XLIFF 1.2, 2.0, 2.1, 2.2의 원문과 번역문을 나란히 보고, Target을 편집해 XLIFF 사본으로 다운로드하는 무료 브라우저 도구입니다. **현재 개발 중**이며, CAT 도구나 저작 도구에서 내보낸 모든 파일의 재가져오기 호환성이 검증된 상태는 아닙니다.

### 실행

[XLIFF Peek](https://soogwon.github.io/xliff-peek/)에 접속하거나 브라우저에서 로컬 [index.html](index.html)을 여세요. 그런 다음 `.xlf` 또는 `.xliff` 파일을 선택하거나 드래그하세요. 별도 설치나 빌드가 필요 없으며, 파일은 브라우저 탭에서 처리됩니다.

상단의 **한국어 / English** 버튼으로 화면 언어를 바꿀 수 있습니다. 선택은 브라우저에 저장되며, 파일의 Target 언어와 편집 내용은 그대로 유지됩니다.

상단 오른쪽의 버전 목록을 누르면 [버전별 차이와 세그먼트 비교표](version-help.html)가 새 탭에서 열립니다.

### 이용 안내

XLIFF Peek은 무료입니다. 원본을 보관하고 다운로드한 사본을 사용하기 전에 확인하세요. 관련 법령이 허용하는 범위에서 개발자는 다운로드한 파일의 사용으로 발생한 손해에 대해 책임을 지지 않습니다.

### 주요 기능

- Target 셀을 클릭해 한 입력란에서 전체 번역문을 편집합니다. **Ctrl+Enter**를 누르면 변경 내용을 적용하고 현재 보기에 표시된 다음 편집 가능한 행으로 이동합니다. 번호 태그는 옮길 수 있으며, 저장 시 원래 XML 태그와 속성이 유지됩니다. 누락·중복된 표식이나 잘못 짝지어진 시작·끝 태그가 있으면 적용과 다운로드가 차단됩니다.
- 행 오른쪽 **…** 메뉴에서 해당 행의 Source를 Target에 복사하고, 메모를 확인·추가·삭제할 수 있습니다. 번역 단위 메모는 같은 단위의 행이 공유합니다. 2.2에서 세그먼트를 가리키는 메모는 해당 행에 표시되고, ID가 있는 세그먼트에 추가한 메모는 그 행을 가리키도록 저장됩니다.
- 스크롤 중에도 표 헤더와 하단 작업 바를 사용할 수 있습니다.
- 하단 작업 바에서 페이지당 10·25·50·100개 행을 선택하고 이전·다음 페이지로 이동할 수 있습니다. 기본값은 25개입니다. 페이지를 이동해도 편집 중인 Target은 유지되며, 다운로드에는 전체 파일의 편집 내용이 반영됩니다.
- 전체·번호·숨김 태그 보기, Source 또는 Target 검색, 전체·미번역·검토 필요·수정됨 필터와 건수를 제공합니다. 필터 버튼 위에 마우스를 올리면 집계 기준이 표시됩니다.
- ID를 클릭하면 전체 세그먼트 ID를 복사합니다. 미번역 행은 연한 파랑, 검토 필요 행은 연한 주황으로 표시됩니다.
- **검토 필요** 필터는 태그·플레이스홀더 문제, XLIFF 1.2의 **번역 검토 필요** 상태, XLIFF 2.2의 메시지 변형 조건·값 형식 문제를 표시합니다. 행에 검사 결과와 번역 상태 사유를 구분해 보여줍니다.
- 인라인 태그와 일부 플레이스홀더 형식의 누락·추가·중복을 표시합니다. 예를 들어 `{count}`, `%1$s`를 비교합니다.
- Target 언어를 선택하거나 직접 입력할 수 있습니다. 저장 시 1.2는 `target-language`, 2.x는 `trgLang`에 기록합니다.

**편집 내용은 현재 브라우저 탭에 임시로 유지됩니다.** 페이지를 닫거나 새로고침하기 전에 **저장 및 다운로드**로 사본을 받으세요.

### 번역 상태와 일괄 작업

각 행의 **번역 상태** 드롭다운에서 파일에 저장될 상태를 선택할 수 있습니다. 1.2는 `<target>`에, 2.x는 `<segment>`에 상태를 기록합니다. 1.2에서 **문장을 나누어 표시**를 켜면 같은 `<trans-unit>`에 속한 행은 상태를 공유합니다. 상태 코드와 검토 필터의 차이는 [번역 상태 도움말](translation-state-help.html)을 참고하세요.

- **전체 소스 복사하기**는 기존 Target을 덮어씁니다. 1.2에서는 실제로 내용이 바뀐 번역 단위만 **번역 필요**(`needs-translation`)로 바뀌고 기존 승인이 해제됩니다.
- **모두 번역 완료로 바꾸기**는 파일 전체를 `translated`로 설정합니다.
- **모두 승인으로 바꾸기**는 1.2에서 `signed-off`와 `approved="yes"`를, 2.0, 2.1, 2.2에서 `final`을 설정합니다.

일괄 상태 변경은 필터로 숨긴 행과 빈 Target에도 적용됩니다. 번역문 자체는 그대로입니다.

### 세그먼트 표시

- **XLIFF 1.2**의 **문장을 나누어 표시** 옵션은 기본으로 켜져 있습니다. 기존 `seg-source` 경계를 사용하고 같은 `mid`의 Source와 Target을 연결합니다. 옵션을 끄거나 파일에 사용할 수 있는 경계가 없으면 `trans-unit`별로 표시합니다.
- **XLIFF 2.0, 2.1, 2.2**는 파일에 정의된 `segment`와 `ignorable`을 각각 표시합니다.
- **XLIFF 2.2**의 복수형·서수·성·선택 메시지는 변형별 행과 선택 조건을 표시합니다. 조건과 값의 개수 및 형식을 확인하며, 언어별로 필요한 변형을 생성하거나 검사하는 기능은 제공하지 않습니다.

자세한 동작은 [문장을 나누어 표시 도움말](sentence-help.html)을 참고하세요. 실제 작업 파일은 다운로드 사본을 사용하는 CAT 도구에 다시 가져와 세그먼트와 인라인 태그를 확인한 뒤 사용하세요.

### 테스트 샘플

- [XLIFF 1.2](samples/sample-1.2.xlf)와 [XLIFF 2.0](samples/sample-2.0.xlf)으로 인라인 태그, 빈 Target, 메모와 번역 상태, 편집 및 다운로드를 확인할 수 있습니다.
- [문장 경계가 있는 1.2](samples/sample-1.2-segmented.xlf)로 3행과 1행 사이의 전환을 확인할 수 있습니다.
- [XLIFF 2.1](samples/sample-2.1.xlf)로 Target 편집 및 다운로드 후 버전, 인라인 태그와 속성, 메타데이터 모듈의 보존을 확인할 수 있습니다.
- [XLIFF 2.2 코어](samples/sample-2.2-core.xlf)로 공통 메모와 행별 메모, 인라인 태그, 빈 Target을 확인할 수 있습니다. 이 샘플은 OASIS 2.2 CS01 코어 스키마 검증을 통과합니다.
- [XLIFF 2.2 복수형](samples/sample-2.2.xlf)은 복수형 변형의 표시와 편집을 테스트합니다. 2.2 명세에서 허용하는 `<segment>`의 `pgs:case`가 배포된 CS01 코어 스키마에서 거부되는 [OASIS의 알려진 문제](https://github.com/oasis-tcs/xliff-xliff/issues/6)가 있습니다.
- [QA 샘플](samples/sample-qa.xlf)로 미번역, 태그·플레이스홀더 누락 및 중복 검사를 확인할 수 있습니다. 이 샘플은 1.2 strict 스키마를 통과하며, 원문과 번역문 간 차이는 앱의 QA 동작을 검증하기 위해 넣었습니다.

---

## English

XLIFF Peek is a free browser tool for comparing source and target text side by side, editing translations, and downloading a copy of an XLIFF 1.2, 2.0, 2.1, or 2.2 file. **Under development.** We have yet to verify that every file exported by a CAT or authoring tool can be imported back into it.

### Getting started

[Open XLIFF Peek](https://soogwon.github.io/xliff-peek/) or open `index.html` locally in a browser. Select a `.xlf` or `.xliff` file or drop it onto the page. Files stay in your browser tab. No installation or build is required.

Use **한국어 / English** in the header to switch the interface language. Your browser remembers the selection. Switching languages preserves your edits and the file’s target language.

Click the version list in the upper right to open the [version and segmentation comparison](version-help.html) in a new tab.

### Usage notice

XLIFF Peek is free to use. Keep the original and check the downloaded copy before using it. To the extent permitted by applicable law, the developer accepts no liability for losses arising from the use of downloaded files.

### Features

- Click a Target cell to edit the entire translation in one field. **Ctrl+Enter** applies your changes and moves to the next editable row in the current view. You can move numbered tags. Saving preserves the original XML tags and attributes. Missing or duplicate markers and mismatched tag pairs block both applying changes and downloading.
- Use the **…** menu on the right to copy Source to Target or view, add, and delete notes. Rows in a translation unit share its notes. In 2.2, notes that reference a segment appear on that row. New notes on segments with IDs are saved with a reference to that segment.
- The table header and bottom action bar stay visible as you scroll.
- Use the bottom bar to move between pages or show 10, 25 (default), 50, or 100 rows per page. Switching pages preserves in-progress edits. Downloads include edits across all pages.
- Show full tags, numbered tags, or no tags. Search Source or Target and filter by All, Untranslated, Needs review, or Modified. Hover over a filter to see how its count is calculated.
- Click an ID to copy the full segment ID. Light blue marks untranslated rows and light orange marks rows that need review.
- **Needs review** includes tag and placeholder issues, the XLIFF 1.2 **Needs translation review** state, and invalid variant conditions or value formats in XLIFF 2.2. Each row lists validation findings separately from translation state information.
- The editor flags missing, extra, or duplicate inline tags and supported placeholders such as `{count}` and `%1$s`.
- Select a target language or enter one manually. The editor saves it as `target-language` in 1.2 and `trgLang` in 2.x.

**Edits are temporary and stay in this tab.** Click **Save and download** before closing or reloading the page.

### Translation states and bulk actions

Use each row’s **Translation state** menu to set the state saved on `<target>` in 1.2 or `<segment>` in 2.x. In 1.2, when sentence splitting is on, rows in the same `<trans-unit>` share a state. See the [translation state guide](translation-state-help.html) for how state codes differ from the review filter.

- **Copy all sources** overwrites existing targets. In 1.2, only units whose content changes are reset to `needs-translation` and lose their approval.
- **Mark all as translated** sets the entire file to `translated`.
- **Approve all** sets `signed-off` and `approved="yes"` in 1.2 and `final` in 2.0, 2.1, and 2.2.

Bulk state changes include filtered-out rows and empty targets. They leave the translation text unchanged.

### Segment display

- **XLIFF 1.2** uses sentence splitting by default. The editor follows existing `seg-source` boundaries and pairs source and target segments by `mid`. If splitting is off or no usable boundaries exist, each `trans-unit` gets one row.
- **XLIFF 2.0, 2.1, and 2.2** show each `segment` and `ignorable` in a separate row.
- **XLIFF 2.2** shows a row and its selection conditions for each plural, ordinal, gender, or select variant. The editor checks the number and format of conditions and values. It does not generate or check which variants a language requires.

See the [sentence splitting guide](sentence-help.html). Before using a downloaded copy in a project, import it back into your CAT tool and check the segments and inline tags.

### Sample files

- Use [XLIFF 1.2](samples/sample-1.2.xlf) and [XLIFF 2.0](samples/sample-2.0.xlf) to test inline tags, empty targets, notes, translation states, editing, and downloads.
- Use [segmented 1.2](samples/sample-1.2-segmented.xlf) to switch between three rows and one.
- Edit and download [XLIFF 2.1](samples/sample-2.1.xlf) to check that the version, inline tags and attributes, and metadata module are preserved.
- [XLIFF 2.2 core](samples/sample-2.2-core.xlf) covers shared and row-specific notes, inline tags, and empty targets. It passes validation against the OASIS 2.2 CS01 core schema.
- [XLIFF 2.2 plurals](samples/sample-2.2.xlf) tests viewing and editing plural variants. The 2.2 specification permits `pgs:case` on `<segment>`, but the published CS01 core schema rejects it. See the [OASIS issue](https://github.com/oasis-tcs/xliff-xliff/issues/6).
- The [QA sample](samples/sample-qa.xlf) tests untranslated text and missing or duplicate tags and placeholders. It passes the 1.2 strict schema. Differences between source and target are intentional.
