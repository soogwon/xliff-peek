const fileInput = document.querySelector('#fileInput');
const sentenceView = document.querySelector('#sentenceView');
const viewerSentenceView = document.querySelector('#viewerSentenceView');
const viewerSentenceHint = document.querySelector('#viewerSentenceHint');
const dropZone = document.querySelector('#dropZone');
const uploadView = document.querySelector('#uploadView');
const viewer = document.querySelector('#viewer');
const errorMessage = document.querySelector('#errorMessage');
const segmentList = document.querySelector('#segmentList');
const clipboardStatus = document.querySelector('#clipboardStatus');
let clipboardStatusTimer;
const emptyState = document.querySelector('#emptyState');
const searchInput = document.querySelector('#searchInput');
const columnFilter = document.querySelector('#columnFilter');
const searchButtons = [...document.querySelectorAll('.column-search')];
const statusButtons = [...document.querySelectorAll('.status-filters button')];
let statusFilter = 'all';
const pageSizeInput = document.querySelector('#pageSize');
const previousPage = document.querySelector('#previousPage');
const nextPage = document.querySelector('#nextPage');
const pageInfo = document.querySelector('#pageInfo');
let pageIndex = 0;
const tagView = document.querySelector('#tagView');
const targetLanguageInput = document.querySelector('#targetLanguage');
const targetEdits = new Map();
const atomicInlineTags = new Set(['bpt', 'ept', 'ph', 'it', 'x', 'bx', 'ex', 'sc', 'ec', 'sm', 'em']);
const statesV12 = {
  '': '미지정', new: '신규', 'needs-translation': '번역 필요', translated: '번역 완료',
  'needs-review-translation': '번역 검토 필요', 'needs-adaptation': '비텍스트 조정 필요',
  'needs-l10n': '현지화 필요', 'needs-review-adaptation': '비텍스트 검토 필요',
  'needs-review-l10n': '현지화 검토 필요', 'signed-off': '승인 완료', final: '최종',
};
const statesV20 = { initial: '초기', translated: '번역 완료', reviewed: '검토 완료', final: '최종' };

let segments = [];
let currentFile;
let activeSearchButton;

fileInput.addEventListener('change', () => fileInput.files[0] && loadFile(fileInput.files[0]));
document.querySelector('#homeLink').addEventListener('click', (event) => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  resetViewer();
  window.scrollTo(0, 0);
});
document.querySelector('#backButton').addEventListener('click', resetViewer);
document.querySelector('#openAnotherButton').addEventListener('click', () => fileInput.click());
sentenceView.addEventListener('change', () => {
  viewerSentenceView.checked = sentenceView.checked;
});
viewerSentenceView.addEventListener('change', () => {
  if (currentFile?.version.startsWith('1.') && !commitTargetEdits()) {
    viewerSentenceView.checked = sentenceView.checked;
    return;
  }
  sentenceView.checked = viewerSentenceView.checked;
  if (!currentFile?.version.startsWith('1.')) return;
  segments = parseV12(currentFile.xml, sentenceView.checked).segments;
  pageIndex = 0;
  renderSegments();
});
document.querySelector('#saveButton').addEventListener('click', downloadXliff);
document.querySelector('#bottomSaveButton').addEventListener('click', downloadXliff);
document.querySelector('#bottomCopyAllButton').addEventListener('click', copyAllSegments);
document.querySelector('#hintCopyAllButton').addEventListener('click', copyAllSegments);
document.querySelector('#markAllTranslatedButton').addEventListener('click', () => setAllTranslationStates(false));
document.querySelector('#approveAllButton').addEventListener('click', () => setAllTranslationStates(true));
document.querySelector('#targetLanguageForm').addEventListener('submit', (event) => {
  event.preventDefault();
  applyTargetLanguage();
});
targetLanguageInput.addEventListener('input', () => targetLanguageInput.setCustomValidity(''));
function copyAllSegments() {
  if (!currentFile) return;
  const isV12 = currentFile.version.startsWith('1.');
  const statusNotice = isV12 ? uiText(' 내용이 바뀐 번역 단위는 번역 필요로 설정하고 기존 승인을 해제합니다.') : '';
  if (!window.confirm(uiText(`전체 ${segments.length}개 세그먼트의 Source를 Target에 복사할까요? 기존 번역을 덮어씁니다.${statusNotice}`, `Copy source text to all ${segments.length} targets? This overwrites existing translations.${statusNotice}`))) return;
  for (const segment of segments) {
    if (!copySegment(segment) || !isV12) continue;
    const unit = segment.parent || segment.sourceElement.parentElement;
    directChild(unit, 'target').setAttribute('state', 'needs-translation');
    if (unit.getAttribute('approved') === 'yes') unit.setAttribute('approved', 'no');
  }
  renderSegments();
}

function setAllTranslationStates(approve) {
  if (!currentFile) return;
  const isV12 = currentFile.version.startsWith('1.');
  const parents = new Set(segments.map((segment) => segment.parent || segment.sourceElement?.parentElement)
    .filter((parent) => parent && (isV12 ? directChild(parent, 'source') : parent.localName === 'segment')));
  if (!parents.size) return;
  const scope = isV12 ? uiText('번역 단위') : uiText('세그먼트');
  const state = approve ? (isV12 ? 'signed-off' : 'final') : 'translated';
  const label = uiText((isV12 ? statesV12 : statesV20)[state]);
  if (!window.confirm(uiText(`파일의 ${parents.size}개 ${scope} 상태를 모두 ${label}(으)로 바꿀까요? 빈 번역문도 상태 변경 대상입니다.`, `Set all ${parents.size} ${scope} to “${label}”? This includes empty targets.`))) return;
  for (const parent of parents) {
    const stateElement = isV12 ? ensureTarget(parent) : parent;
    stateElement.setAttribute('state', state);
    if (approve && isV12) parent.setAttribute('approved', 'yes');
  }
  renderSegments();
}
function showPage(index) {
  pageIndex = index;
  renderSegments();
  segmentList.closest('.table-shell').scrollIntoView({ block: 'start' });
}

