const fileInput = document.querySelector('#fileInput');
const sentenceView = document.querySelector('#sentenceView');
const viewerSentenceView = document.querySelector('#viewerSentenceView');
const viewerSentenceHint = document.querySelector('#viewerSentenceHint');
const dropZone = document.querySelector('#dropZone');
const uploadView = document.querySelector('#uploadView');
const viewer = document.querySelector('#viewer');
const errorMessage = document.querySelector('#errorMessage');
const segmentList = document.querySelector('#segmentList');
const emptyState = document.querySelector('#emptyState');
const searchInput = document.querySelector('#searchInput');
const columnFilter = document.querySelector('#columnFilter');
const searchButtons = [...document.querySelectorAll('.column-search')];
const statusButtons = [...document.querySelectorAll('.status-filters button')];
let statusFilter = 'all';
const tagView = document.querySelector('#tagView');
const targetLanguageInput = document.querySelector('#targetLanguage');
const targetEdits = new Map();
const atomicInlineTags = new Set(['bpt', 'ept', 'ph', 'it', 'x', 'bx', 'ex', 'sc', 'ec', 'sm', 'em']);

let segments = [];
let currentFile;
let activeSearchButton;

fileInput.addEventListener('change', () => fileInput.files[0] && loadFile(fileInput.files[0]));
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
  renderSegments();
});
document.querySelector('#saveButton').addEventListener('click', downloadXliff);
document.querySelector('#targetLanguageForm').addEventListener('submit', (event) => {
  event.preventDefault();
  applyTargetLanguage();
});
targetLanguageInput.addEventListener('input', () => targetLanguageInput.setCustomValidity(''));
document.querySelector('#copyAllButton').addEventListener('click', () => {
  if (!window.confirm(`전체 ${segments.length}개 세그먼트의 Source를 Target에 복사할까요? 기존 번역을 덮어씁니다.`)) return;
  segments.forEach(copySegment);
  renderSegments();
});
searchInput.addEventListener('input', () => renderSegments());
for (const button of statusButtons) {
  button.addEventListener('click', () => {
    statusFilter = button.dataset.status;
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

async function loadFile(file) {
  errorMessage.textContent = '';

  if (!/\.(xlf|xliff)$/i.test(file.name)) {
    showError('XLIFF 파일(.xlf, .xliff)을 선택해주세요.');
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
    viewerSentenceHint.textContent = viewerSentenceView.disabled
      ? 'XLIFF 2.0은 파일에 정의된 세그먼트대로 표시합니다.'
      : '1.2 파일에 기록된 세그먼트 경계를 사용합니다.';

    document.querySelector('#fileName').textContent = file.name;
    targetLanguageInput.setCustomValidity('');
    const languages = getFileLanguages();
    targetLanguageInput.value = languages.mixedTargets ? '' : languages.target;
    updateFileMeta();
    setSearchButton(undefined);
    statusFilter = 'all';
    uploadView.classList.add('hidden');
    viewer.classList.remove('hidden');
    renderSegments();
  } catch (error) {
    showError(error.message || '파일을 읽는 중 오류가 발생했습니다.');
  }
}

function parseXliff(xmlText, splitV12) {
  const xml = new DOMParser().parseFromString(xmlText, 'application/xml');
  const parserError = xml.querySelector('parsererror');
  if (parserError) throw new Error('올바른 XML 형식이 아닙니다. 파일 내용을 확인해주세요.');

  const root = xml.documentElement;
  if (root.localName !== 'xliff') throw new Error('XLIFF 문서가 아닙니다. <xliff> 루트 요소를 찾을 수 없습니다.');

  const version = root.getAttribute('version') || '';
  let result;

  if (version.startsWith('1.')) result = parseV12(xml, splitV12);
  else if (version.startsWith('2.')) result = parseV20(xml);
  else throw new Error(`지원하지 않는 XLIFF 버전입니다: ${version || '알 수 없음'}`);

  if (!result.segments.length) throw new Error('파일에서 번역 세그먼트를 찾지 못했습니다.');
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

  byLocalName(xml, 'unit').forEach((unit, unitIndex) => {
    const unitId = unit.getAttribute('id') || String(unitIndex + 1);
    // segment와 ignorable이 섞인 문서에서도 원래 문서 순서를 유지한다.
    const uniqueParts = [...unit.getElementsByTagName('*')]
      .filter((element) => element.localName === 'segment' || element.localName === 'ignorable');

    if (!uniqueParts.length) {
      const source = directChild(unit, 'source');
      if (source) parsedSegments.push({ id: unitId, ...segmentContent(unit) });
      return;
    }

    uniqueParts.forEach((part, partIndex) => {
      const partId = part.getAttribute('id');
      parsedSegments.push({
        id: partId ? `${unitId}.${partId}` : (uniqueParts.length > 1 ? `${unitId}.${partIndex + 1}` : unitId),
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
  return parent ? [...parent.children].find((child) => child.localName === name) || null : null;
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
  const plainText = (parts) => parts.map((part) => part.text || '').join('');
  if (!plainText(segment.targetParts).trim() && !segment.targetParts.some((part) => part.number)) {
    return { status: 'missing', warnings: [] };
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
  const warnings = [];
  for (const [label, source, target] of [
    ['인라인 태그', tags(segment.sourceParts), tags(segment.targetParts)],
    ['플레이스홀더', placeholders(segment.sourceParts), placeholders(segment.targetParts)],
  ]) {
    const remaining = new Map();
    for (const token of source) remaining.set(token, (remaining.get(token) || 0) + 1);
    for (const token of target) remaining.set(token, (remaining.get(token) || 0) - 1);
    const missing = [...remaining.values()].some((count) => count > 0);
    const extra = [...remaining.values()].some((count) => count < 0);
    if (missing || extra) warnings.push(`${label} ${missing && extra ? '누락 및 추가·중복' : missing ? '누락' : '추가·중복'}`);
  }
  return { status: warnings.length ? 'review' : 'translated', warnings };
}

function renderSegments(focusSegment, focusTarget = false) {
  const query = searchInput.value.trim().toLocaleLowerCase();
  const column = activeSearchButton?.dataset.column;
  const checked = segments.map((segment) => ({ segment, ...translationStatus(segment), modified: isModified(segment) }));
  const counts = { all: segments.length, missing: 0, review: 0, modified: 0 };
  for (const { status, modified } of checked) {
    if (status !== 'translated') counts[status]++;
    if (modified) counts.modified++;
  }
  for (const button of statusButtons) {
    const status = button.dataset.status;
    button.querySelector('span').textContent = counts[status];
    button.setAttribute('aria-pressed', String(status === statusFilter));
  }
  const filtered = checked.filter(({ segment, status, modified }) =>
    (statusFilter === 'all' || statusFilter === status || (statusFilter === 'modified' && modified)) &&
    (!column || !query || segment[column].toLocaleLowerCase().includes(query))
  );

  let focusButton;
  segmentList.replaceChildren(...filtered.map(({ segment, warnings, modified }) => {
    const row = document.createElement('div');
    row.className = 'segment-row';
    row.setAttribute('role', 'row');

    const id = createCell('segment-id', segment.id, '');
    id.title = segment.id;
    const source = createContentCell('segment-source', segment.source, segment.sourceParts, '—', column === 'source' ? query : '');
    const target = createContentCell(`segment-target${segment.target ? '' : ' missing'}`, segment.target, segment.targetParts, '번역 없음', column === 'target' ? query : '');
    target.tabIndex = 0;
    target.setAttribute('role', 'button');
    target.setAttribute('aria-label', `${segment.id} Target 편집: ${target.textContent}`);
    target.title = '클릭하여 Target 편집';
    target.addEventListener('click', () => editTarget(segment, target));
    target.addEventListener('keydown', (event) => {
      if (event.target !== target || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault();
      editTarget(segment, target);
    });
    const pendingEdit = targetEdits.get(segment);
    if (pendingEdit) mountTargetEditor(target, pendingEdit.form);
    const actions = document.createElement('div');
    actions.className = 'segment-actions';
    const menu = document.createElement('details');
    menu.name = 'segment-actions';
    const trigger = document.createElement('summary');
    trigger.className = 'action-trigger';
    trigger.textContent = '…';
    trigger.setAttribute('aria-label', `${segment.id} 작업 메뉴`);
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'copy-source-button';
    copy.textContent = '소스 복사하기';
    copy.setAttribute('aria-label', `${segment.id} Target에 소스 복사하기`);
    copy.addEventListener('click', () => {
      copySegment(segment);
      renderSegments(segment);
    });
    menu.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !menu.open) return;
      menu.open = false;
      trigger.focus();
    });
    if (segment === focusSegment) focusButton = focusTarget ? target : trigger;
    menu.append(trigger, copy);
    actions.append(menu);
    if (modified) {
      const badge = document.createElement('span');
      badge.className = 'segment-modified';
      badge.textContent = '수정됨';
      actions.append(badge);
    }
    if (warnings.length) {
      const warning = document.createElement('div');
      warning.className = 'segment-warning';
      warning.textContent = warnings.join(' · ');
      warning.title = warning.textContent;
      actions.append(warning);
    }
    row.append(id, source, target, actions);
    return row;
  }));

  document.querySelector('#stats').textContent = query || statusFilter !== 'all'
    ? `${filtered.length} / ${segments.length} segments`
    : `${segments.length} segments`;
  emptyState.classList.toggle('hidden', filtered.length !== 0);
  if (focusSegment) (focusButton || searchInput).focus();
}

function setSearchButton(activeButton) {
  if (!activeButton) searchInput.value = '';
  activeSearchButton = activeButton;
  columnFilter.classList.toggle('hidden', !activeButton);
  const label = activeButton?.getAttribute('aria-label') || '세그먼트 검색';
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
  renderSegments();
  trigger?.focus();
}

function copySegment(segment) {
  if (!segment.sourceElement) return;
  targetEdits.delete(segment);
  rememberOriginalTarget(segment);
  const target = targetForSegment(segment, true);
  const source = segment.sourceElement;
  const copyFrom = source.localName === 'source' ? directChild(source.parentElement, 'seg-source') || source : source;
  target.replaceChildren(...Array.from(copyFrom.childNodes, (node) => node.cloneNode(true)));
  Object.assign(segment, segmentContent(segment.parent || source.parentElement, source, target));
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
  const before = [...(original?.childNodes || [])];
  const after = [...(targetForSegment(segment)?.childNodes || [])];
  return before.length !== after.length || before.some((node, index) => !node.isEqualNode(after[index]));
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
  if (targetEdits.has(segment)) return;
  const parent = segment.parent || segment.sourceElement?.parentElement;
  if (!parent) return;
  const existing = targetForSegment(segment);
  const draft = existing?.cloneNode(true) || parent.ownerDocument.createDocumentFragment();
  const slots = [];
  const tokens = [];
  const content = [];
  let prefix = '⟦';
  while (draft.textContent.includes(prefix)) prefix += '⟦';
  let tagNumber = 0;
  const form = document.createElement('form');
  form.className = 'target-editor';
  form.setAttribute('aria-label', `${segment.id} Target 편집`);
  function addToken(label) {
    const token = `${prefix}${label}⟧`;
    tokens.push(token);
    content.push(token);
  }

  function addTextSlot(container, before, nodes) {
    const initialValue = nodes.map((node) => node.nodeValue).join('').replace(/\r\n?/g, '\n');
    content.push(initialValue);
    slots.push((value) => {
      if (value === initialValue) return;
      nodes.forEach((node) => node.remove());
      if (value) container.insertBefore(parent.ownerDocument.createTextNode(value), before);
    });
  }

  function showParts(container) {
    let textNodes = [];
    for (const node of container.childNodes) {
      if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) {
        textNodes.push(node);
        continue;
      }
      addTextSlot(container, node, textNodes);
      textNodes = [];
      const number = ++tagNumber;
      if (node.nodeType !== Node.ELEMENT_NODE || atomicInlineTags.has(node.localName)) {
        addToken(number);
      } else {
        addToken(`${number}›`);
        showParts(node);
        addToken(`‹${number}`);
      }
    }
    addTextSlot(container, null, textNodes);
  }

  showParts(draft);
  const input = document.createElement('textarea');
  input.rows = 4;
  input.value = content.join('');
  input.setAttribute('aria-label', '전체 번역문');
  if (tokens.length) {
    const hint = document.createElement('small');
    hint.textContent = '번호 표식은 태그입니다. 표식의 내용과 순서를 유지하세요.';
    form.append(hint);
  }
  form.append(input);
  const tokenPattern = new RegExp(`(${prefix}(?:‹\\d+|\\d+›?)⟧)`, 'g');
  const splitText = () => input.value.split(tokenPattern);
  const validate = () => {
    if (!tokens.length) return true;
    const parts = splitText();
    const valid = parts.length === tokens.length * 2 + 1 &&
      tokens.every((token, index) => parts[index * 2 + 1] === token);
    if (!valid) {
      const message = '번호 태그를 원래대로 복원한 뒤 적용하세요.';
      input.setCustomValidity(message);
      if (input.isConnected) input.reportValidity();
      else window.alert(message);
    }
    return valid;
  };
  input.addEventListener('input', () => input.setCustomValidity(''));
  const commit = () => {
    const parts = tokens.length ? splitText() : [input.value];
    slots.forEach((apply, index) => apply(parts[index * 2]));
    rememberOriginalTarget(segment);
    const target = targetForSegment(segment, true);
    target.replaceChildren(...draft.childNodes);
    Object.assign(segment, segmentContent(parent, segment.sourceElement, target));
    targetEdits.delete(segment);
  };
  const cancel = () => {
    targetEdits.delete(segment);
    renderSegments(segment, true);
  };
  const actions = document.createElement('div');
  actions.className = 'editor-actions';
  const cancelButton = document.createElement('button');
  cancelButton.type = 'button';
  cancelButton.textContent = '취소';
  cancelButton.className = 'outline-button save-button';
  cancelButton.addEventListener('click', cancel);
  const applyButton = document.createElement('button');
  applyButton.type = 'submit';
  applyButton.textContent = '적용';
  applyButton.className = 'outline-button save-button';
  actions.append(cancelButton, applyButton);
  form.append(actions);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!validate()) return;
    commit();
    renderSegments(segment, true);
  });
  form.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') cancel();
  });
  targetEdits.set(segment, { form, validate, commit });
  mountTargetEditor(cell, form);
  input.focus();
}

function commitTargetEdits() {
  const edits = [...targetEdits.values()];
  if (!edits.every((edit) => edit.validate())) return false;
  for (const edit of edits) edit.commit();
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
    return values.size > 1 ? '여러 언어' : ([...values][0] || '');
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
  targetLanguageInput.setCustomValidity(target ? '' : '올바른 언어 코드를 입력하세요. 예: ko-KR, fr-CA, zh-Hant');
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
    badge.setAttribute('aria-label', `태그 ${part.number}${part.edge === 'end' ? ' 끝' : part.edge === 'start' ? ' 시작' : ''}`);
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
  segments = [];
  currentFile = undefined;
  targetEdits.clear();
}

function showError(message) {
  errorMessage.textContent = message;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatLanguages(source, target) {
  if (!source && !target) return '';
  return ` · ${source || '?'} → ${target || '?'}`;
}