pageSizeInput.addEventListener('change', () => showPage(0));
previousPage.addEventListener('click', () => showPage(pageIndex - 1));
nextPage.addEventListener('click', () => showPage(pageIndex + 1));
searchInput.addEventListener('input', () => {
  pageIndex = 0;
  renderSegments();
});
for (const button of statusButtons) {
  button.addEventListener('click', () => {
    statusFilter = button.dataset.status;
    pageIndex = 0;
    renderSegments();
  });
}
for (const button of searchButtons) {
  button.addEventListener('click', () => {
    setSearchButton(button);
    searchInput.focus();
  });
}
document.querySelector('#cancelSearch').addEventListener('click', cancelSearch);
columnFilter.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    event.preventDefault();
    cancelSearch();
  }
});
tagView.addEventListener('change', () => renderSegments());

['dragenter', 'dragover'].forEach((eventName) => {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.add('dragging');
  });
});

['dragleave', 'drop'].forEach((eventName) => {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.remove('dragging');
  });
});

dropZone.addEventListener('drop', (event) => {
  const file = event.dataTransfer.files[0];
  if (file) loadFile(file);
});

function updateSentenceHint() {
  viewerSentenceHint.textContent = viewerSentenceView.disabled
    ? uiText('이 버전은 파일에 정의된 세그먼트대로 표시합니다.')
    : uiText('1.2 파일에 기록된 세그먼트 경계를 사용합니다.');
}

async function loadFile(file) {
  showError();

  if (!/\.(xlf|xliff)$/i.test(file.name)) {
    showError(() => uiText('XLIFF 파일(.xlf, .xliff)을 선택해주세요.'));
    return;
  }

  try {
    const xmlText = await file.text();
    const parsed = parseXliff(xmlText, sentenceView.checked);
    segments = parsed.segments;
    targetEdits.clear();
    currentFile = { xml: parsed.xml, name: file.name, version: parsed.version, size: file.size, originalTargets: new WeakMap() };
    viewerSentenceView.checked = sentenceView.checked;
    viewerSentenceView.disabled = !parsed.version.startsWith('1.');
    updateSentenceHint();

    document.querySelector('#fileName').textContent = file.name;
    targetLanguageInput.setCustomValidity('');
    const languages = getFileLanguages();
    targetLanguageInput.value = languages.mixedTargets ? '' : languages.target;
    updateFileMeta();
    setSearchButton(undefined);
    statusFilter = 'all';
    pageIndex = 0;
    uploadView.classList.add('hidden');
    viewer.classList.remove('hidden');
    renderSegments();
  } catch (error) {
    showError(error.localizedMessage || (() => error.message || uiText('파일을 읽는 중 오류가 발생했습니다.')));
  }
}

function parseXliff(xmlText, splitV12) {
  const xml = new DOMParser().parseFromString(xmlText, 'application/xml');
  const parserError = xml.querySelector('parsererror');
  if (parserError) throw new FileMessage(() => uiText('올바른 XML 형식이 아닙니다. 파일 내용을 확인해주세요.'));

  const root = xml.documentElement;
  if (root.localName !== 'xliff') throw new FileMessage(() => uiText('XLIFF 문서가 아닙니다. <xliff> 루트 요소를 찾을 수 없습니다.'));

  const version = root.getAttribute('version') || '';
  let result;

  if (version.startsWith('1.')) result = parseV12(xml, splitV12);
  else if (version.startsWith('2.')) result = parseV20(xml);
  else throw new FileMessage(() => uiText(`지원하지 않는 XLIFF 버전입니다: ${version || uiText('알 수 없음')}`, `Unsupported XLIFF version: ${version || uiText('알 수 없음')}`));

  if (!result.segments.length) throw new FileMessage(() => uiText('파일에서 번역 세그먼트를 찾지 못했습니다.'));
  return { xml, version, ...result };
}

function parseV12(xml, splitSentences) {
  const file = byLocalName(xml, 'file')[0];
  const sourceLanguage = file?.getAttribute('source-language');
  const targetLanguage = file?.getAttribute('target-language');
  const units = byLocalName(xml, 'trans-unit');
  const parsedSegments = units.flatMap((unit, index) => {
    const id = unit.getAttribute('id') || String(index + 1);
    const sourceMarkers = segmentedMarkers(directChild(unit, 'seg-source'));
    const target = directChild(unit, 'target');
    const targetMarkers = segmentedMarkers(target);
    const sourceIds = new Set(sourceMarkers.map((marker) => marker.getAttribute('mid')));
    const targetIds = new Set(targetMarkers.map((marker) => marker.getAttribute('mid')));
    const canPair = sourceIds.size === sourceMarkers.length && targetIds.size === targetMarkers.length &&
      [...targetIds].every((mid) => sourceIds.has(mid));
    if (!splitSentences || !sourceMarkers.length || !canPair || (!targetMarkers.length && elementContent(target).trim())) {
      return [{ id, parent: unit, ...segmentContent(unit) }];
    }

    return sourceMarkers.map((source) => {
      const mid = source.getAttribute('mid');
      return {
        id: `${id}.${mid}`,
        parent: unit,
        ...segmentContent(unit, source, targetMarkers.find((marker) => marker.getAttribute('mid') === mid) || null),
      };
    });
  });

  return { segments: parsedSegments, languageInfo: formatLanguages(sourceLanguage, targetLanguage) };
}

function segmentedMarkers(element) {
  if (!element) return [];
  return [...element.getElementsByTagNameNS(element.namespaceURI, 'mrk')]
    .filter((marker) => marker.getAttribute('mtype') === 'seg' && marker.getAttribute('mid'));
}

function parseV20(xml) {
  const root = xml.documentElement;
  const sourceLanguage = root.getAttribute('srcLang');
  const targetLanguage = root.getAttribute('trgLang');
  const parsedSegments = [];

  const isV22 = root.getAttribute('version') === '2.2';
  const units = isV22 ? [...root.getElementsByTagNameNS(root.namespaceURI, 'unit')] : byLocalName(xml, 'unit');
  units.forEach((unit, unitIndex) => {
    const unitId = unit.getAttribute('id') || String(unitIndex + 1);
    // segment와 ignorable이 섞인 문서에서도 원래 문서 순서를 유지한다.
    const parts = isV22 ? unit.children : unit.getElementsByTagName('*');
    const uniqueParts = [...parts].filter((element) =>
      (!isV22 || element.namespaceURI === root.namespaceURI) &&
      (element.localName === 'segment' || element.localName === 'ignorable')
    );

    if (!uniqueParts.length) {
      const source = directChild(unit, 'source');
      if (source) parsedSegments.push({ id: unitId, parent: unit, unit, ...segmentContent(unit) });
      return;
    }

    uniqueParts.forEach((part, partIndex) => {
      const partId = part.getAttribute('id');
      parsedSegments.push({
        id: partId ? `${unitId}.${partId}` : (uniqueParts.length > 1 ? `${unitId}.${partIndex + 1}` : unitId),
        parent: part,
        unit,
        ...segmentContent(part),
      });
    });
  });

  return { segments: parsedSegments, languageInfo: formatLanguages(sourceLanguage, targetLanguage) };
}

function byLocalName(root, name) {
  return [...root.getElementsByTagNameNS('*', name)];
}

function directChild(parent, name) {
  return parent ? [...parent.children].find((child) =>
    child.localName === name && child.namespaceURI === parent.namespaceURI
  ) || null : null;
}

const pgsNamespace = 'urn:oasis:names:tc:xliff:pgs:1.0';

function messageVariant(segment) {
  if (currentFile.version !== '2.2' || segment.parent.localName !== 'segment') return null;
  const selector = segment.unit.getAttributeNS(pgsNamespace, 'switch');
  const variant = segment.parent.getAttributeNS(pgsNamespace, 'case');
  if (selector === null && variant === null) return null;
  const variables = selector?.trim().match(/\S+/g) || [];
  const values = variant?.trim().match(/\S+/g) || [];
  const valid = variables.length > 0 && variables.length === values.length &&
    variables.every((variable, index) => {
      const match = /^(plural|ordinal|gender|select):\S+$/.exec(variable);
      if (!match) return false;
      return !['plural', 'ordinal'].includes(match[1]) ||
        /^(?:-?\d+(?:\.\d+)?|zero|one|two|few|many|other)$/.test(values[index]);
    });
  return { selector, variant, valid };
}

function elementContent(element) {
  if (!element) return '';
  return [...element.childNodes].map((node) => {
    if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) return node.nodeValue;
    return new XMLSerializer().serializeToString(node).replace(/ xmlns(:\w+)?="[^"]*"/g, '');
  }).join('');
}

function segmentContent(parent, source = directChild(parent, 'source'), target = directChild(parent, 'target')) {
  const numbers = new Map();
  return {
    sourceElement: source,
    source: elementContent(source),
    target: elementContent(target),
    sourceParts: tagParts(source, numbers),
    targetParts: tagParts(target, numbers),
  };
}

function tagParts(element, numbers) {
  const parts = [];
  // These inline elements store code payload rather than visible text.
  const starts = new Set(['bpt', 'bx', 'sc', 'sm']);
  const ends = new Set(['ept', 'ex', 'ec', 'em']);
  const occurrences = new Map();

  function visit(parent) {
    for (const node of parent.childNodes) {
      if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) {
        parts.push({ text: node.nodeValue });
      }
      if (node.nodeType !== Node.ELEMENT_NODE) continue;

      const name = node.localName;
      const id = node.getAttribute('id');
      const reference = node.getAttribute('startRef') || node.getAttribute('rid');
      const family = { ept: 'bpt', ex: 'bx', ec: 'sc', em: 'sm' }[name] || name;
      let key = reference || id;
      if (!key) {
        const occurrence = (occurrences.get(name) || 0) + 1;
        occurrences.set(name, occurrence);
        key = `#${occurrence}`;
      }
      key = `${family}:${key}`;
      if (!numbers.has(key)) numbers.set(key, numbers.size + 1);
      const number = numbers.get(key);

      if (atomicInlineTags.has(name) || !node.hasChildNodes()) {
        parts.push({ number, edge: starts.has(name) ? 'start' : ends.has(name) ? 'end' : 'single' });
        continue;
      }
      parts.push({ number, edge: 'start' });
      visit(node);
      parts.push({ number, edge: 'end' });
    }
  }

  if (element) visit(element);
  return parts;
}

function translationStatus(segment) {
  const parent = segment.parent || segment.sourceElement?.parentElement;
  const reviewByState = currentFile.version.startsWith('1.') &&
    directChild(parent, 'target')?.getAttribute('state') === 'needs-review-translation';
  const plainText = (parts) => parts.map((part) => part.text || '').join('');
  const variant = messageVariant(segment);
  const warnings = variant && !variant.valid ? [uiText('메시지 변형 조건 확인 필요')] : [];
  if (!plainText(segment.targetParts).trim() && !segment.targetParts.some((part) => part.number)) {
    return { missing: true, reviewByState, warnings, variant };
  }

  const placeholders = (parts) => {
    // Scan text runs only so XML attributes and inline code payloads do not count.
    const runs = [];
    let text = '';
    for (const part of parts) {
      if (part.text !== undefined) text += part.text;
      else {
        runs.push(text);
        text = '';
      }
    }
    runs.push(text);
    return runs.flatMap((run) => run.match(/\$?\{[\w.-]+\}|%%|%\([\w.-]+\)[sdif]|%(?:\d+\$)?[sdif]/g) || [])
      .filter((token) => token !== '%%');
  };
  const tags = (parts) => parts.filter((part) => part.number).map((part) => `${part.number}:${part.edge}`);
  for (const [label, source, target] of [
    [uiText('인라인 태그'), tags(segment.sourceParts), tags(segment.targetParts)],
    [uiText('플레이스홀더'), placeholders(segment.sourceParts), placeholders(segment.targetParts)],
  ]) {
    const remaining = new Map();
    for (const token of source) remaining.set(token, (remaining.get(token) || 0) + 1);
    for (const token of target) remaining.set(token, (remaining.get(token) || 0) - 1);
    const missing = [...remaining.values()].some((count) => count > 0);
    const extra = [...remaining.values()].some((count) => count < 0);
    if (missing || extra) warnings.push(`${label} ${missing && extra ? uiText('누락 및 추가·중복') : missing ? uiText('누락') : uiText('추가·중복')}`);
  }
  return { missing: false, reviewByState, warnings, variant };
}

function renderSegments(focusSegment, focusMode = 'actions') {
  const query = searchInput.value.trim().toLocaleLowerCase();
  const column = activeSearchButton?.dataset.column;
  const checked = segments.map((segment) => {
    const status = translationStatus(segment);
    return { segment, ...status, review: status.reviewByState || status.warnings.length > 0, modified: isModified(segment) };
  });
  const counts = { all: segments.length, missing: 0, review: 0, modified: 0 };
  for (const { missing, review, modified } of checked) {
    if (missing) counts.missing++;
    if (review) counts.review++;
    if (modified) counts.modified++;
  }
  for (const button of statusButtons) {
    const status = button.dataset.status;
    button.querySelector('span').textContent = counts[status];
    button.setAttribute('aria-pressed', String(status === statusFilter));
  }
  const filtered = checked.filter((row) =>
    (statusFilter === 'all' || row[statusFilter]) &&
    (!column || !query || row.segment[column].toLocaleLowerCase().includes(query))
  );

  let nextSegment;
  if (focusMode === 'next') {
    const visible = new Set(filtered.map((row) => row.segment));
    nextSegment = segments.slice(segments.indexOf(focusSegment) + 1)
      .find((segment) => segment.sourceElement && visible.has(segment));
  }
  const pageSize = Number(pageSizeInput.value);
  const focused = nextSegment || focusSegment;
  const focusIndex = focused ? filtered.findIndex(row => row.segment === focused) : -1;
  if (focusIndex !== -1) pageIndex = Math.floor(focusIndex / pageSize);
  const pageCount = Math.ceil(filtered.length / pageSize);
  pageIndex = Math.min(Math.max(pageIndex, 0), Math.max(pageCount - 1, 0));
  const start = pageIndex * pageSize;
  const end = Math.min(start + pageSize, filtered.length);
  pageInfo.textContent = pageCount ? uiText(`${pageIndex + 1} / ${pageCount} 페이지 · ${start + 1}–${end}`, `Page ${pageIndex + 1} of ${pageCount} · ${start + 1}–${end}`) : uiText('0 / 0 페이지');
  previousPage.disabled = pageIndex === 0;
  nextPage.disabled = pageIndex + 1 >= pageCount;
  let focusButton;
  let nextTarget;
  segmentList.replaceChildren(...filtered.slice(start, end).map(({ segment, missing, review, warnings, reviewByState, modified, variant }) => {
    const row = document.createElement('div');
    row.className = 'segment-row';
    row.classList.toggle('segment-row-missing', missing);
    row.classList.toggle('segment-row-review', review);
    row.setAttribute('role', 'row');

    const id = document.createElement('div');
    id.className = 'segment-id';
    const copyId = document.createElement('button');
    copyId.type = 'button';
    copyId.textContent = segment.id;
    copyId.title = uiText(`클릭하여 ID 복사: ${segment.id}`, `Click to copy ID: ${segment.id}`);
    copyId.setAttribute('aria-label', uiText(`ID 복사: ${segment.id}`, `Copy ID: ${segment.id}`));
    copyId.addEventListener('click', () => copySegmentId(segment.id, copyId));
    id.append(copyId);
    if (variant) {
      const label = document.createElement('span');
      label.className = 'segment-variant';
      label.textContent = uiText(`변형: ${variant.variant || uiText('미지정')}`, `Variant: ${variant.variant || uiText('미지정')}`);
      if (variant.selector) label.title = uiText(`선택 조건: ${variant.selector}`, `Selector: ${variant.selector}`);
      id.append(label);
    }
    const source = createContentCell('segment-source', segment.source, segment.sourceParts, '—', column === 'source' ? query : '');
    const target = createContentCell(`segment-target${segment.target ? '' : ' missing'}`, segment.target, segment.targetParts, uiText('번역 없음'), column === 'target' ? query : '');
    target.tabIndex = 0;
    target.setAttribute('role', 'button');
    target.setAttribute('aria-label', uiText(`${segment.id} Target 편집: ${target.textContent}`, `Edit target for ${segment.id}: ${target.textContent}`));
    target.title = uiText('클릭하여 Target 편집');
    target.addEventListener('click', () => editTarget(segment, target));
    target.addEventListener('keydown', (event) => {
      if (event.target !== target || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault();
      editTarget(segment, target);
    });
    const pendingEdit = targetEdits.get(segment);
    if (pendingEdit) mountTargetEditor(target, pendingEdit.form);
    if (segment === nextSegment) nextTarget = target;
    const actions = document.createElement('div');
    actions.className = 'segment-actions';
    const menu = document.createElement('details');
    menu.name = 'segment-actions';
    const trigger = document.createElement('summary');
    trigger.className = 'action-trigger';
    trigger.textContent = '…';
    trigger.setAttribute('aria-label', uiText(`${segment.id} 작업 메뉴`, `Actions for ${segment.id}`));
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'copy-source-button';
    copy.textContent = uiText('소스 복사하기');
    copy.setAttribute('aria-label', uiText(`${segment.id} Target에 소스 복사하기`, `Copy source to target for ${segment.id}`));
    copy.addEventListener('click', () => {
      copySegment(segment);
      renderSegments(segment);
    });
    menu.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !menu.open) return;
      menu.open = false;
      trigger.focus();
    });
    const stateCell = createTranslationStateCell(segment);
    if (segment === focusSegment) {
      if (focusMode === 'state') focusButton = stateCell.querySelector('select');
      else if (focusMode === 'actions') focusButton = trigger;
      else focusButton = target;
    }
    const panel = document.createElement('div');
    panel.className = 'segment-menu-panel';
    const metadata = document.createElement('div');
    const refreshMetadata = () => metadata.replaceChildren(segmentMetadataPanel(segment, refreshMetadata));
    menu.addEventListener('toggle', () => {
      if (menu.open) refreshMetadata();
    });
    panel.append(copy, metadata);
    const noteForm = createNoteForm(segment, refreshMetadata);
    if (noteForm) panel.append(noteForm);
    menu.append(trigger, panel);
    actions.append(menu);
    if (modified) {
      const badge = document.createElement('span');
      badge.className = 'segment-modified';
      badge.textContent = uiText('수정됨');
      actions.append(badge);
    }
    if (warnings.length) {
      const warning = document.createElement('div');
      warning.className = 'segment-warning';
      warning.textContent = uiText(`검사: ${warnings.join(' · ')}`, `Checks: ${warnings.join(' · ')}`);
      warning.title = warning.textContent;
      actions.append(warning);
    }
    if (reviewByState) {
      const badge = document.createElement('div');
      badge.className = 'segment-state-review';
      badge.textContent = uiText('상태: 번역 검토 필요');
      actions.append(badge);
    }
    row.append(id, source, target, stateCell, actions);
    return row;
  }));

  document.querySelector('#stats').textContent = query || statusFilter !== 'all'
    ? `${filtered.length} / ${segments.length} segments`
    : `${segments.length} segments`;
  emptyState.classList.toggle('hidden', filtered.length !== 0);
  if (nextTarget) editTarget(nextSegment, nextTarget);
  else if (focusSegment) {
    const fallback = activeSearchButton ? searchInput : statusButtons.find((button) => button.dataset.status === statusFilter);
    (focusButton || fallback)?.focus();
  }
}

async function copySegmentId(id, button) {
  let message = uiText('ID를 복사했습니다.');
  try {
    await navigator.clipboard.writeText(id);
  } catch {
    // Older browsers and some local-file contexts restrict the Clipboard API.
    const field = document.createElement('textarea');
    field.value = id;
    field.className = 'clipboard-fallback';
    document.body.append(field);
    try {
      field.select();
      if (!document.execCommand('copy')) message = uiText('ID를 복사하지 못했습니다.');
    } catch {
      message = uiText('ID를 복사하지 못했습니다.');
    } finally {
      field.remove();
      button.focus({ preventScroll: true });
    }
  }
  clearTimeout(clipboardStatusTimer);
  clipboardStatus.textContent = message;
  clipboardStatusTimer = setTimeout(() => { clipboardStatus.textContent = ''; }, 2200);
}

function createTranslationStateCell(segment) {
  const cell = document.createElement('div');
  cell.className = 'translation-state';
  const isV12 = currentFile.version.startsWith('1.');
  const parent = segment.parent || segment.sourceElement?.parentElement;
  if (!parent || (isV12 ? !directChild(parent, 'source') : parent.localName !== 'segment')) {
    cell.textContent = '—';
    return cell;
  }

  const select = document.createElement('select');
  select.setAttribute('aria-label', uiText(`${segment.id} 번역 상태`, `Translation state for ${segment.id}`));
  if (isV12 && segment.sourceElement?.localName === 'mrk') {
    select.title = uiText('같은 번역 단위의 모든 문장에 적용됩니다.');
  }
  const stateElement = isV12 ? directChild(parent, 'target') : parent;
  const value = stateElement?.getAttribute('state') || (isV12 ? '' : 'initial');
  const choices = new Map(Object.entries(isV12 ? statesV12 : statesV20)
    .map(([code, label]) => [code, uiText(label)]));
  if (!choices.has(value)) choices.set(value, value);
  for (const [state, label] of choices) {
    const option = document.createElement('option');
    option.value = state;
    option.textContent = label;
    select.append(option);
  }
  select.value = value;
  select.addEventListener('change', () => {
    const element = isV12 ? (select.value ? ensureTarget(parent) : directChild(parent, 'target')) : parent;
    if (!element) return;
    if (select.value) element.setAttribute('state', select.value);
    else element.removeAttribute('state');
    renderSegments(segment, 'state');
  });
  cell.append(select);
  return cell;
}

function createNoteForm(segment, refreshMetadata) {
  const isV12 = currentFile.version.startsWith('1.');
  const unit = isV12 ? segment.parent : segment.unit;
  if (!unit || unit.localName !== (isV12 ? 'trans-unit' : 'unit')) return null;
  const segmentId = currentFile.version === '2.2' && segment.parent.localName === 'segment'
    ? segment.parent.getAttribute('id') : null;

  const form = document.createElement('form');
  form.className = 'segment-note-form';
  const label = document.createElement('label');
  label.textContent = uiText('메모 추가');
  const input = document.createElement('textarea');
  input.rows = 2;
  input.required = true;
  input.placeholder = segmentId ? uiText('이 행에 표시됩니다.') : uiText('같은 번역 단위의 행에 표시됩니다.');
  label.append(input);
  const add = document.createElement('button');
  add.className = 'outline-button save-button';
  add.type = 'submit';
  add.textContent = uiText('메모 추가');
  const feedback = document.createElement('span');
  feedback.setAttribute('role', 'status');
  form.append(label, add, feedback);
  input.addEventListener('input', () => {
    input.setCustomValidity('');
    feedback.textContent = '';
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) {
      input.setCustomValidity(uiText('메모 내용을 입력하세요.'));
      input.reportValidity();
      return;
    }
    appendUnitNote(unit, isV12, text, segmentId);
    form.reset();
    refreshMetadata();
    feedback.textContent = uiText('메모를 추가했습니다.');
    input.focus();
  });
  return form;
}

function appendUnitNote(unit, isV12, text, segmentId) {
  const create = (name) => unit.ownerDocument.createElementNS(
    unit.namespaceURI, unit.prefix ? `${unit.prefix}:${name}` : name
  );
  const note = create('note');
  note.textContent = text;
  if (segmentId) note.setAttribute('ref', `#${encodeURIComponent(segmentId)}`);
  const children = [...unit.children];
  if (isV12) {
    unit.insertBefore(note, children.find((child) => child.namespaceURI !== unit.namespaceURI) || null);
    return;
  }
  let notes = children.find((child) => child.namespaceURI === unit.namespaceURI && child.localName === 'notes');
  if (!notes) {
    notes = create('notes');
    const next = children.find((child) =>
      child.namespaceURI === unit.namespaceURI && ['originalData', 'segment', 'ignorable'].includes(child.localName)
    );
    unit.insertBefore(notes, next || null);
  }
  notes.append(note);
}

function noteMatchesSegment(ref, segment) {
  if (!ref.startsWith('#') || segment.parent.localName !== 'segment') return false;
  const selectors = ref.slice(ref.startsWith('#/') ? 2 : 1).split('/');
  try {
    if (decodeURIComponent(selectors.pop()) !== segment.parent.getAttribute('id')) return false;
    const ancestors = { u: segment.unit };
    for (let node = segment.unit.parentElement; node; node = node.parentElement) {
      if (node.localName === 'group' && !ancestors.g) ancestors.g = node;
      if (node.localName === 'file') ancestors.f = node;
    }
    return selectors.every((selector) => {
      const match = /^([fgu])=(.+)$/.exec(selector);
      return match && ancestors[match[1]]?.getAttribute('id') === decodeURIComponent(match[2]);
    });
  } catch {
    return false;
  }
}

function segmentMetadataPanel(segment, refreshMetadata) {
  const parent = segment.parent || segment.sourceElement?.parentElement;
  const target = directChild(parent, 'target');
  const isV12 = currentFile.version.startsWith('1.');
  const details = [];
  if (isV12) {
    const marker = segment.sourceElement?.localName === 'mrk' ? targetForSegment(segment) : null;
    const state = target?.getAttribute('state') || marker?.getAttribute('state');
    const qualifier = marker?.getAttribute('state-qualifier') || target?.getAttribute('state-qualifier');
    if (state) details.push(state);
    if (qualifier) details.push(uiText(`세부 상태: ${qualifier}`, `State qualifier: ${qualifier}`));
  } else {
    const state = parent?.getAttribute('state');
    const subState = parent?.getAttribute('subState');
    if (state) details.push(state);
    if (subState) details.push(uiText(`세부 상태: ${subState}`, `Substate: ${subState}`));
  }

  const notes = [];
  for (const scope of new Set([parent, segment.unit])) {
    if (!scope) continue;
    const children = [...scope.children];
    const candidates = isV12 ? children : children.flatMap((node) =>
      node.localName === 'notes' && node.namespaceURI === scope.namespaceURI ? [...node.children] : [node]
    );
    for (const note of candidates) {
      if (note.localName !== 'note' || note.namespaceURI !== scope.namespaceURI || !note.textContent.trim()) continue;
      const ref = currentFile.version === '2.2' ? note.getAttribute('ref') : null;
      if (ref && !noteMatchesSegment(ref, segment)) continue;
      const label = isV12 ? note.getAttribute('from') : note.getAttribute('category');
      const appliesTo = ref ? (note.getAttribute('appliesTo') === 'target' ? 'Target' : 'Source') : '';
      notes.push({ node: note, text: [appliesTo, label, note.textContent.trim()].filter(Boolean).join(': ') });
    }
  }

  const info = document.createElement('dl');
  info.className = 'segment-metadata';
  const variant = messageVariant(segment);
  for (const [title, values] of [
    [uiText('번역 상태'), details.length ? details : [uiText('파일에 기록된 상태 없음')]],
    ...(variant ? [[uiText('메시지 변형'), [uiText(`선택 조건: ${variant.selector || uiText('미지정')}`, `Selector: ${variant.selector || uiText('미지정')}`), uiText(`값: ${variant.variant || uiText('미지정')}`, `Value: ${variant.variant || uiText('미지정')}`)]]] : []),
    [uiText('메모'), notes.length ? notes : [uiText('파일에 기록된 메모 없음')]],
  ]) {
    const term = document.createElement('dt');
    term.textContent = title;
    info.append(term);
    for (const value of values) {
      const description = document.createElement('dd');
      if (typeof value === 'string') {
        description.textContent = value;
      } else {
        description.className = 'segment-note-entry';
        const body = document.createElement('span');
        body.textContent = value.text;
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'segment-note-delete';
        remove.textContent = uiText('삭제');
        remove.setAttribute('aria-label', uiText(`메모 삭제: ${value.text}`, `Delete note: ${value.text}`));
        remove.addEventListener('click', () => {
          if (!window.confirm(uiText('이 메모를 삭제할까요?'))) return;
          const container = value.node.parentElement;
          value.node.remove();
          if (container.localName === 'notes' && !container.childElementCount) container.remove();
          refreshMetadata();
        });
        description.append(body, remove);
      }
      info.append(description);
    }
  }
  return info;
}

function setSearchButton(activeButton) {
  if (!activeButton) searchInput.value = '';
  activeSearchButton = activeButton;
  columnFilter.classList.toggle('hidden', !activeButton);
  const label = activeButton?.getAttribute('aria-label') || uiText('세그먼트 검색');
  searchInput.placeholder = label;
  searchInput.setAttribute('aria-label', label);
  for (const button of searchButtons) {
    button.disabled = Boolean(activeButton && button !== activeButton);
    button.setAttribute('aria-expanded', String(button === activeButton));
  }
}

function cancelSearch() {
  const trigger = activeSearchButton;
  setSearchButton(undefined);
  pageIndex = 0;
  renderSegments();
  trigger?.focus();
}

function copySegment(segment) {
  const source = segment.sourceElement;
  if (!source) return false;
  const copyFrom = source.localName === 'source' ? directChild(source.parentElement, 'seg-source') || source : source;
  if (sameChildContent(copyFrom, targetForSegment(segment))) return false;

  targetEdits.delete(segment);
  rememberOriginalTarget(segment);
  const target = targetForSegment(segment, true);
  target.replaceChildren(...Array.from(copyFrom.childNodes, (node) => node.cloneNode(true)));
  Object.assign(segment, segmentContent(segment.parent || source.parentElement, source, target));
  return true;
}

function rememberOriginalTarget(segment) {
  const parent = segment.parent || segment.sourceElement.parentElement;
  if (!currentFile.originalTargets.has(parent)) {
    currentFile.originalTargets.set(parent, directChild(parent, 'target')?.cloneNode(true) || null);
  }
}

function isModified(segment) {
  const parent = segment.parent || segment.sourceElement?.parentElement;
  if (!currentFile.originalTargets.has(parent)) return false;

  let original = currentFile.originalTargets.get(parent);
  if (segment.sourceElement.localName === 'mrk') {
    const mid = segment.sourceElement.getAttribute('mid');
    original = segmentedMarkers(original).find((marker) => marker.getAttribute('mid') === mid);
  }
  return !sameChildContent(original, targetForSegment(segment));
}

function sameChildContent(first, second) {
  const before = first?.childNodes || [];
  const after = second?.childNodes || [];
  return before.length === after.length && Array.from(before).every((node, index) => node.isEqualNode(after[index]));
}

function targetForSegment(segment, create = false) {
  const source = segment.sourceElement;
  const parent = segment.parent || source.parentElement;
  const target = create ? ensureTarget(parent) : directChild(parent, 'target');
  if (source.localName !== 'mrk') return target;
  const mid = source.getAttribute('mid');
  const matches = segmentedMarkers(target);
  const existing = matches.find((marker) => marker.getAttribute('mid') === mid);
  if (existing || !create) return existing;

  const marker = source.cloneNode(false);
  const following = segmentedMarkers(directChild(parent, 'seg-source'));
  const next = following.slice(following.indexOf(source) + 1)
    .map((item) => matches.find((match) => match.getAttribute('mid') === item.getAttribute('mid')))
    .find((match) => match?.parentElement === target);
  target.insertBefore(marker, next || null);
  return marker;
}

function ensureTarget(parent) {
  let target = directChild(parent, 'target');
  if (!target) {
    const source = directChild(parent, 'source');
    const name = source.prefix ? `${source.prefix}:target` : 'target';
    target = source.ownerDocument.createElementNS(source.namespaceURI, name);
    // XLIFF 1.2 can have a segmented source between source and target.
    (directChild(parent, 'seg-source') || source).after(target);
  }
  return target;
}

function mountTargetEditor(cell, form) {
  cell.classList.remove('missing');
  cell.removeAttribute('role');
  cell.removeAttribute('tabindex');
  cell.removeAttribute('aria-label');
  cell.removeAttribute('title');
  cell.replaceChildren(form);
}

function editTarget(segment, cell) {
  if (targetEdits.has(segment)) {
    targetEdits.get(segment).form.querySelector('textarea').focus();
    return;
  }
  const parent = segment.parent || segment.sourceElement?.parentElement;
  if (!parent) return;
  const existing = targetForSegment(segment);
  const draft = existing?.cloneNode(true) || parent.ownerDocument.createDocumentFragment();
  const tokens = new Map();
  const content = [];
  let prefix = '⟦';
  while (draft.textContent.includes(prefix)) prefix += '⟦';
  let tagNumber = 0;
  const form = document.createElement('form');
  form.className = 'target-editor';
  function addToken(label, node, edge) {
    const token = `${prefix}${label}⟧`;
    tokens.set(token, { node, edge });
    content.push(token);
  }

  function showParts(container) {
    for (const node of container.childNodes) {
      if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) {
        content.push(node.nodeValue);
        continue;
      }
      const number = ++tagNumber;
      if (node.nodeType !== Node.ELEMENT_NODE || atomicInlineTags.has(node.localName)) {
        addToken(number, node, 'single');
      } else {
        addToken(`${number}›`, node, 'start');
        showParts(node);
        addToken(`‹${number}`, node, 'end');
      }
    }
  }

  showParts(draft);
  const input = document.createElement('textarea');
  input.rows = 4;
  input.value = content.join('');
  const initialValue = input.value;
  if (tokens.size) {
    const hint = document.createElement('small');
    form.append(hint);
  }
  form.append(input);
  const tokenPattern = new RegExp(`(${prefix}(?:‹\\d+|\\d+›?)⟧)`, 'g');
  const splitText = () => input.value.split(tokenPattern);
  const validate = (report = true) => {
    if (!tokens.size) return true;
    const message = validateTagOrder(splitText(), tokens);
    if (message) {
      input.setCustomValidity(message);
      if (report) input.reportValidity();
    }
    return !message;
  };
  input.addEventListener('input', () => input.setCustomValidity(''));
  const commit = () => {
    if (input.value === initialValue) {
      targetEdits.delete(segment);
      return;
    }
    const parts = tokens.size ? splitText() : [input.value];
    const updated = rebuildTaggedText(parent.ownerDocument, parts, tokens);
    rememberOriginalTarget(segment);
    const target = targetForSegment(segment, true);
    target.replaceChildren(updated);
    Object.assign(segment, segmentContent(parent, segment.sourceElement, target));
    targetEdits.delete(segment);
  };
  const cancel = () => {
    targetEdits.delete(segment);
    renderSegments(segment, 'target');
  };
  const actions = document.createElement('div');
  actions.className = 'editor-actions';
  const cancelButton = document.createElement('button');
  cancelButton.type = 'button';
  cancelButton.className = 'outline-button save-button';
  cancelButton.addEventListener('click', cancel);
  const applyButton = document.createElement('button');
  applyButton.type = 'submit';
  applyButton.className = 'outline-button save-button';
  actions.append(cancelButton, applyButton);
  form.append(actions);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!validate()) return;
    commit();
    renderSegments(segment, 'target');
  });
  form.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') cancel();
    if (event.target !== input || event.key !== 'Enter' || !event.ctrlKey || event.isComposing) return;
    event.preventDefault();
    if (event.repeat || !validate()) return;
    commit();
    renderSegments(segment, 'next');
  });
  function refreshLabels() {
    form.setAttribute('aria-label', uiText(`${segment.id} Target 편집`, `Edit target for ${segment.id}`));
    input.setAttribute('aria-label', uiText('전체 번역문'));
    if (tokens.size) form.querySelector('small').textContent = uiText('번호 태그는 옮길 수 있습니다. 표식을 빠뜨리거나 중복하지 말고 시작·끝 태그의 짝을 맞추세요.');
    cancelButton.textContent = uiText('취소');
    applyButton.textContent = uiText('적용');
    if (input.validity.customError) validate(false);
  }
  refreshLabels();
  targetEdits.set(segment, { form, validate, commit, refreshLabels });
  mountTargetEditor(cell, form);
  input.focus();
}

function validateTagOrder(parts, tokens) {
  const seen = new Set();
  const open = [];
  for (let index = 1; index < parts.length; index += 2) {
    const token = parts[index];
    const tag = tokens.get(token);
    if (!tag || seen.has(token)) return uiText('번호 태그가 추가되었거나 중복되었습니다.');
    seen.add(token);
  }
  if (seen.size !== tokens.size) return uiText('누락된 번호 태그를 복원한 뒤 적용하세요.');
  for (let index = 1; index < parts.length; index += 2) {
    const { node, edge } = tokens.get(parts[index]);
    if (edge === 'start') open.push(node);
    if (edge === 'end' && open.pop() !== node) return uiText('시작·끝 태그의 짝과 중첩을 확인하세요.');
  }
  return '';
}

function rebuildTaggedText(doc, parts, tokens) {
  const fragment = doc.createDocumentFragment();
  const containers = [fragment];
  parts.forEach((part, index) => {
    const container = containers[containers.length - 1];
    if (index % 2 === 0) {
      if (part) container.append(doc.createTextNode(part));
      return;
    }
    const { node, edge } = tokens.get(part);
    if (edge === 'end') {
      containers.pop();
      return;
    }
    const clone = node.cloneNode(edge === 'single');
    container.append(clone);
    if (edge === 'start') containers.push(clone);
  });
  return fragment;
}

function commitTargetEdits() {
  const invalid = [...targetEdits].find(([, edit]) => !edit.validate(false));
  if (invalid) {
    const [segment, edit] = invalid;
    if (!edit.form.isConnected) {
      renderSegments(segment, 'target');
      if (!edit.form.isConnected) {
        statusFilter = 'all';
        setSearchButton(undefined);
        renderSegments(segment, 'target');
      }
    }
    edit.form.querySelector('textarea').focus();
    edit.validate();
    return false;
  }
  for (const edit of targetEdits.values()) edit.commit();
  return true;
}

function downloadXliff() {
  if (!currentFile) return;
  if (targetLanguageInput.value.trim() && !applyTargetLanguage()) return;
  if (targetEdits.size) {
    if (!commitTargetEdits()) return;
    renderSegments();
  }
  const { xml, name } = currentFile;
  const content = new XMLSerializer().serializeToString(xml);
  const blob = new Blob([content], { type: 'application/x-xliff+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name.replace(/(\.(?:xlf|xliff))$/i, '-edited$1');
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getFileLanguages() {
  const root = currentFile.xml.documentElement;
  const isV12 = currentFile.version.startsWith('1.');
  const elements = isV12
    ? [...root.children].filter((element) => element.localName === 'file' && element.namespaceURI === root.namespaceURI)
    : [root];
  const sourceAttr = isV12 ? 'source-language' : 'srcLang';
  const targetAttr = isV12 ? 'target-language' : 'trgLang';
  const targetValues = new Set(elements.map((element) => element.getAttribute(targetAttr) || ''));
  const summarize = (attr) => {
    const values = new Set(elements.map((element) => element.getAttribute(attr) || ''));
    return values.size > 1 ? uiText('여러 언어') : ([...values][0] || '');
  };
  return {
    elements, targetAttr, mixedTargets: targetValues.size > 1,
    source: summarize(sourceAttr),
    target: summarize(targetAttr),
  };
}

function updateFileMeta() {
  const { source, target } = getFileLanguages();
  document.querySelector('#fileMeta').textContent =
    `XLIFF ${currentFile.version} · ${formatBytes(currentFile.size)} · ${source || '?'} → ${target || '?'}`;
}

function applyTargetLanguage() {
  if (!currentFile) return false;
  const { elements, targetAttr, target: currentTarget } = getFileLanguages();
  const entered = targetLanguageInput.value.trim();
  if (entered && entered === currentTarget) return true;

  let target;
  try {
    [target] = Intl.getCanonicalLocales(entered);
  } catch {
    target = undefined;
  }
  targetLanguageInput.setCustomValidity(target ? '' : uiText('올바른 언어 코드를 입력하세요. 예: ko-KR, fr-CA, zh-Hant'));
  if (!targetLanguageInput.reportValidity()) return false;

  for (const element of elements) {
    element.setAttribute(targetAttr, target);
  }
  if (targetAttr === 'target-language') {
    const xmlNamespace = 'http://www.w3.org/XML/1998/namespace';
    for (const { parent, sourceElement } of segments) {
      const targetElement = directChild(parent || sourceElement?.parentElement, 'target');
      if (targetElement?.hasAttributeNS(xmlNamespace, 'lang')) {
        targetElement.setAttributeNS(xmlNamespace, 'xml:lang', target);
      }
    }
  }
  targetLanguageInput.value = target;
  updateFileMeta();
  return true;
}

function createContentCell(className, raw, parts, fallback, query) {
  if (!raw || tagView.value === 'full') return createCell(className, raw || fallback, query);

  if (tagView.value === 'hidden') {
    return createCell(className, parts.map((part) => part.text || '').join(''), query);
  }

  const cell = createCell(className, '', '');
  for (const part of parts) {
    if (part.text !== undefined) {
      cell.append(...createCell('', part.text, query).childNodes);
      continue;
    }
    const badge = document.createElement('span');
    badge.className = 'tag-badge';
    badge.textContent = part.edge === 'end' ? `‹${part.number}` :
      part.edge === 'start' ? `${part.number}›` : String(part.number);
    badge.setAttribute('aria-label', uiText(`태그 ${part.number}${part.edge === 'end' ? ' 끝' : part.edge === 'start' ? ' 시작' : ''}`, `Tag ${part.number}${part.edge === 'end' ? ' end' : part.edge === 'start' ? ' start' : ''}`));
    cell.append(badge);
  }
  return cell;
}

function createCell(className, value, query) {
  const cell = document.createElement('div');
  cell.className = className;
  if (!query) {
    cell.textContent = value;
    return cell;
  }

  const lowerValue = value.toLocaleLowerCase();
  let cursor = 0;
  let matchIndex;
  while ((matchIndex = lowerValue.indexOf(query, cursor)) !== -1) {
    cell.append(document.createTextNode(value.slice(cursor, matchIndex)));
    const mark = document.createElement('mark');
    mark.textContent = value.slice(matchIndex, matchIndex + query.length);
    cell.append(mark);
    cursor = matchIndex + query.length;
  }
  cell.append(document.createTextNode(value.slice(cursor)));
  return cell;
}

function resetViewer() {
  viewer.classList.add('hidden');
  uploadView.classList.remove('hidden');
  fileInput.value = '';
  showError();
  segments = [];
  currentFile = undefined;
  targetEdits.clear();
}

class FileMessage extends Error {
  constructor(localizedMessage) {
    super(localizedMessage());
    this.localizedMessage = localizedMessage;
  }
}

let currentError;
function showError(message) {
  currentError = message;
  errorMessage.textContent = message ? message() : '';
}

document.addEventListener('localechange', () => {
  if (currentError) showError(currentError);
  if (!currentFile) return;
  updateSentenceHint();
  updateFileMeta();
  setSearchButton(activeSearchButton);
  if (targetLanguageInput.validity.customError) {
    targetLanguageInput.setCustomValidity(uiText('올바른 언어 코드를 입력하세요. 예: ko-KR, fr-CA, zh-Hant'));
  }
  for (const edit of targetEdits.values()) edit.refreshLabels();

  // Rendering replaces row menus. Keep unsaved notes in the same visible rows.
  const drafts = Array.from(segmentList.querySelectorAll('details'), menu => ({
    open: menu.open,
    text: menu.querySelector('textarea')?.value,
  }));
  renderSegments();
  segmentList.querySelectorAll('details').forEach((menu, index) => {
    const draft = drafts[index];
    if (draft?.text) menu.querySelector('textarea').value = draft.text;
    if (draft?.open) menu.open = true;
  });
});

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatLanguages(source, target) {
  if (!source && !target) return '';
  return ` · ${source || '?'} → ${target || '?'}`;
}
