(() => {
  'use strict';
  const data = JSON.parse(document.getElementById('s2s-data').textContent);
  const ko = data.language.toLowerCase().startsWith('ko');
  const t = (kr, en) => ko ? kr : en;
  const $ = id => document.getElementById(id);
  const element = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const svg = (tag, attrs = {}) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  };
  const labels = {
    confirmed: t('위치·내용 확인', 'Location & claim checked'),
    uncertain: t('추정 · 추가 확인 필요', 'Uncertain · needs review'),
    unverified: t('근거 위치 미확인', 'Location unverified'),
    context: t('설명을 위한 문맥', 'Context only')
  };
  const scenarioLabels = {
    typical:t('정상·기본 경로','Typical path'), alternate:t('대안 경로','Alternate path'),
    error:t('오류 경로','Error path'), retry:t('재시도 경로','Retry path'), lifecycle:t('생명주기','Lifecycle')
  };
  const branchLabels = {
    normal:t('진행','Continue'), alternate:t('다른 경로','Alternative'), error:t('오류','Error'),
    retry:t('재시도','Retry'), stop:t('종료','Stop')
  };
  const executionLabels = {
    sequential:t('순서대로 진행','Sequential'), parallel:t('병렬 구간 · 내부 순서 미정','Parallel · no internal order'),
    unordered:t('대상 순서 미정','Unspecified target order')
  };
  const nonSequential = step => ['parallel','unordered'].includes(step?.execution);
  const nodeMap = new Map(data.nodes.map(n => [n.id, n]));
  const edgeMap = new Map(data.edges.map(e => [e.id, e]));
  const evidenceMap = new Map(data.evidence.map(e => [e.id, e]));
  let detail = false, scenarioIndex = 0, stepIndex = -1, timer = null, selected = null;
  let returnFocus = null, copyReturnFocus = null, announcementTimer = null;
  let view = 'structure', focusId = null, zoom = 1, graphWidth = 0, graphHeight = 0;
  let laidOut = false;
  const history = [];
  const stepDuration = 1500, transferDuration = 1100;
  const reducedMotion = matchMedia('(prefers-reduced-motion:reduce)');
  const movingRelations = new Set(['invokes','passes-data','dispatches','reads','writes','emits','consumes','transitions','delegates']);
  let stepStartedAt = 0, transferFrame = null, transferToken = null, transferKey = null;
  let stepElapsed = 0, playbackFrame = null, playbackState = 'idle';
  const isPlaying = () => playbackState === 'playing';
  const cameraDuration = 360;
  let cameraMotion = null, cameraFrame = null, preparingStep = false;
  let playbackRate = 1, navigationReady = false, restoringLocation = false;
  const isAtlas=data.layer==='atlas';
  let showConnections=true;
  const processBoard=()=>!isAtlas&&view==='structure'&&!showConnections;
  if(isAtlas)view='overview';
  const regionMap=new Map(data.regions.map(r=>[r.id,r]));
  const subjectMap=new Map(data.subjects.map(s=>[s.id,s.scope?s:{...nodeMap.get(s.nodeId),...s}]));
  const selectedNodeId=()=>nodeMap.has(selected)?selected:subjectMap.get(selected)?.nodeId;
  let regionId=null;
  let entryTab='roles', entryQuery='', entryGroup='', entryAvailability='', entrySelected=null;
  let entryObserver=null, entryTocTargets=[], entryTocFrame=null;
  let closeEntryPalette=()=>{}, closeEntryContext=()=>{}, openEntryContext=()=>{};
  let entryArea=null, entrySection='overview', panelPosition=null;
  const pagedEntry=()=>isAtlas&&!!data.composition;
  const itemMap = new Map([...data.nodes,...data.edges,...data.rules,...data.regions,...data.stateTransitions,...subjectMap.values()].map(item=>[item.id,item]));
  const incomingAtlas=new URLSearchParams(location.search).get('s2s-atlas');
  const returnAtlas=incomingAtlas?.startsWith('#s2s=1&')&&incomingAtlas.length<16000?incomingAtlas:null;

  async function copy(text) {
    const trigger=document.activeElement;
    copyReturnFocus=trigger;
    try {
      if (!navigator.clipboard) throw new Error('Clipboard API unavailable');
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard permission can settle after a dialog has been dismissed or
      // replaced. Do not move focus into a stale or now-inert copy surface.
      if(!trigger.isConnected||trigger.closest('[hidden],[inert]')) {
        announce(t('복사하지 못했습니다. 필요하면 다시 시도해 주세요.','Copy failed. Try again if needed.'));return;
      }
      const field = element('textarea', text);
      field.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:.01';
      (isAtlas&&!$('entry-context').hidden?$('entry-context'):document.body).append(field);
      field.select();
      let ok = false;
      try {ok = document.execCommand('copy');} catch {/* Manual copying remains available. */}
      field.remove();
      if (!ok) {
        $('copy-fallback').hidden=false;
        $('copy-text').value=text;
        $('copy-text').focus();$('copy-text').select();
        announce(t('자동 복사가 안 됩니다. 표시된 텍스트를 선택해 복사해 주세요.', 'Select the displayed text to copy it.'));
        return;
      }
    }
    announce(t('복사했습니다.', 'Copied.'));
  }
  function announce(text) {
    clearTimeout(announcementTimer);
    $('announcement').textContent = text;
    $('announcement').classList.add('visible');
    announcementTimer = setTimeout(() => $('announcement').classList.remove('visible'), 3000);
  }
  function statusBadge(item) {
    return element('span', labels[item.displayStatus], 'pill ' + item.displayStatus);
  }
  function edgePresentation(edge) {
    const family=['registers','depends-on'].includes(edge.type)?'structural':
      ['passes-data','reads','writes','emits','consumes'].includes(edge.type)?'data':'normal';
    const names={invokes:t('호출','Call'),dispatches:t('실행 전달','Dispatch'),delegates:t('위임','Delegate'),
      transitions:t('상태 변경','State change'),'passes-data':t('데이터 전달','Data transfer'),
      reads:t('읽기','Read'),writes:t('저장','Write'),emits:t('발행','Publish'),consumes:t('수신','Receive'),
      registers:t('등록','Register'),'depends-on':t('의존','Dependency')};
    const meanings={
      invokes:t('출발 쪽이 도착 쪽에 처리를 요청합니다.','The source requests work from the target.'),
      dispatches:t('출발 쪽이 다음 실행 대상으로 처리를 보냅니다.','The source dispatches execution to the target.'),
      delegates:t('출발 쪽이 자신의 처리를 도착 쪽에 맡깁니다.','The source delegates its work to the target.'),
      transitions:t('상태가 다음 단계로 바뀝니다.','State transitions to the next stage.'),
      'passes-data':t('출발 쪽이 받은 정보를 도착 쪽으로 전달합니다.','The source passes data to the target.'),
      reads:t('출발 쪽이 도착 대상에서 데이터를 읽거나 조회합니다(화살표는 조회 요청 방향입니다).','The source reads from the target (the arrow shows the read request direction).'),
      writes:t('출발 쪽이 도착 대상에 데이터를 저장하거나 갱신합니다.','The source saves or updates data in the target.'),
      emits:t('출발 쪽이 메시지·이벤트를 발행합니다(수신 완료를 보장하지 않습니다).','The source publishes a message or event (does not guarantee consumer completion).'),
      consumes:t('출발 쪽이 저장소·대기열의 메시지·이벤트를 받아 처리합니다.','The source consumes a message or event from the target.'),
      registers:t('나중에 선택해 쓸 수 있도록 도착 대상을 목록 등에 연결해 둡니다(즉시 실행을 뜻하지 않습니다).','Attaches the target for later lookup (does not mean immediate execution).'),
      'depends-on':t('출발 쪽을 구현하거나 실행하기 위해 도착 대상이 필요합니다(실행 순서가 아닙니다).','The source requires the target to build or run (not an execution order).')
    };
    const uncertain=edge.displayStatus!=='confirmed',typeLabel=names[edge.type];
    const status=uncertain?(edge.displayStatus==='unverified'?t('? 위치 미확인 · ','? Unverified · '):t('? 추정 · ','? Uncertain · ')):'';
    return {family,uncertain,typeLabel,meaning:meanings[edge.type]||'',label:status+typeLabel+' · '+edge.label};
  }
  function list(parent, title, items, seen) {
    const values=seen ? items.filter(value=>!seen.has(value)) : items;
    if (!values.length) return;
    if (seen) values.forEach(value=>seen.add(value));
    parent.append(element('h3', title));
    const ul = element('ul');
    values.forEach(text => ul.append(element('li', text)));
    parent.append(ul);
  }
  function linkControl(kind, link, title, nodeId) {
    const names = {atlas:t('← 프로젝트 지도로 돌아가기', '← Back to the project map'),
                   behavior:t('기능의 처리 과정 열기', 'Open the capability process'), logic:t('이 기능의 전체 규칙 그림 보기', 'View all rule pictures for this capability')};
    if (link.generated) {
      const a = element('a', title || names[kind]);
      a.href = link.url;
      const update=()=>{
        const state=isAtlas&&kind==='behavior'?savedAtlasLocation():returnAtlas;
        const url=new URL(link.url,location.href);
        if(state) {
          if(kind==='atlas')url.hash=state;
          else url.searchParams.set('s2s-atlas',state);
        }
        if(kind==='logic'&&nodeId) {
          url.searchParams.set('s2s-node',nodeId);
          url.searchParams.set('s2s-behavior',locationHash());
        }
        a.href=url.href;
      };
      update();a.addEventListener('click',update);a.addEventListener('auxclick',update);
      return a;
    }
    const button = element('button', (title || names[kind]) + t(' · 생성 명령 복사', ' · copy generation command'));
    button.type = 'button';
    button.title = link.command;
    button.addEventListener('click', () => copy(link.command));
    return button;
  }
  const ISSUE_TEMPLATE_URL = 'https://github.com/silbaram/source-to-sight/issues/new?template=explanation-issue.md';
  function itemTrustKind(item) {
    if (!item || item.contextOnly || item.displayStatus === 'context') return 'context';
    if (item.displayStatus === 'confirmed') return 'confirmed';
    if (item.displayStatus === 'uncertain' && item.confidence === 'inferred') return 'inferred';
    return 'uncertain';
  }
  function collectPageClaims() {
    const items = [];
    for (const node of data.nodes) {
      if (!node.contextOnly && node.displayStatus !== 'context') items.push(node);
      for (const action of (node.actions || [])) items.push(action);
    }
    for (const edge of data.edges) items.push(edge);
    for (const state of data.stateTransitions) items.push(state);
    for (const rule of data.rules) items.push(rule);
    for (const region of data.regions) items.push(region);
    for (const scenario of data.scenarios) {
      for (const step of scenario.steps) items.push(step);
    }
    for (const subject of data.subjects) {
      if (subject.scope) items.push(subject);
    }
    for (const entry of (data.structureEntries || [])) items.push(entry);
    return items;
  }
  function summarizePageTrust() {
    let confirmed = 0, inferred = 0, uncertain = 0, unverified = 0;
    for (const item of collectPageClaims()) {
      const kind = itemTrustKind(item);
      if (kind === 'confirmed') confirmed++;
      else if (kind === 'inferred') inferred++;
      else if (kind === 'uncertain') {
        uncertain++;
        if (item.displayStatus === 'unverified') unverified++;
      }
    }
    const unresolved = [...new Set(data.analysis.unresolved || [])];
    return {
      total: confirmed + inferred + uncertain,
      confirmed, inferred, uncertain, unverified,
      unresolved: unresolved.length,
      unresolvedItems: unresolved,
      warnings: data.warnings.length
    };
  }
  function itemKindLabel(item) {
    if (!item) return '';
    if (nodeMap.has(item.id)) return t('노드', 'Node');
    if (edgeMap.has(item.id)) return t('관계', 'Edge');
    if (regionMap.has(item.id)) return t('구역', 'Region');
    if (subjectMap.has(item.id)) return t('기능', 'Capability');
    if (data.rules.some(r => r.id === item.id)) return t('규칙', 'Rule');
    if (data.stateTransitions.some(s => s.id === item.id)) return t('상태 변화', 'State transition');
    return t('항목', 'Item');
  }
  function buildIssueReport(item, rawNote) {
    const counts = summarizePageTrust();
    const note = String(rawNote || '').replace(/\s+/g, ' ').trim();
    const snap = data.snapshot;
    const commit = snap.commit ? snap.commit.slice(0, 12) : t('알 수 없음', 'unknown');
    const branch = snap.branch ? ' · ' + snap.branch : '';
    const dirty = snap.workingTreeClean === false ? t(' (미커밋 변경 있음)', ' (uncommitted changes)') : '';
    const lines = [
      t('### Source to Sight 설명 오류 신고', '### Source to Sight explanation issue report'),
      t('- **대상 키**: ', '- **Subject key**: ') + data.subject.id + ' (' + data.subject.title + ' · ' + data.layer + ')',
      t('- **스냅샷**: ', '- **Snapshot**: ') + snap.repository + ' · ' + commit + branch + dirty + ' · ' + snap.generatedAt,
      t('- **분석 상태**: ', '- **Analysis status**: ') + data.analysis.status +
        ' (' + t('확정 ', 'confirmed ') + counts.confirmed + ', ' + t('추정 ', 'inferred ') + counts.inferred +
        ', ' + t('불확실 ', 'uncertain ') + counts.uncertain + ', ' + t('미해소 ', 'unresolved ') + counts.unresolved +
        ', ' + t('경고 ', 'warnings ') + counts.warnings + ')'
    ];
    if (item) {
      const label = item.label || item.plainText || item.caption || item.id;
      const trust = itemTrustKind(item);
      lines.push(t('- **선택 항목**: ', '- **Selected item**: ') + '[' + itemKindLabel(item) + '] ' + item.id + ' · ' + label + ' (' + trust + ')');
      const evs = (item.evidenceIds || []).map(id => evidenceMap.get(id)).filter(Boolean);
      if (evs.length) {
        lines.push(t('- **근거 위치**:', '- **Evidence locations**:'));
        for (const e of evs) {
          lines.push('  - ' + locationCopyText(e, evidenceSymbol(e)) + ' [' + e.kind + ' · ' + e.locationStatus + ']');
        }
      } else {
        lines.push(t('- **근거 위치**: 없음 (문맥 전용)', '- **Evidence locations**: none (context only)'));
      }
    }
    lines.push(t('- **한 줄 메모**: ', '- **One-line note**: ') +
      (note || t('(발견한 오류나 수정 제안을 한 줄로 적어 주세요)', '(Add a one-line note describing what looks inaccurate)')));
    return lines.join('\n');
  }
  function renderItemTrust(parent, item) {
    const trust = itemTrustKind(item);
    if (trust === 'context') return;
    const evs = (item.evidenceIds || []).map(id => evidenceMap.get(id)).filter(Boolean);
    const passed = evs.filter(e => e.locationStatus === 'passed').length;
    const failed = evs.length - passed;
    const locStatus = evs.length > 0 && failed === 0 ? 'passed' : 'failed';
    const trustLabel = {
      confirmed: t('확정', 'Confirmed'),
      inferred: t('추정', 'Inferred'),
      uncertain: t('불확실', 'Uncertain')
    }[trust];
    const bar = element('div', undefined, 'panel-trust');
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', t('신뢰도와 근거 요약', 'Trust and evidence summary'));
    bar.dataset.trust = trust;
    bar.dataset.evidenceCount = String(evs.length);
    bar.dataset.locationStatus = locStatus;
    bar.append(
      element('span', trustLabel, 'panel-trust-badge is-' + trust),
      element('span', t('근거 ' + evs.length + '건', evs.length + ' evidence'), 'panel-trust-chip panel-trust-count'),
      element('span',
        !evs.length ? t('⚠ 근거 없음', '⚠ No evidence') :
        failed === 0 ? t('✓ 위치 검증 ' + passed + '/' + evs.length + ' 통과', '✓ ' + passed + '/' + evs.length + ' locations verified') :
          t('⚠ 위치 미확인 ' + failed + '건 (' + passed + '/' + evs.length + ' 통과)', '⚠ ' + failed + ' unverified (' + passed + '/' + evs.length + ' passed)'),
        'panel-trust-chip panel-trust-location is-' + locStatus)
    );
    parent.append(bar);
  }
  function renderReportBox(parent, item) {
    const box = element('details', undefined, 'panel-report');
    const summary = element('summary', undefined, 'panel-report-summary');
    summary.append(element('span', t('잘못된 설명 신고', 'Report explanation issue')));
    const body = element('div', undefined, 'panel-report-body');
    const label = element('label', undefined, 'panel-report-label');
    label.append(element('span', t('한 줄 메모 (선택)', 'One-line note (optional)')));
    const input = element('input', undefined, 'panel-report-note');
    input.type = 'text';
    input.maxLength = 200;
    input.autocomplete = 'off';
    input.placeholder = t('예: 실제 코드에서는 캐시를 먼저 확인합니다', 'e.g., The code checks cache before calling the service');
    label.append(input);
    const actions = element('div', undefined, 'panel-report-actions');
    const copyBtn = element('button', t('신고 내용 복사', 'Copy report'), 'panel-report-copy');
    copyBtn.type = 'button';
    const triggerCopy = () => copy(buildIssueReport(item, input.value));
    copyBtn.addEventListener('click', triggerCopy);
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault();
        triggerCopy();
      }
    });
    const link = element('a', t('이슈 템플릿 열기 ↗', 'Open issue template ↗'), 'panel-report-link');
    link.href = ISSUE_TEMPLATE_URL;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    actions.append(copyBtn, link);
    body.append(label, actions, element('p',
      t('오프라인 문서이므로 자동 전송하지 않습니다. 복사한 내용을 저장소 이슈에 붙여 넣어 주세요.',
        'Offline page — nothing is sent automatically. Copy and paste the report into an issue.'),
      'panel-note'));
    box.append(summary, body);
    box.addEventListener('toggle', () => {
      if (box.open) box.scrollIntoView({ block: 'nearest', behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    });
    parent.append(box);
  }
  function renderTrustSummary() {
    const box = $('trust-summary');
    const counts = summarizePageTrust();
    const attention = data.analysis.status !== 'complete';
    box.replaceChildren();
    box.hidden = false;
    box.classList.toggle('is-attention', attention);
    box.dataset.analysisStatus = data.analysis.status;
    box.setAttribute('aria-label', t('분석 신뢰도 요약', 'Analysis trust summary'));
    const bar = element('div', undefined, 'trust-summary-bar');
    bar.append(element('span', t('분석 신뢰도', 'Analysis trust'), 'trust-summary-label'));
    const metrics = element('div', undefined, 'trust-summary-metrics');
    for (const [key, text, cls] of [
      ['confirmed', t('확정 ', 'Confirmed ') + counts.confirmed, counts.confirmed ? ' is-confirmed' : ''],
      ['inferred', t('추정 ', 'Inferred ') + counts.inferred, counts.inferred ? ' is-warn' : ''],
      ['uncertain', t('불확실 ', 'Uncertain ') + counts.uncertain, counts.uncertain ? ' is-warn' : ''],
      ['unresolved', t('미해소 질문 ', 'Unresolved ') + counts.unresolved, counts.unresolved ? ' is-warn' : ''],
      ['warnings', t('경고 ', 'Warnings ') + counts.warnings, counts.warnings ? ' is-warn' : '']
    ]) {
      const chip = element('span', text, 'trust-metric' + cls);
      chip.dataset.metric = key;
      metrics.append(chip);
    }
    const actions = element('div', undefined, 'trust-summary-actions');
    const reportBtn = element('button', t('신고 내용 복사', 'Copy issue report'), 'trust-report-copy');
    reportBtn.type = 'button';
    reportBtn.addEventListener('click', () => copy(buildIssueReport(selected ? itemMap.get(selected) : null, '')));
    const templateLink = element('a', t('이슈 템플릿 ↗', 'Issue template ↗'), 'trust-report-template');
    templateLink.href = ISSUE_TEMPLATE_URL;
    templateLink.target = '_blank';
    templateLink.rel = 'noopener noreferrer';
    actions.append(reportBtn, templateLink);
    bar.append(metrics, actions);
    box.append(bar);
    if (attention) {
      const callout = element('div', undefined, 'trust-summary-callout');
      callout.append(element('p',
        data.analysis.status === 'partial'
          ? t('부분 분석 안내 · 아래 미해소 항목과 경고를 함께 확인해 주세요.',
              'Partial analysis · review these open questions and warnings alongside the diagram.')
          : t('근거 부족 안내 · 확인된 근거가 부족해 설명을 완료하지 못했습니다.',
              'Insufficient evidence · not enough verified evidence to complete this explanation.'),
        'trust-callout-title'));
      const grid = element('div', undefined, 'trust-callout-grid');
      if (counts.unresolvedItems.length) {
        const group = element('div', undefined, 'trust-callout-group');
        group.append(element('strong', t('미해소 질문', 'Unresolved questions')));
        const ul = element('ul');
        for (const item of counts.unresolvedItems.slice(0, 3)) ul.append(element('li', item));
        if (counts.unresolvedItems.length > 3) {
          ul.append(element('li', t('외 ' + (counts.unresolvedItems.length - 3) + '건', '+' + (counts.unresolvedItems.length - 3) + ' more')));
        }
        group.append(ul);
        grid.append(group);
      }
      if (data.warnings.length) {
        const group = element('div', undefined, 'trust-callout-group');
        group.append(element('strong', t('경고', 'Warnings')));
        const ul = element('ul');
        for (const w of data.warnings.slice(0, 3)) ul.append(element('li', w.message));
        if (data.warnings.length > 3) {
          ul.append(element('li', t('외 ' + (data.warnings.length - 3) + '건', '+' + (data.warnings.length - 3) + ' more')));
        }
        group.append(ul);
        grid.append(group);
      }
      if (!grid.childElementCount) {
        grid.append(element('p',
          t('일부 항목이 추정이거나 근거 위치가 확인되지 않아 부분 분석 상태입니다.',
            'Some recorded items are inferred or have unverified locations; review highlighted items carefully.'),
          'trust-callout-fallback'));
      }
      callout.append(grid);
      if (data.analysis.status !== 'insufficient' && (counts.unresolvedItems.length > 3 || data.warnings.length > 0)) {
        const jump = element('button', t('전체 경고·범위 보기 ▸', 'View full warnings & scope ▸'), 'trust-summary-jump');
        jump.type = 'button';
        jump.addEventListener('click', () => {
          if (isAtlas && view === 'overview' && !$('atlas-entry').hidden) {
            if (pagedEntry()) openEntrySection('gaps');
            else focusEntry($('entry-gaps-title'));
            return;
          }
          const target = data.warnings.length ? $('warnings') : $('scope-title').parentElement;
          target.open = true;
          target.scrollIntoView({ behavior: reducedMotion.matches ? 'instant' : 'smooth' });
        });
        callout.append(jump);
      }
      box.append(callout);
    }
  }
  function primaryNodeEvidence(node) {
    if (!node || node.contextOnly) return null;
    const evs = (node.evidenceIds || []).map(id => evidenceMap.get(id)).filter(Boolean);
    const codeEvs = evs.filter(e => e.kind === 'code');
    if (!codeEvs.length) return null;
    const primary = codeEvs.find(e => e.locationStatus === 'passed') || codeEvs[0];
    const otherFailed = evs.filter(e => e !== primary && e.locationStatus === 'failed').length;
    return { primary, total: evs.length, otherFailed };
  }
  function evidenceSymbol(evidence) {
    if (!evidence || evidence.locationStatus !== 'passed') return '';
    const sym = String(evidence.symbolOrKey || '').trim();
    return sym && sym !== evidence.file ? sym : '';
  }
  function locationCopyText(evidence, symbol) {
    const base = evidence.file + ':' + evidence.startLine + '-' + evidence.endLine;
    return symbol ? base + ' · ' + symbol : base;
  }
  function renderPrimaryLocation(parent, node) {
    const info = primaryNodeEvidence(node);
    if (!info) return;
    const e = info.primary, verified = e.locationStatus === 'passed', symbol = evidenceSymbol(e);
    const box = element('section', undefined, 'node-source-location' + (verified ? '' : ' is-failed'));
    box.dataset.status = e.locationStatus;
    box.setAttribute('aria-label', t('원본 구현 위치', 'Source implementation location'));
    const head = element('div', undefined, 'node-location-head');
    head.append(element('span', verified ? t('✓ 위치 일치', '✓ Location matches') :
      t('⚠ 위치 미확인', '⚠ Location unverified'), 'evidence-status ' + e.locationStatus));
    if (info.total > 1) {
      const moreText = info.otherFailed > 0
        ? t('외 ' + (info.total - 1) + '건 · 미확인 ' + info.otherFailed,
            '+' + (info.total - 1) + ' more · ' + info.otherFailed + ' unverified')
        : t('외 ' + (info.total - 1) + '건', '+' + (info.total - 1) + ' more');
      head.append(element('span', moreText, 'node-location-more' + (info.otherFailed > 0 ? ' has-failed' : '')));
    }
    const line = element('div', undefined, 'node-location-line');
    line.append(element('span', e.file, 'node-location-file'));
    if (verified && symbol) {
      const sep1 = element('span', ' · ', 'node-location-sep');
      sep1.setAttribute('aria-hidden', 'true');
      line.append(sep1, element('span', symbol, 'node-location-symbol'));
    }
    const sep2 = element('span', ' · ', 'node-location-sep');
    sep2.setAttribute('aria-hidden', 'true');
    const lineLabel = e.startLine === e.endLine ? 'L' + e.startLine : 'L' + e.startLine + '–L' + e.endLine;
    line.append(sep2, element('span', lineLabel, 'node-location-lines'));
    const actions = element('div', undefined, 'node-location-actions');
    const copyPath = element('button', t('경로 복사', 'Copy location'), 'node-location-copy-path');
    copyPath.type = 'button';
    copyPath.addEventListener('click', () => copy(locationCopyText(e, '')));
    actions.append(copyPath);
    if (verified && symbol) {
      const copySym = element('button', t('심볼 포함 복사', 'Copy with symbol'), 'node-location-copy-symbol');
      copySym.type = 'button';
      copySym.addEventListener('click', () => copy(locationCopyText(e, symbol)));
      actions.append(copySym);
    }
    box.append(head, line);
    if (!verified) {
      box.append(element('p',
        t('위치 검증에 실패해 심볼을 확정 표시하지 않습니다. 원본 파일과 줄 범위를 확인해 주세요.',
          'Location check failed; symbol is withheld until verified against the original file.'),
        'node-location-note'));
    }
    box.append(actions);
    parent.append(box);
  }
  function evidenceSection(parent, ids) {
    if (!ids.length) return;
    parent.append(element('h3', t('확인한 위치', 'Evidence locations')));
    parent.append(element('p', t('소스 코드 본문은 표시하지 않습니다.', 'Source-code bodies are not included.'), 'panel-note'));
    for (const id of ids) {
      const e = evidenceMap.get(id);
      const block = element('div', undefined, 'evidence-item');
      const head = element('div', undefined, 'evidence-head');
      const meta = element('div', undefined, 'evidence-meta');
      meta.append(
        element('span', e.locationStatus === 'passed' ? t('✓ 위치 일치', '✓ Location matches') :
          t('⚠ 위치를 다시 확인하지 못함', '⚠ Location could not be verified'),
          'evidence-status ' + e.locationStatus),
        element('span', t('줄 ', 'Lines ') + e.startLine + '–' + e.endLine, 'evidence-lines')
      );
      const button = element('button', t('경로 복사', 'Copy location'));
      button.type = 'button';
      button.addEventListener('click', () => copy(locationCopyText(e, '')));
      head.append(meta, button);
      const sym = evidenceSymbol(e);
      const loc = element('div', undefined, 'location');
      loc.append(element('span', e.file, 'location-file'));
      if (sym) {
        const sep = element('span', ' · ', 'location-sep');
        sep.setAttribute('aria-hidden', 'true');
        loc.append(sep, element('span', sym, 'location-symbol'));
      }
      block.append(head, loc);
      if (e.locationStatus === 'failed') block.append(element('p',
        t('파일·줄 범위·내용 변경 여부를 원본에서 확인해 주세요.', 'Check the original file, line range, and source revision.'), 'evidence-note'));
      parent.append(block);
    }
  }
  function showItem(item, focus = false) {
    if (focus) stop();
    // A deliberate selection starts a new inspection, ending the previous
    // connection filter. Keep Back's camera/view history independently.
    if (focus && item.id !== focusId) focusId = null;
    selected = item.id;
    const body = $('panel-body');
    $('panel-status').replaceChildren(statusBadge(item));
    body.replaceChildren();
    const title = element('h2', item.label || item.plainText || item.caption);
    title.id = 'panel-title';
    body.append(title);
    renderItemTrust(body, item);
    if(edgeMap.has(item.id)) {
      const relation=edgePresentation(item);
      const fromNode=nodeMap.get(item.from),toNode=nodeMap.get(item.to);
      body.append(element('p',relation.typeLabel,'inspection-relation '+relation.family+(relation.uncertain?' uncertain':'')));
      if(relation.meaning)body.append(element('p',relation.meaning,'inspection-relation-hint'));
      const route=element('div',undefined,'inspection-route '+relation.family+(relation.uncertain?' uncertain':''));
      const mkEndpoint=(role,badge,target)=>{
        const btn=entryButton(undefined,()=>showItem(target,true),'inspection-route-node is-'+role);
        btn.append(element('span',badge,'inspection-route-badge'),element('strong',target.label),element('small',target.roleLabel));
        return btn;
      };
      const arrowWrap=element('div',undefined,'inspection-route-arrow');
      arrowWrap.setAttribute('aria-hidden','true');
      arrowWrap.append(element('span','↓'));
      route.append(
        mkEndpoint('from',t('출발','From'),fromNode),
        arrowWrap,
        mkEndpoint('to',t('도착','To'),toNode)
      );
      body.append(route);
    }
    if(nodeMap.has(item.id)&&!isAtlas) {
      const info=operationInfo(item),operation=element('p',undefined,'inspection-operation');
      operation.append(operationIcon(info.icon),element('strong',info.label));
      if(info.target)operation.append(element('span',info.target));
      body.append(operation);
    }
    if(nodeMap.has(item.id))renderPrimaryLocation(body,item);
    const description = edgeMap.has(item.id) ? nodeMap.get(item.from).label + ' → ' + nodeMap.get(item.to).label : item.summary;
    if (description && !edgeMap.has(item.id)) body.append(element('p', description, 'description'));
    if(nodeMap.has(item.id))renderNodeGuide(body,item);
    if(!isAtlas&&regionMap.has(item.id)) {
      const processes=element('section',undefined,'region-processes');
      processes.append(element('h3',t('세부 처리','Processing details')));
      for(const id of item.nodeIds) {
        const node=nodeMap.get(id);
        const button=entryButton('',()=>chooseNode(node),'region-process');button.dataset.nodeId=id;
        const info=operationInfo(node);
        button.append(element('strong',node.label),element('small',info.label+(info.target?' · '+info.target:' · '+node.roleLabel)));
        processes.append(button);
      }
      body.append(processes);
    }
    const reference=element('details',undefined,'node-reference');
    const refSummary=element('summary',undefined,'node-ref-summary');
    refSummary.append(element('span',t('유지보수 · 구현 위치와 근거','Maintenance · implementation and evidence')));
    if((item.evidenceIds||[]).length)refSummary.append(element('span',String(item.evidenceIds.length),'node-ref-count'));
    reference.append(refSummary);
    // Different fields can carry the same sentence. Keep distinct review notes,
    // but do not repeat text already visible in this item's title or summary.
    const normalize = text => (text || '').replace(/\s+/g,' ').trim();
    const note = normalize(item.verificationNote);
    if (note && ![title.textContent,description].some(text => normalize(text) === note)) {
      reference.append(element('p', item.verificationNote, 'evidence-note'));
    }
    if (item.actions?.length) {
      reference.append(element('h3', t('구현에서 확인할 처리', 'Implementation checkpoints')));
      const actionsWrap = element('div', undefined, 'action-list');
      for (const action of item.actions) {
        const card = element('div', undefined, 'action-card');
        const head = element('div', undefined, 'action-card-head');
        head.append(element('strong', action.plainText), statusBadge(action));
        card.append(head);
        evidenceSection(card, action.evidenceIds);
        actionsWrap.append(card);
      }
      reference.append(actionsWrap);
    }
    for (const state of data.stateTransitions.filter(s => s.subjectNodeId === item.id)) {
      const section = element('section', undefined, 'transition-section');
      section.append(element('h3', t('상태 변화', 'State change')));
      const box = element('div', undefined, 'transition');
      const flow = element('div', undefined, 'transition-flow');
      flow.append(element('span', state.from, 'transition-pill'), element('span', '→', 'transition-arrow'), element('span', state.to, 'transition-pill is-next'));
      box.append(statusBadge(state), flow, element('p', state.plainText, 'transition-summary'));
      if (state.trigger) {
        const trigger = element('div', undefined, 'transition-trigger');
        trigger.append(element('span', t('변경 조건', 'Changes when'), 'transition-trigger-label'), element('p', state.trigger));
        box.append(trigger);
      }
      if (state.verificationNote) box.append(element('p', state.verificationNote, 'evidence-note'));
      evidenceSection(box, state.evidenceIds);
      section.append(box);
      body.append(section);
    }
    if (item.condition) {
      const flow = element('div', undefined, 'inspection-rule-flow');
      const mkStage = (kind, badge, label, text) => {
        const card = element('div', undefined, 'rule-stage rule-stage-' + kind);
        const head = element('div', undefined, 'node-data-head');
        head.append(element('span', badge, 'node-data-badge'), element('h3', label));
        card.append(head, element('p', text));
        return card;
      };
      const conn = element('div', undefined, 'node-data-connector node-data-connector-out');
      conn.setAttribute('aria-hidden', 'true');
      conn.append(element('span', '↓', 'node-data-arrow'));
      flow.append(
        mkStage('when', t('조건', 'If'), t('이 조건이면', 'When'), item.condition),
        conn,
        mkStage('then', t('결과', 'Then'), t('이렇게 처리합니다', 'Then'), item.outcome)
      );
      body.append(flow);
    }
    if(isAtlas) {
      if(subjectMap.has(item.id)) {
        if(item.scope) {
          const scopeWrap = element('div', undefined, 'panel-scope-grid');
          const mkScope = (kind, badge, heading, items) => {
            if (!items?.length) return null;
            const card = element('section', undefined, 'panel-scope-card is-' + kind);
            const head = element('div', undefined, 'node-data-head');
            head.append(element('span', badge, 'node-data-badge'), element('h3', heading));
            const ul = element('ul');
            for (const entry of items) ul.append(element('li', entry));
            card.append(head, ul);
            return card;
          };
          const inc = mkScope('include', t('포함', 'In'), t('설명할 범위', 'Explanation scope'), item.scope.includes);
          const exc = mkScope('exclude', t('제외', 'Out'), t('제외하는 범위', 'Excluded'), item.scope.excludes);
          if (inc) scopeWrap.append(inc);
          if (exc) scopeWrap.append(exc);
          if (scopeWrap.childElementCount) body.append(scopeWrap);
        }
        const navigation=element('div',undefined,'capability-action');
        navigation.append(linkControl('behavior',item.link));body.append(navigation);
      } else {
        if(regionMap.has(item.id)) {
          const enter=element('button',t('이 구역 펼쳐 보기 →','Explore this region →'),'enter-region');
          enter.type='button';enter.addEventListener('click',()=>enterRegion(item.id));body.append(enter);
        }
        const owned=data.subjects.filter(s=>s.nodeId===item.id||item.nodeIds?.includes(s.nodeId));
        if(owned.length) {
          const capWrap=element('section',undefined,'panel-capabilities');
          capWrap.append(element('h3',t('이 부분의 주요 기능','Capabilities in this part')));
          for(const s of owned)capWrap.append(capabilityButton(s));
          body.append(capWrap);
        }
      }
    }
    evidenceSection(reference, item.evidenceIds || []);
    body.append(reference);
    renderReportBox(body, item);
    for (const sourceId of item.sourceIds || []) {
      const source = data.sources.find(s => s.id === sourceId);
      const a = element('a', source.title + ' · ' + source.version, 'panel-source-link');
      a.href = source.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      body.append(a);
    }
    $('focus-related').hidden = !nodeMap.has(item.id);
    if (focus) {
      returnFocus = document.activeElement;
      $('panel').classList.add('open');
      $('panel').inert = false;
      document.body.classList.add('panel-open');
      if (matchMedia('(max-width:900px)').matches) $('close-panel').focus({preventScroll:true});
      positionPanel();
      if (nodeMap.has(item.id)) revealNode(item.id,!restoringLocation);
      else if (edgeMap.has(item.id)) revealConnection(item,!restoringLocation);
      else if(subjectMap.has(item.id))revealNode(item.nodeId,!restoringLocation);
      else if(!isAtlas&&regionMap.has(item.id))revealRegion(item.id,!restoringLocation);
      else moveCamera({...readCamera(),pageTop:mapPageTop()},!restoringLocation);
    }
    updateNavigation();positionPanel();paint();
    // Reset after replacing content and sizing the flex body; otherwise the
    // browser can restore the previous evidence list's scroll anchor.
    body.scrollTop = 0;
  }
  function renderNodeGuide(parent,node) {
    const edges=data.edges.filter(edge=>edge.from===node.id||edge.to===node.id);
    const transfers=edges.filter(edge=>['passes-data','reads','writes','emits','consumes'].includes(edge.type));
    if(transfers.length) {
      const picture=element('div',undefined,'node-data-picture');
      picture.setAttribute('aria-label',t('이 처리에 들어오고 나가는 데이터','Data entering and leaving this step'));
      const buildSide=(direction,badge,label)=>{
        const box=element('div',undefined,'node-data-side node-data-'+direction);
        const matches=transfers.filter(edge=>direction==='in'?edge.to===node.id:edge.from===node.id);
        const head=element('div',undefined,'node-data-head');
        head.append(element('span',badge,'node-data-badge'),element('h3',label));
        if(matches.length)head.append(element('span',String(matches.length),'node-data-count'));
        box.append(head);
        for(const edge of matches) {
          const button=entryButton(undefined,()=>showItem(edge,true),'node-data-item');
          const peer=nodeMap.get(direction==='in'?edge.from:edge.to).label;
          const peerTag=element('span',(direction==='in'?'← ':'→ ')+peer,'node-data-peer');
          button.append(peerTag,element('strong',edge.label));
          if(edge.displayStatus!=='confirmed')button.append(statusBadge(edge));
          box.append(button);
        }
        if(!matches.length)box.append(element('p',t('기록된 연결 없음','Not recorded'),'node-data-empty'));
        return box;
      };
      const connector=direction=>{
        const wrap=element('div',undefined,'node-data-connector node-data-connector-'+direction);
        wrap.setAttribute('aria-hidden','true');
        wrap.append(element('span','↓','node-data-arrow'));
        return wrap;
      };
      const hub=element('div',undefined,'node-data-hub');
      const hubHead=element('div',undefined,'node-data-head');
      hubHead.append(element('span',t('처리','Process'),'node-data-badge'),element('span',node.roleLabel,'node-data-hub-role'));
      hub.append(hubHead,element('strong',node.label,'node-data-hub-title'));
      picture.append(
        buildSide('in',t('입력','Input'),t('받는 데이터','Receives')),
        connector('in'),
        hub,
        connector('out'),
        buildSide('out',t('결과','Output'),t('보내는 데이터','Sends'))
      );
      parent.append(picture);
    }
    const rules=data.rules.filter(rule=>rule.nodeIds.includes(node.id));
    if(rules.length) {
      const section=element('section',undefined,'node-rules');
      section.append(element('h3',t('여기서 결정되는 것','Decisions at this step')));
      for(const rule of rules) {
        const button=entryButton(rule.plainText,()=>showItem(rule,true),'node-rule');
        if(rule.displayStatus!=='confirmed')button.append(statusBadge(rule));
        section.append(button);
      }
      if(data.links.logic)section.append(linkControl('logic',data.links.logic,'“'+node.label+'”'+t('의 조건·결과 그림 열기 →',' · open condition and result pictures →'),node.id));
      parent.append(section);
    }
    const checks=edges.filter(edge=>!transfers.includes(edge));
    if(checks.length) {
      const related=element('details',undefined,'node-reference');
      const relSummary=element('summary',undefined,'node-ref-summary');
      relSummary.append(element('span',t('함께 확인할 연결','Related connections to inspect')),element('span',String(checks.length),'node-ref-count'));
      related.append(relSummary);
      for(const edge of checks) {
        const presentation=edgePresentation(edge);
        const button=entryButton(undefined,()=>showItem(edge,true),'node-related-item');
        const head=element('span',undefined,'node-related-head');
        head.append(
          element('span',nodeMap.get(edge.from).label+' → '+nodeMap.get(edge.to).label,'node-related-route'),
          element('span',presentation.typeLabel,'node-related-type '+presentation.family)
        );
        button.append(head,element('strong',edge.label));
        if(edge.displayStatus!=='confirmed')button.append(statusBadge(edge));
        related.append(button);
      }
      parent.append(related);
    }
    const tests=(node.evidenceIds||[]).filter(id=>evidenceMap.get(id)?.kind==='test');
    const testBox=element('details',undefined,'node-reference');
    const testSummary=element('summary',undefined,'node-ref-summary');
    testSummary.append(element('span',tests.length?t('변경 후 확인할 테스트 근거','Test evidence to inspect after changes'):t('테스트 연결 미기록','Test mapping not recorded')));
    if(tests.length)testSummary.append(element('span',String(tests.length),'node-ref-count'));
    testBox.append(testSummary);
    if(tests.length)evidenceSection(testBox,tests);
    testBox.append(element('p',tests.length?t('기록된 테스트 위치입니다. 테스트 통과 결과는 아닙니다.','Recorded test locations, not passing test results.'):t('이 처리와 테스트의 연결은 아직 기록되지 않았습니다.','No test mapping has been recorded for this step.'),'panel-note'));
    parent.append(testBox);
  }
  function positionPanel() {
    const panel = $('panel');
    if (!panel.classList.contains('open')) return;
    // The mobile sheet uses its own dynamic-viewport limit. Clear desktop
    // coordinates when crossing the breakpoint with the inspector still open.
    const mobile=matchMedia('(max-width:900px)').matches;
    $('panel-size').hidden=!mobile;
    $('panel-size').textContent=document.body.classList.contains('panel-expanded')?t('그림 더 보기','More map'):t('설명 확대','More explanation');
    $('panel-size').setAttribute('aria-expanded',String(document.body.classList.contains('panel-expanded')));
    if (mobile) {
      panel.style.removeProperty('left');
      panel.style.removeProperty('right');
      panel.style.removeProperty('top');
      panel.style.removeProperty('max-height');
      return;
    }
    const frame = $('canvas').parentElement.getBoundingClientRect();
    const inset = 16;
    const top = Math.max(inset, inset-frame.top);
    const bottom = Math.min(frame.height-inset, innerHeight-inset-frame.top);
    // When the map itself leaves the viewport, let its inspector leave with it.
    // Otherwise keep both the panel and its controls inside the visible map.
    const available = bottom-top;
    const maxH = Math.max(160, available >= 160 ? available :
      Math.min(frame.height-inset*2, innerHeight-inset*2));
    if (panelPosition) {
      const margin = 8;
      const maxLeft = Math.max(margin, frame.width - panel.offsetWidth - margin);
      const maxTop = Math.max(margin, frame.height - Math.min(panel.offsetHeight || maxH, maxH) - margin);
      panelPosition.left = Math.min(maxLeft, Math.max(margin, panelPosition.left));
      panelPosition.top = Math.min(maxTop, Math.max(margin, panelPosition.top));
      panel.style.left = Math.round(panelPosition.left) + 'px';
      panel.style.right = 'auto';
      panel.style.top = Math.round(panelPosition.top) + 'px';
      panel.style.maxHeight = Math.max(160, Math.min(maxH, frame.height - panelPosition.top - margin)) + 'px';
      return;
    }
    panel.style.removeProperty('left');
    panel.style.removeProperty('right');
    panel.style.top = (available >= 160 ? top : inset) + 'px';
    panel.style.maxHeight = Math.max(0, available >= 160 ? available :
      Math.min(frame.height-inset*2, innerHeight-inset*2)) + 'px';
  }
  function initializePanelDrag() {
    const panel = $('panel');
    const header = panel.querySelector('.panel-header');
    if (!header) return;
    header.title = t('드래그해서 이동 · 더블클릭으로 원래 위치','Drag to move · double-click to reset');
    let drag = null;
    const end = () => {
      if (!drag) return;
      panel.classList.remove('dragging');
      drag = null;
    };
    header.addEventListener('pointerdown', event => {
      if (event.button !== 0 || matchMedia('(max-width:900px)').matches) return;
      if (event.target.closest('button, a, input, select')) return;
      const wrap = $('canvas').parentElement.getBoundingClientRect();
      const box = panel.getBoundingClientRect();
      drag = {
        id: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        originLeft: box.left - wrap.left,
        originTop: box.top - wrap.top
      };
      panel.classList.add('dragging');
      header.setPointerCapture?.(event.pointerId);
      event.preventDefault();
    });
    header.addEventListener('pointermove', event => {
      if (!drag || event.pointerId !== drag.id) return;
      panelPosition = {
        left: drag.originLeft + (event.clientX - drag.startX),
        top: drag.originTop + (event.clientY - drag.startY)
      };
      positionPanel();
    });
    header.addEventListener('pointerup', end);
    header.addEventListener('pointercancel', end);
    header.addEventListener('dblclick', event => {
      if (matchMedia('(max-width:900px)').matches || event.target.closest('button, a')) return;
      panelPosition = null;
      positionPanel();
    });
  }
  function closePanel(restoreFocus = true) {
    finishCamera();
    panelPosition = null;
    $('panel').classList.remove('open','dragging');
    $('panel').style.removeProperty('left');
    $('panel').style.removeProperty('right');
    $('panel').inert = true;
    document.body.classList.remove('panel-open');
    if (restoreFocus && returnFocus?.isConnected) returnFocus.focus();
    syncLocation();
  }
  function wrap(text, length = 13) {
    const characters = Array.from(text);
    const lines = [];
    for (let i = 0; i < characters.length; i += length) lines.push(characters.slice(i, i + length).join(''));
    return lines.length ? lines : [''];
  }
  function operationInfo(node) {
    const operation=node.operation||{kind:'process'};
    const names={process:t('처리','Process'),receive:t('입력 받기','Receive'),validate:t('검증','Validate'),
      decide:t('조건 판단','Decision'),transform:t('변환·조립','Transform'),read:t('데이터 읽기','Read data'),
      write:t('데이터 저장','Write data'),request:t('서비스 요청','Service request'),publish:t('메시지 발행','Publish'),
      wait:t('대기','Wait'),respond:t('결과 전달','Respond'),stop:t('처리 종료','Stop')};
    let label=names[operation.kind];
    if(['read','write'].includes(operation.kind)) {
      const stores={database:t('DB','Database'),file:t('파일','File'),cache:t('캐시','Cache')};
      if(stores[operation.targetKind])label=stores[operation.targetKind]+(operation.kind==='read'?t(' 읽기',' read'):t(' 저장',' write'));
    }
    if(operation.kind==='request'&&operation.targetKind==='api')label=t('API 요청','API request');
    const icon=operation.targetKind&&['database','file','api','queue','cache'].includes(operation.targetKind)?operation.targetKind:operation.kind;
    return {...operation,label,icon};
  }
  function operationIcon(kind) {
    const drawings={
      database:['M4 6c0-4 16-4 16 0s-16 4-16 0','M4 6v12c0 4 16 4 16 0V6','M4 12c0 4 16 4 16 0'],
      file:['M6 3h8l4 4v14H6Z','M14 3v5h4','M9 12h6M9 16h6'],
      api:['M3 12h18M12 3c-6 6-6 12 0 18 6-6 6-12 0-18','M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18'],
      queue:['M3 5h14v4H3ZM5 11h14v4H5ZM7 17h14v4H7Z'],
      cache:['M4 6h16v13H4Z','M7 3h10M8 10h8M8 14h5'],
      decide:['M12 2 22 12 12 22 2 12Z','M12 7v6M12 16v1'],
      validate:['M12 3 20 6v6c0 4-5 8-8 9-3-1-8-5-8-9V6Z','m8 12 3 3 5-6'],
      transform:['M3 4h7v7H3ZM14 13h7v7h-7Z','M15 4h5v5M4 15v5h5'],
      receive:['M4 4h16v16H4Z','M4 13h5l2 3h2l2-3h5'],
      read:['M3 5h8l1 2 1-2h8v15h-8l-1 1-1-1H3Z','M12 7v14'],
      write:['M4 3h14l3 3v15H4Z','M8 3v6h9V3M8 21v-7h9v7'],
      request:['M7 4h10v16H7Z','M10 7h4M10 17h4'],
      publish:['M3 7h18v13H3Z','m3 7 9 7 9-7M7 3h10'],
      wait:['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18','M12 7v5l4 2'],
      respond:['M4 5h16v12h-7l-5 4v-4H4Z','M8 9h8M8 13h5'],
      stop:['m8 3 8 0 5 5v8l-5 5H8l-5-5V8Z','M8 8h8v8H8Z'],
      process:['M4 4h16v16H4Z','M8 8h8M8 12h8M8 16h5']
    };
    const icon=svg('svg',{class:'node-operation-icon',viewBox:'0 0 24 24','aria-hidden':'true',fill:'none',stroke:'currentColor','stroke-width':1.6,'stroke-linecap':'round','stroke-linejoin':'round'});
    for(const path of drawings[kind]||drawings.process)icon.append(svg('path',{d:path}));
    return icon;
  }
  function atlasKindIcon(kind) {
    const drawings={
      component:['m8 8-4 4 4 4','m16 8 4 4-4 4','m14 4-4 16'],
      artifact:['M6 3h8l4 4v14H6Z','M14 3v5h4','M9 12h6M9 16h6'],
      actor:['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8','M5 20a7 7 0 0 1 14 0'],
      boundary:['M3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18','M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18'],
      state:['M12 3 21 12 12 21 3 12Z','M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6']
    };
    const icon=svg('svg',{class:'atlas-kind-icon',viewBox:'0 0 24 24','aria-hidden':'true',fill:'none',stroke:'currentColor','stroke-width':1.6,'stroke-linecap':'round','stroke-linejoin':'round'});
    for(const path of drawings[kind]||drawings.component)icon.append(svg('path',{d:path}));
    return icon;
  }
  function nodeShapeKey(node) {
    if(!isAtlas&&node.operation) {
      const targetKind=node.operation.targetKind;
      if(targetKind==='database')return 'database';
      if(targetKind==='file')return 'artifact';
      if(targetKind==='queue')return 'queue';
      if(targetKind==='api'||targetKind==='service')return 'api';
      if(targetKind==='cache')return 'cache';
      if(node.operation.kind==='decide')return 'decide';
      if(node.operation.kind==='stop')return 'stop';
    }
    if(node.kind==='artifact')return 'artifact';
    if(node.kind==='actor')return 'actor';
    if(node.kind==='boundary')return 'boundary';
    if(node.kind==='state')return 'state';
    return 'component';
  }
  function roundedRectPath(x,y,w,h,r) {
    const cr=Math.min(r,w/2,h/2);
    return `M ${x+cr} ${y} H ${x+w-cr} A ${cr} ${cr} 0 0 1 ${x+w} ${y+cr} V ${y+h-cr} A ${cr} ${cr} 0 0 1 ${x+w-cr} ${y+h} H ${x+cr} A ${cr} ${cr} 0 0 1 ${x} ${y+h-cr} V ${y+cr} A ${cr} ${cr} 0 0 1 ${x+cr} ${y} Z`;
  }
  function buildNodeShape(shape,w,h,legend=false) {
    const p=legend?1.2:1.5,W=Math.max(4,w-2*p),H=Math.max(4,h-2*p);
    const frame=svg('svg',{class:legend?'legend-node '+shape:'node-shape',viewBox:`0 0 ${w} ${h}`,width:w,height:h,'aria-hidden':'true'});
    let clip='',outline='',extras=[];
    if(shape==='database') {
      const rx=W/2,ry=legend?4.2:Math.min(11,Math.max(7,Math.round(h*0.095)));
      clip=`M ${p} ${p+ry} A ${rx} ${ry} 0 0 1 ${w-p} ${p+ry} V ${h-p-ry} A ${rx} ${ry} 0 0 1 ${p} ${h-p-ry} Z`;
      outline=clip;
      const cap=`M ${p} ${p+ry} A ${rx} ${ry} 0 0 1 ${w-p} ${p+ry} A ${rx} ${ry} 0 0 1 ${p} ${p+ry} Z`;
      const rim=`M ${p} ${p+ry} A ${rx} ${ry} 0 0 0 ${w-p} ${p+ry}`;
      extras=[svg('path',{class:'node-shape-accent',d:cap}),svg('path',{class:'node-shape-detail',d:rim})];
    } else if(shape==='artifact') {
      const f=legend?7:Math.min(22,Math.max(16,Math.round(Math.min(w,h)*0.16))),r=legend?2.5:8;
      clip=`M ${p+r} ${p} H ${w-p-f} L ${w-p} ${p+f} V ${h-p-r} Q ${w-p} ${h-p} ${w-p-r} ${h-p} H ${p+r} Q ${p} ${h-p} ${p} ${h-p-r} V ${p+r} Q ${p} ${p} ${p+r} ${p} Z`;
      outline=clip;
      const flap=`M ${w-p-f} ${p} V ${p+f} H ${w-p} Z`;
      extras=[svg('path',{class:'node-shape-accent',d:flap}),svg('path',{class:'node-shape-detail',d:`M ${w-p-f} ${p} V ${p+f} H ${w-p}`})];
    } else if(shape==='queue') {
      const rx=legend?4.5:Math.min(13,Math.max(9,Math.round(w*0.045))),ry=H/2;
      clip=`M ${p+rx} ${p} H ${w-p-rx} A ${rx} ${ry} 0 0 1 ${w-p-rx} ${h-p} H ${p+rx} A ${rx} ${ry} 0 0 1 ${p+rx} ${p} Z`;
      outline=clip;
      const mouth=`M ${w-p-rx} ${p} A ${rx} ${ry} 0 0 1 ${w-p-rx} ${h-p} A ${rx} ${ry} 0 0 1 ${w-p-rx} ${p} Z`;
      const rim=`M ${w-p-rx} ${p} A ${rx} ${ry} 0 0 0 ${w-p-rx} ${h-p}`;
      extras=[svg('path',{class:'node-shape-accent',d:mouth}),svg('path',{class:'node-shape-detail',d:rim})];
    } else if(shape==='decide') {
      const c=legend?6.5:Math.min(18,Math.max(14,Math.round(w*0.065)));
      clip=`M ${p+c} ${p} H ${w-p-c} L ${w-p} ${h/2} L ${w-p-c} ${h-p} H ${p+c} L ${p} ${h/2} Z`;
      outline=clip;
    } else if(shape==='api') {
      const c=legend?5.5:14;
      clip=`M ${p+c} ${p} H ${w-p-c} L ${w-p} ${p+c} V ${h-p-c} L ${w-p-c} ${h-p} H ${p+c} L ${p} ${h-p-c} V ${p+c} Z`;
      outline=clip;
    } else if(shape==='cache') {
      const c=legend?6:16,r=legend?2:7;
      clip=`M ${p+c} ${p} H ${w-p-r} Q ${w-p} ${p} ${w-p} ${p+r} V ${h-p-c} L ${w-p-c} ${h-p} H ${p+r} Q ${p} ${h-p} ${p} ${h-p-r} V ${p+c} Z`;
      outline=clip;
    } else if(shape==='actor'||shape==='stop') {
      const r=legend?H/2:Math.min(H/2,32);
      clip=roundedRectPath(p,p,W,H,r);
      outline=clip;
      if(shape==='stop') {
        const inset=legend?2.8:4.5;
        extras=[svg('path',{class:'node-shape-detail',d:roundedRectPath(p+inset,p+inset,W-inset*2,H-inset*2,Math.max(2,r-inset))})];
      }
    } else if(shape==='boundary') {
      const r=legend?7:Math.min(H/2,20);
      clip=roundedRectPath(p,p,W,H,r);
      outline=clip;
    } else if(shape==='state') {
      const r=legend?6:16,inset=legend?2.8:4.5;
      clip=roundedRectPath(p,p,W,H,r);
      outline=clip;
      extras=[svg('path',{class:'node-shape-detail',d:roundedRectPath(p+inset,p+inset,W-inset*2,H-inset*2,Math.max(2,r-inset))})];
    } else {
      const tabW=legend?6:11,tabH=legend?4:11,tabHalf=tabW/2,r=legend?3:10;
      const bx=p+tabHalf,t1y=Math.round(h*0.3-tabH/2),t2y=Math.round(h*0.7-tabH/2);
      clip=`M ${bx+r} ${p} H ${w-p-r} Q ${w-p} ${p} ${w-p} ${p+r} V ${h-p-r} Q ${w-p} ${h-p} ${w-p-r} ${h-p} H ${bx+r} Q ${bx} ${h-p} ${bx} ${h-p-r} V ${t2y+tabH} H ${p} V ${t2y} H ${bx} V ${t1y+tabH} H ${p} V ${t1y} H ${bx} V ${p+r} Q ${bx} ${p} ${bx+r} ${p} Z`;
      outline=roundedRectPath(bx,p,w-p-bx,H,r);
      extras=[
        svg('rect',{class:'node-shape-tab',x:p,y:t1y,width:tabW,height:tabH,rx:legend?1:2}),
        svg('rect',{class:'node-shape-tab',x:p,y:t2y,width:tabW,height:tabH,rx:legend?1:2})
      ];
    }
    if(legend)frame.append(svg('path',{class:'node-shape-fill',d:outline}));
    frame.append(svg('path',{class:'node-shape-outline'+(shape==='boundary'?' node-shape-dashed':''),d:outline}));
    for(const extra of extras)frame.append(extra);
    return {svg:frame,clip};
  }
  function attachNodeShape(button,w,h) {
    const shape=button.dataset.shape||'component';
    const built=buildNodeShape(shape,w,h,false);
    const old=button.querySelector('.node-shape');
    if(old)old.remove();
    button.prepend(built.svg);
    button.style.clipPath=`path('${built.clip}')`;
  }
  function smoothPath(points) {
    if(points.length<=2)return points.map((p,i)=>(i?'L ':'M ')+p.x+' '+p.y).join(' ');
    let d='M '+points[0].x+' '+points[0].y;
    for(let i=1;i<points.length-1;i++) {
      const mx=(points[i].x+points[i+1].x)/2,my=(points[i].y+points[i+1].y)/2;
      d+=' Q '+points[i].x+' '+points[i].y+' '+mx+' '+my;
    }
    const last=points.at(-1);
    return d+' L '+last.x+' '+last.y;
  }
  function renderProcessNode(node) {
    const info=operationInfo(node),button=element('button',undefined,'node has-shape '+node.displayStatus+(isAtlas?'':' semantic-node'));
    button.type='button';button.dataset.id=node.id;button.dataset.kind=node.kind;button.dataset.shape=nodeShapeKey(node);
    button.setAttribute('aria-label',node.label+' — '+(isAtlas?'':info.label+' · ')+labels[node.displayStatus]);
    if(!isAtlas) {
      button.dataset.operationKind=info.kind;
      if(info.targetKind)button.dataset.targetKind=info.targetKind;
      const heading=element('span',undefined,'node-operation');
      heading.append(operationIcon(info.icon),element('span',info.label,'node-operation-label'));
      button.append(heading);
    } else {
      const roleRow=element('span',undefined,'atlas-node-head');
      roleRow.append(atlasKindIcon(node.kind),element('span',node.roleLabel,'node-role'));
      button.append(roleRow);
    }
    if(!isAtlas)button.append(element('span',node.roleLabel,'node-role'));
    button.append(element('span',node.label,'node-label'));
    if(!isAtlas) {
      if(info.target)button.append(element('span',t('대상 · ','Target · ')+info.target,'node-operation-target'));
      button.append(element('span',node.summary,'node-description'));
      const rules=data.rules.filter(rule=>rule.nodeIds.includes(node.id));
      button.append(element('span',rules.length?t('판단 기준 ','Decision rules: ')+rules.length+t('개 · 설명 열기',' · open explanation'):t('처리 설명 열기','Open explanation'),'node-guide-label'));
    }
    if(isAtlas||node.displayStatus!=='confirmed')button.append(element('span',labels[node.displayStatus],'node-status '+node.displayStatus));
    button.addEventListener('click',()=>{stop();showItem(node,true);});
    return button;
  }
  function arrangeProcessBoard(graph,visible,groups,layoutNodes,layoutGroups,nodeWidth) {
    const columns=$('canvas').clientWidth>=760?2:1,gap=20,padding=20;
    const width=columns*nodeWidth+(columns-1)*gap+padding*2;
    const assigned=new Set(groups.flatMap(group=>group.nodeIds));
    const sections=groups.map(group=>({group,nodes:visible.filter(node=>group.nodeIds.includes(node.id))}));
    const ungrouped=visible.filter(node=>!assigned.has(node.id));
    if(ungrouped.length)sections.push({nodes:ungrouped});
    let top=20;
    for(const section of sections) {
      let rowTop=top+(section.group?76:padding);
      for(let start=0;start<section.nodes.length;start+=columns) {
        const row=section.nodes.slice(start,start+columns);
        const height=Math.max(...row.map(node=>graph.node(layoutNodes.get(node.id)).height));
        row.forEach((node,index)=>Object.assign(graph.node(layoutNodes.get(node.id)),{
          x:20+padding+index*(nodeWidth+gap)+nodeWidth/2,y:rowTop+height/2,height}));
        rowTop+=height+gap;
      }
      const height=rowTop-top-gap+padding;
      if(section.group)Object.assign(graph.node(layoutGroups.get(section.group.id)),{x:20+width/2,y:top+height/2,width,height});
      top+=height+28;
    }
    Object.assign(graph.graph(),{width:width+40,height:top});
  }
  function draw(anchorId) {
    clearTransfer();
    const canvas = $('canvas');
    const focusedId=document.activeElement.closest?.('.node,.edge')?.dataset.id;
    const anchor = () => [...document.querySelectorAll('.node')].find(n => n.dataset.id === anchorId)?.getBoundingClientRect();
    const before = anchorId ? anchor() : null;
    const mobile = canvas.clientWidth < 600;
    const visible = visibleNodes();
    const board=processBoard();
    canvas.classList.toggle('process-board',board);
    $('connections').toggleAttribute('hidden',board);
    const layer=$('node-layer'),nodeWidth=isAtlas?220:288;
    layer.replaceChildren();
    const nodeElements=new Map(visible.map(node=>{
      const button=renderProcessNode(node);button.style.width=nodeWidth+'px';layer.append(button);return [node.id,button];
    }));
    const visibleIds = new Set(visible.map(n => n.id));
    const edges = data.edges.filter(e => visibleIds.has(e.from) && visibleIds.has(e.to));
    // Graphlib uses object keys internally. Valid IR IDs such as "constructor"
    // must not reach that namespace; keep original IDs for UI and evidence.
    const layoutNodes = new Map(visible.map((n,i) => [n.id,'s2s-node-'+i]));
    const layoutEdges = new Map(edges.map((e,i) => [e.id,'s2s-edge-'+i]));
    // The render contract guarantees disjoint primary behavior groups.
    // Preserve those same reviewed boundaries from the feature summary.
    const groups=data.regions.filter(r=>(isAtlas||r.role==='primary')&&r.nodeIds.some(id=>visibleIds.has(id)));
    const grouped=groups.length>0;
    const graph = new dagre.graphlib.Graph({multigraph:true,compound:grouped});
    // Compound groups reserve half a separation above their members. Keep
    // room for a 44px region control in either layout direction.
    graph.setGraph({rankdir:mobile ? 'TB' : 'LR', nodesep:grouped?112:46, edgesep:24, ranksep:grouped?112:86, marginx:40, marginy:38});
    graph.setDefaultEdgeLabel(() => ({}));
    for (const n of visible) {
      const height = isAtlas?Math.max(108+Math.max(0,wrap(n.label,12).length-1)*20,nodeElements.get(n.id).offsetHeight):nodeElements.get(n.id).offsetHeight;
      graph.setNode(layoutNodes.get(n.id), {width:nodeWidth, height});
    }
    const layoutGroups=new Map(groups.map((r,i)=>[r.id,'s2s-region-'+i]));
    for(const region of groups)graph.setNode(layoutGroups.get(region.id),{width:260,height:48});
    for(const region of groups)if(layoutGroups.has(region.parentId))graph.setParent(layoutGroups.get(region.id),layoutGroups.get(region.parentId));
    for(const node of visible) {
      const owner=isAtlas?regionOwner(node.id):groups.find(r=>r.nodeIds.includes(node.id));
      if(owner&&layoutGroups.has(owner.id))graph.setParent(layoutNodes.get(node.id),layoutGroups.get(owner.id));
    }
    for (const e of edges) {
      const label=edgePresentation(e).label;
      graph.setEdge(layoutNodes.get(e.from), layoutNodes.get(e.to), {width:Math.min(220, Math.max(100, Array.from(label).length * 12)),
        height:wrap(label, 16).length * 14 + 12, labelpos:'c'}, layoutEdges.get(e.id));
    }
    dagre.layout(graph);
    if(board)arrangeProcessBoard(graph,visible,groups,layoutNodes,layoutGroups,nodeWidth);
    const layout = graph.graph();
    const width = Math.max(320, layout.width || 0);
    const height = Math.max(260, layout.height || 0);
    const dx = (width - (layout.width || width)) / 2;
    const dy = (height - (layout.height || height)) / 2;
    $('stage').style.width = width + 'px';
    $('stage').style.height = height + 'px';
    const connections = $('connections');
    connections.replaceChildren();
    connections.setAttribute('width', width);
    connections.setAttribute('height', height);
    const defs = svg('defs');
    for (const family of ['normal','data','structural'])for(const uncertain of [false,true]) {
      const name=(uncertain?'uncertain-':'')+family;
      const color=uncertain?'var(--edge-warning)':{normal:'var(--edge-call)',data:'var(--edge-data)',structural:'var(--edge-dependency)'}[family];
      const marker = svg('marker', {id:'arrow-'+name, markerWidth:10, markerHeight:8, refX:9, refY:4,
        orient:'auto', markerUnits:'userSpaceOnUse', viewBox:'0 0 10 8'});
      marker.append(svg('path', family==='structural'?{d:'M 1 1 L 8 4 L 1 7',fill:'none',stroke:color,'stroke-width':1.8,'stroke-linejoin':'round'}:
        {d:'M 0 0 L 10 4 L 0 8 Z', fill:color}));
      defs.append(marker);
    }
    connections.append(defs);
    $('region-layer').replaceChildren();
    for(const region of [...groups].sort((a,b)=>regionAncestors(a).length-regionAncestors(b).length)) {
      const box=graph.node(layoutGroups.get(region.id));
      const block=element('div',undefined,'map-region '+region.displayStatus);
      block.dataset.id=region.id;
      if(groups.some(g=>g.parentId===region.id))block.classList.add('has-children');
      block.style.cssText='left:'+(box.x+dx-box.width/2)+'px;top:'+(box.y+dy-box.height/2)+'px;width:'+box.width+'px;height:'+box.height+'px';
      const label=element('button',region.label,'map-region-label');label.type='button';
      label.setAttribute('aria-label',region.label+' · '+labels[region.displayStatus]);
      label.append(element('span',labels[region.displayStatus],'map-region-status'));
      label.addEventListener('click',()=>{stop();if(!isAtlas)setView('structure');showItem(region,true);});block.append(label);$('region-layer').append(block);
    }
    for (const e of board?[]:edges) {
      const result = graph.edge({v:layoutNodes.get(e.from), w:layoutNodes.get(e.to), name:layoutEdges.get(e.id)});
      const presentation=edgePresentation(e),relation=presentation.family;
      const color=(presentation.uncertain?'uncertain-':'')+relation;
      const group = svg('g', {class:'edge '+e.displayStatus+' '+relation, tabindex:0, role:'button',
        'data-id':e.id, 'aria-label':nodeMap.get(e.from).label+' → '+nodeMap.get(e.to).label+': '+presentation.label});
      let routed = result.points;
      // Dagre 3.1.1 reserves space for self-edges, but its returned self-edge
      // points do not meet the node boundary. Route within that reserved space.
      if (e.from === e.to) {
        const box = graph.node(layoutNodes.get(e.from));
        if (graph.graph().rankdir === 'TB') {
          const right=box.x+box.width/2, outer=Math.max(right+24,result.x-result.width/2-12);
          routed=[{x:right,y:box.y-box.height/4},{x:outer-10,y:box.y-box.height/4},
            {x:outer,y:box.y},{x:outer-10,y:box.y+box.height/4},{x:right,y:box.y+box.height/4}];
        } else {
          const bottom=box.y+box.height/2, outer=Math.max(bottom+24,result.y-result.height/2-12);
          routed=[{x:box.x-box.width/4,y:bottom},{x:box.x-box.width/4,y:outer-10},
            {x:box.x,y:outer},{x:box.x+box.width/4,y:outer-10},{x:box.x+box.width/4,y:bottom}];
        }
      }
      const points = routed.map(p => ({x:p.x+dx, y:p.y+dy}));
      const path = smoothPath(points);
      group.append(svg('path', {class:'edge-hit',d:path}));
      group.append(svg('path', {class:'edge-halo',d:path,'aria-hidden':'true'}));
      group.append(svg('path', {class:'edge-path',d:path,'marker-end':'url(#arrow-'+color+')', 'data-marker':color}));
      if(e.displayStatus==='confirmed'&&movingRelations.has(e.type)) {
        group.append(svg('path', {class:'edge-flow',d:path,'aria-hidden':'true'}));
      }
      const lines = wrap(presentation.label, 16);
      group.append(svg('rect', {class:'edge-label-bg',x:result.x+dx-result.width/2-5,
        y:result.y+dy-result.height/2,width:result.width+10,height:result.height}));
      const label = svg('text', {class:'edge-label',x:result.x+dx,y:result.y+dy-(lines.length-1)*7+3});
      for (const [i,line] of lines.entries()) {
        const span = svg('tspan', {x:result.x+dx,dy:i ? 14 : 0});
        span.textContent = line; label.append(span);
      }
      group.append(label);
      group.addEventListener('click', () => {stop();showItem(e,true);});
      group.addEventListener('keydown', event => {
        if (['Enter',' '].includes(event.key)) {event.preventDefault();event.stopPropagation();stop();showItem(e,true);}
      });
      connections.append(group);
    }
    for (const n of visible) {
      const position = graph.node(layoutNodes.get(n.id));
      const button = nodeElements.get(n.id);
      button.style.cssText = 'left:'+(position.x+dx-position.width/2)+'px;top:'+
        (position.y+dy-position.height/2)+'px;width:'+position.width+'px;height:'+position.height+'px';
      attachNodeShape(button,position.width,position.height);
    }
    graphWidth = width; graphHeight = height;
    if (!laidOut) { fit(true); laidOut = true; }
    else applyZoom();
    const after = before ? anchor() : null;
    if (after) {
      canvas.scrollLeft += (after.left+after.right-before.left-before.right)/2;
      canvas.scrollTop += (after.top+after.bottom-before.top-before.bottom)/2;
    }
    updateMini();
    paint();
    if(focusedId) [...document.querySelectorAll('.node,.edge')].find(n=>n.dataset.id===focusedId)?.focus({preventScroll:true});
  }
  function currentStep() {
    return stepIndex >= 0 ? data.scenarios[scenarioIndex]?.steps[stepIndex] : null;
  }
  function stepConnection() {
    if (view !== 'flow') return null;
    const step = currentStep();
    if (!step) return null;
    if (step.edgeId) return edgeMap.get(step.edgeId);
    const previous = data.scenarios[scenarioIndex]?.steps[stepIndex-1];
    // Ordered node captions do not create calls, returns, or an event chain.
    // Use only an unambiguous, checked edge already present in that direction.
    if (nonSequential(step) || nonSequential(previous) || !previous?.nodeId || previous.nodeId === step.nodeId ||
        previous.displayStatus !== 'confirmed' || step.displayStatus !== 'confirmed') return null;
    const matches = data.edges.filter(e => e.from === previous.nodeId && e.to === step.nodeId);
    return matches.length === 1 && matches[0].displayStatus === 'confirmed' &&
      movingRelations.has(matches[0].type) ? matches[0] : null;
  }
  function clearTransfer() {
    cancelAnimationFrame(transferFrame);
    transferFrame = null;
    transferToken?.remove();
    transferToken = null;
    transferKey = null;
    document.querySelectorAll('.node.flow-arrived').forEach(n => n.classList.remove('flow-arrived'));
  }
  function canAnimateTransfer(edge) {
    const step = currentStep();
    // A named, checked dispatch/call/join can cross a parallel boundary. It
    // describes that relationship, not an order between concurrent workers.
    // Node-only captions still cannot infer a transfer across that boundary.
    const explicit = step?.edgeId === edge?.id;
    return isPlaying() && !cameraMotion && !preparingStep && !!edge && (!nonSequential(step) || explicit) && edge.displayStatus === 'confirmed' &&
      step?.displayStatus === 'confirmed' && movingRelations.has(edge.type) && !reducedMotion.matches && !document.hidden;
  }
  function syncTransfer(edge) {
    if (!canAnimateTransfer(edge)) {
      clearTransfer();
      return;
    }
    const key = scenarioIndex+':'+stepIndex+':'+edge.id;
    if (transferKey === key && transferToken?.isConnected) return;
    clearTransfer();
    const group = [...document.querySelectorAll('.edge')].find(n => n.dataset.id === edge.id);
    if (!group) return;
    const route = group.querySelector('.edge-path');
    const length = route.getTotalLength();
    if (!Number.isFinite(length) || length <= 0) return;
    transferKey = key;
    const token = svg('g', {class:'flow-token', 'aria-hidden':'true'});
    token.append(svg('circle',{class:'transfer-halo',r:10}),svg('circle',{class:'transfer-core',r:4.5}));
    group.append(token);
    transferToken = token;
    function frame(now) {
      const progress = Math.max(0,Math.min(1,elapsedStep(now)/transferDuration));
      const point = route.getPointAtLength(length*progress);
      token.setAttribute('transform','translate('+point.x+' '+point.y+')');
      token.style.opacity = String(Math.min(1,progress*12,(1-progress)*12));
      if (progress < 1) transferFrame = requestAnimationFrame(frame);
      else {
        transferFrame = null;
        const target = [...document.querySelectorAll('.node')].find(n => n.dataset.id === edge.to);
        target?.classList.add('flow-arrived');
      }
    }
    frame(performance.now());
  }
  function syncPlayback() {
    cancelAnimationFrame(playbackFrame);
    playbackFrame = null;
    const step = currentStep(), scenario = data.scenarios[scenarioIndex];
    if (view !== 'flow' || !step) return;
    const status = isPlaying() ? (cameraMotion ? t('다음 위치로 이동 중','Moving to the next focus') :
      step.execution === 'parallel' ? t('병렬 구간 설명 중','Explaining a parallel group') :
      step.execution === 'unordered' ? t('대상 순서 미정 · 설명 중','Explaining unspecified target order') :
      t('현재 단계 설명 중','Explaining this step')) : playbackState === 'complete' ? t('설명 재생 완료','Walkthrough complete') :
      playbackState === 'paused' ? t('일시 정지','Paused') : t('자동 재생 준비','Ready to play');
    $('playback-status').textContent = status;
    const progress = $('playback-progress');
    progress.setAttribute('aria-valuemax',String(scenario.steps.length));
    progress.setAttribute('aria-valuenow',String(stepIndex+1));
    progress.setAttribute('aria-valuetext',(stepIndex+1)+' / '+scenario.steps.length+' · '+status);
    // This is explanation progress, independent of whether a checked transfer
    // exists. Parallel groups must not look paused or acquire serial edges.
    function frame(now) {
      const elapsed = elapsedStep(now);
      const fraction = reducedMotion.matches ? (playbackState === 'complete' ? 1 : 0) : elapsed/stepDuration;
      $('playback-fill').style.transform = 'scaleX('+((stepIndex+fraction)/scenario.steps.length)+')';
      if (isPlaying() && !reducedMotion.matches && !document.hidden) playbackFrame = requestAnimationFrame(frame);
    }
    frame(performance.now());
  }
  function selectedProcessRegion() {
    if(isAtlas||view!=='structure')return null;
    return regionMap.get(selected)||data.regions.find(group=>
      group.role==='primary'&&group.nodeIds.includes(selectedNodeId()));
  }
  function paint() {
    const selectedRegion=selectedProcessRegion();
    const step = view === 'flow' ? currentStep() : null;
    const edge = stepConnection();
    const activeEdge = edge?.id;
    const activeNodes = new Set(edge ? [edge.from,edge.to] : step ? [step.nodeId] : []);
    const neighbors = focusId ? new Set([focusId]) : null;
    if (neighbors) for (const e of data.edges) {
      if (e.from === focusId) neighbors.add(e.to);
      if (e.to === focusId) neighbors.add(e.from);
    }
    for (const node of document.querySelectorAll('.node')) {
      node.classList.toggle('dim', !!neighbors && !neighbors.has(node.dataset.id));
      node.classList.toggle('selected',node.dataset.id === (subjectMap.get(selected)?.nodeId||selected));
      node.classList.toggle('active',activeNodes.has(node.dataset.id));
      node.classList.toggle('group-member',!!selectedRegion?.nodeIds.includes(node.dataset.id));
      node.classList.toggle('flow-origin',node.dataset.id === edge?.from);
      node.classList.toggle('flow-destination',node.dataset.id === edge?.to);
      node.classList.toggle('explaining',isPlaying() && !cameraMotion && !preparingStep && activeNodes.has(node.dataset.id) && !canAnimateTransfer(edge) && !reducedMotion.matches);
      node.setAttribute('aria-current',node.dataset.id === (edge?.to || step?.nodeId) ? 'step' : 'false');
      node.setAttribute('aria-pressed', String(node.dataset.id === (subjectMap.get(selected)?.nodeId||selected)));
    }
    const selectedNode = subjectMap.get(selected)?.nodeId || (nodeMap.has(selected) ? selected : null);
    const selectedRegionNodes = regionMap.has(selected) ? new Set(regionMap.get(selected).nodeIds) : null;
    for (const node of document.querySelectorAll('.edge')) {
      const active = node.dataset.id === activeEdge;
      const relation = edgeMap.get(node.dataset.id);
      const connected = (!!selectedNode && (relation.from === selectedNode || relation.to === selectedNode)) ||
        (!!selectedRegionNodes && (selectedRegionNodes.has(relation.from) || selectedRegionNodes.has(relation.to)));
      node.classList.toggle('dim', !!neighbors && relation.from !== focusId && relation.to !== focusId);
      node.classList.toggle('active',active || node.dataset.id === selected);
      node.classList.toggle('connected',connected);
      node.setAttribute('aria-pressed',String(active || node.dataset.id === selected));
      node.setAttribute('aria-current',active?'step':'false');
    }
    const transfer = $('flow-transfer');
    transfer.hidden = !edge;
    transfer.replaceChildren();
    if (edge) {
      const presentation=edgePresentation(edge);
      transfer.dataset.relation=presentation.family;transfer.dataset.unverified=String(presentation.uncertain);
      labelRelationDirection(transfer,nodeMap.get(edge.from).label,nodeMap.get(edge.to).label);
      transfer.append(element('span',nodeMap.get(edge.from).label,'transfer-from'),
        overviewRelationArrow(presentation,'transfer-arrow'),element('span',nodeMap.get(edge.to).label,'transfer-to'),
        element('span','· '+presentation.typeLabel+' · '+edge.label,'transfer-relation'),statusBadge(edge));
    }
    syncTransfer(edge);
    syncPlayback();
    for(const button of document.querySelectorAll('[data-capability-id]'))button.classList.toggle('active',button.dataset.capabilityId===selected);
    for(const button of $('atlas-regions').children)button.classList.toggle('active',button.dataset.regionId===regionId);
    for(const block of $('region-layer').children) {
      const active=block.dataset.id===(isAtlas?selected:selectedRegion?.id);
      block.classList.toggle('selected',active);
      block.querySelector('.map-region-label').setAttribute('aria-pressed',String(active));
    }
    updateProcessContext();
    syncLocation();
  }
  function setStep(index, preserveFocus = false) {
    const scenario = data.scenarios[scenarioIndex];
    if (!scenario) return;
    clearTimeout(timer);timer=null;
    cancelCamera();
    preparingStep = true;
    if (!preserveFocus) focusId = null;
    stepIndex = Math.max(0,Math.min(index,scenario.steps.length-1));
    stepElapsed = 0;
    if (!isPlaying()) playbackState = 'idle';
    stepStartedAt = performance.now();
    const step = scenario.steps[stepIndex];
    const edge = edgeMap.get(step.edgeId);
    const ids = edge ? [edge.from,edge.to] : [step.nodeId];
    if (!detail && ids.some(id => nodeMap.get(id)?.importance === 'detail')) {
      detail = true; $('mode').value = 'detail'; draw(edge?.from);
    }
    $('step-count').textContent = String(stepIndex+1).padStart(2,'0')+' / '+String(scenario.steps.length).padStart(2,'0');
    if($('step-picker').dataset.scenario!==scenario.id) {
      $('step-picker').replaceChildren();
      scenario.steps.forEach((item,i)=>{const option=element('option',(i+1)+'. '+item.caption);option.value=String(i);$('step-picker').append(option);});
      $('step-picker').dataset.scenario=scenario.id;
    }
    $('step-picker').value=String(stepIndex);
    $('caption').replaceChildren(document.createTextNode(step.caption+' '),statusBadge(step));
    $('step-context').replaceChildren(element('span', scenarioLabels[scenario.kind], 'path-tag'));
    if (step.branch) $('step-context').append(element('span', branchLabels[step.branch], 'path-tag'));
    if (step.execution) $('step-context').append(element('span', executionLabels[step.execution], 'path-tag'));
    $('step-condition').textContent = step.condition ? t('이 조건에서: ','When: ')+step.condition : '';
    $('step-condition').hidden = !step.condition;
    $('returns').textContent = step.returns ? '↳ '+step.returns : '';
    $('previous').disabled = stepIndex === 0;
    $('next').disabled = stepIndex === scenario.steps.length-1;
    const item=edge || nodeMap.get(step.nodeId);
    // Following a path should not open a drawer over the diagram on every
    // step. Keep an explicitly opened inspector in sync.
    if(isAtlas || $('panel').classList.contains('open'))showItem(item);
    else selected=item.id;
    preparingStep = false;
    if (view === 'flow') {
      revealStep(!restoringLocation,isPlaying() ? startStepClock : null);
    }
    paint();
  }
  function elapsedStep(now = performance.now()) {
    return isPlaying() && !cameraMotion && !preparingStep ? Math.max(0,Math.min(stepDuration,stepElapsed+(now-stepStartedAt)*playbackRate)) : stepElapsed;
  }
  function startStepClock() {
    if (!isPlaying()) return;
    stepStartedAt = performance.now();
    clearTimeout(timer);
    timer = setTimeout(advancePlayback,(stepDuration-stepElapsed)/playbackRate);
    paint();
  }
  function stop(completed = false) {
    if (isPlaying()) {
      stepElapsed = completed ? stepDuration : elapsedStep();
      playbackState = completed ? 'complete' : 'paused';
    }
    clearTimeout(timer);timer=null;
    cancelCamera();
    $('play').textContent=t('▶ 자동 재생','▶ Play');
    $('play').setAttribute('aria-pressed','false');
    paint();
  }
  function advancePlayback() {
    if (!isPlaying()) return;
    if (stepIndex >= data.scenarios[scenarioIndex].steps.length-1) stop(true);
    else setStep(stepIndex+1);
  }
  function togglePlayback() {
    if(view!=='flow'||!data.scenarios[scenarioIndex])return;
    if (isPlaying()) {stop();return;}
    const steps=data.scenarios[scenarioIndex].steps;
    if (playbackState === 'complete' || stepIndex < 0 || (stepIndex === steps.length-1 && playbackState !== 'paused')) setStep(0);
    $('play').textContent=t('Ⅱ 일시 정지','Ⅱ Pause');
    $('play').setAttribute('aria-pressed','true');
    playbackState = 'playing';
    revealStep(true,startStepClock);
    paint();
  }
  function changeSpeed() {
    const next=Number($('playback-speed').value);
    if(![1,1.5,2].includes(next))return;
    // Keep elapsed explanation time, including while paused or framing a node.
    // Speed scales the reading clock and transfer together, never the camera.
    stepElapsed=elapsedStep();
    playbackRate=next;
    document.documentElement.style.setProperty('--step-interval',(stepDuration/playbackRate)+'ms');
    if(isPlaying()&&!cameraMotion&&!preparingStep)startStepClock();
    else paint();
  }
  function revealStep(smooth, done) {
    const connection = stepConnection();
    if (connection) revealConnection(connection,smooth,done);
    else if (currentStep()?.nodeId) revealNode(currentStep().nodeId,smooth,done);
    else done?.();
  }
  function applyZoom() {
    const canvas = $('canvas');
    $('stage').style.transform = 'scale('+zoom+')';
    // Space around every graph edge lets even the last node move clear of a
    // drawer. Keep this space stable when opening/closing panels for Back.
    $('graph-space').style.width = graphWidth*zoom+2*canvas.clientWidth+'px';
    $('graph-space').style.height = graphHeight*zoom+2*canvas.clientHeight+'px';
    $('stage').style.left = canvas.clientWidth+'px';
    $('stage').style.top = canvas.clientHeight+'px';
    $('zoom-level').textContent = Math.round(zoom*100)+'%';
    $('zoom-out').disabled = zoom <= .2;
    $('zoom-in').disabled = zoom >= 2;
    updateMini();
  }
  function setZoom(value) {
    if (!graphWidth) return;
    finishCamera();
    const canvas = $('canvas'), stage = $('stage');
    const cx = (canvas.scrollLeft+canvas.clientWidth/2-stage.offsetLeft)/zoom;
    const cy = (canvas.scrollTop+canvas.clientHeight/2-stage.offsetTop)/zoom;
    zoom = Math.max(.2,Math.min(2,value));
    applyZoom();
    canvas.scrollLeft = cx*zoom+stage.offsetLeft-canvas.clientWidth/2;
    canvas.scrollTop = cy*zoom+stage.offsetTop-canvas.clientHeight/2;
    if ($('panel').classList.contains('open') && selectedNodeId()) revealNode(selectedNodeId(),false,null,true);
    updateMini();
  }
  function fit(initial = false) {
    if (!initial) finishCamera();
    const canvas = $('canvas');
    const pad = isAtlas && regionId ? 48 : 32;
    const ratio = Math.min(1,(canvas.clientWidth-pad)/graphWidth,(canvas.clientHeight-pad)/graphHeight);
    const atlasFloor = regionId ? .65 : (canvas.clientWidth < 600 ? .75 : .85);
    zoom = Math.max(initial ? (isAtlas ? atlasFloor : .9) : .2,ratio);
    applyZoom();
    canvas.scrollLeft=$('stage').offsetLeft+(graphWidth*zoom-canvas.clientWidth)/2;
    canvas.scrollTop=$('stage').offsetTop+(graphHeight*zoom-canvas.clientHeight)/2;
    if(initial&&processBoard()) {
      canvas.scrollLeft=$('stage').offsetLeft-12;
      canvas.scrollTop=$('stage').offsetTop-12;
    }
    if(initial&&(!isAtlas||(isAtlas&&!regionId&&ratio<atlasFloor))) {
      const first=visibleNodes()[0];
      const target=[...$('node-layer').children].find(node=>node.dataset.id===first?.id);
      if(target&&!processBoard()) {
        if(canvas.clientWidth<600)canvas.scrollTop=$('stage').offsetTop+target.offsetTop*zoom-36;
        else canvas.scrollLeft=$('stage').offsetLeft+target.offsetLeft*zoom-40;
      }
    }
    if ($('panel').classList.contains('open') && selectedNodeId()) revealNode(selectedNodeId());
    updateMini();
  }
  function updateMini() {
    if (!graphWidth) return;
    const mini=$('mini'), canvas=$('canvas'), stage=$('stage');
    mini.setAttribute('viewBox','0 0 '+graphWidth+' '+graphHeight);
    mini.replaceChildren();
    for (const n of document.querySelectorAll('.node')) mini.append(svg('rect',{
      x:n.offsetLeft,y:n.offsetTop,width:n.offsetWidth,height:n.offsetHeight,rx:8
    }));
    mini.append(svg('rect',{class:'viewport',x:(canvas.scrollLeft-stage.offsetLeft)/zoom,
      y:(canvas.scrollTop-stage.offsetTop)/zoom,width:canvas.clientWidth/zoom,height:canvas.clientHeight/zoom}));
  }
  function visibleFrame(pageTop = scrollY) {
    const frame=$('canvas').getBoundingClientRect();
    const shift=scrollY-pageTop;
    const area={left:Math.max(0,frame.left)+16,right:Math.min(innerWidth,frame.right)-16,
      top:Math.max(0,frame.top+shift)+16,bottom:Math.min(innerHeight,frame.bottom+shift)-16};
    if ($('panel').classList.contains('open')) {
      const panel=$('panel').getBoundingClientRect();
      if (panel.left<area.right && panel.right>area.left) {
        if (matchMedia('(max-width:900px)').matches) area.bottom=Math.min(area.bottom,panel.top-16);
        else if (!panelPosition || panel.left-area.left >= area.right-panel.right) area.right=Math.min(area.right,panel.left-16);
        else area.left=Math.max(area.left,panel.right+16);
      }
    }
    return area;
  }
  function readCamera() {
    return {left:$('canvas').scrollLeft,top:$('canvas').scrollTop,zoom,pageTop:scrollY};
  }
  function applyCamera(position) {
    if (zoom !== position.zoom) {zoom=position.zoom;applyZoom();}
    $('canvas').scrollLeft=position.left;
    $('canvas').scrollTop=position.top;
    if (Math.abs(scrollY-position.pageTop)>.5) scrollTo({top:position.pageTop,behavior:'instant'});
    positionPanel();updateMini();
  }
  function cancelCamera() {
    cancelAnimationFrame(cameraFrame);
    cameraFrame=null;cameraMotion=null;
    $('canvas').classList.remove('camera-moving');
  }
  function finishCamera(snap = false) {
    const motion=cameraMotion;
    if (!motion) return;
    cancelCamera();
    if (snap) applyCamera(motion.to);
    if (motion.done) motion.done();
    else paint();
  }
  function moveCamera(target,smooth = false,done = null) {
    cancelCamera();
    const canvas=$('canvas'),from=readCamera();
    const to={zoom:Math.max(.2,Math.min(2,target.zoom)),
      left:Math.max(0,Math.min(graphWidth*target.zoom+canvas.clientWidth,target.left)),
      top:Math.max(0,Math.min(graphHeight*target.zoom+canvas.clientHeight,target.top)),
      pageTop:Math.max(0,Math.min(document.documentElement.scrollHeight-innerHeight,target.pageTop))};
    const distance=Math.max(Math.abs(to.left-from.left),Math.abs(to.top-from.top),Math.abs(to.pageTop-from.pageTop),
      Math.abs(to.zoom-from.zoom)*Math.max(graphWidth,graphHeight));
    if (!smooth || reducedMotion.matches || document.hidden || distance<2) {
      applyCamera(to);
      if (done) done(); else paint();
      return;
    }
    const motion={from,to,done,startedAt:performance.now()};
    cameraMotion=motion;
    $('canvas').classList.add('camera-moving');
    // Frame the explanation first; the transfer and its reading time start
    // only after this movement completes. New input can cancel this job.
    clearTransfer();
    function frame(now) {
      if (cameraMotion!==motion) return;
      const progress=Math.min(1,Math.max(0,(now-motion.startedAt)/cameraDuration));
      const ease=progress*progress*(3-2*progress);
      const position={};
      for (const key of ['left','top','zoom','pageTop']) position[key]=from[key]+(to[key]-from[key])*ease;
      applyCamera(position);
      if (progress<1) cameraFrame=requestAnimationFrame(frame);
      else finishCamera(true);
    }
    cameraFrame=requestAnimationFrame(frame);
  }
  function mapPageTop() {
    const frame=$('canvas').getBoundingClientRect();
    const bottom=$('panel').classList.contains('open') && matchMedia('(max-width:900px)').matches ?
      $('panel').getBoundingClientRect().top : innerHeight;
    let pageTop=scrollY;
    if (frame.top<0 || frame.height>bottom) pageTop+=frame.top;
    else if (frame.bottom>bottom) pageTop+=frame.bottom-bottom;
    return Math.max(0,Math.min(document.documentElement.scrollHeight-innerHeight,pageTop));
  }
  function frameBounds(box,smooth,done,preserveZoom=false) {
    const canvas=$('canvas'),frame=canvas.getBoundingClientRect(),stage=$('stage');
    const pageTop=mapPageTop(),area=visibleFrame(pageTop),frameTop=frame.top+scrollY-pageTop;
    const left=frame.left+stage.offsetLeft+box.left*zoom-canvas.scrollLeft;
    const top=frameTop+stage.offsetTop+box.top*zoom-canvas.scrollTop;
    const width=(box.right-box.left)*zoom,height=(box.bottom-box.top)*zoom;
    if ((!processBoard() || preserveZoom || zoom>=.85) && left>=area.left && left+width<=area.right && top>=area.top && top+height<=area.bottom) {
      moveCamera({...readCamera(),pageTop},smooth,done);
      return;
    }
    const ratio=Math.min((area.right-area.left)/width,(area.bottom-area.top)/height,1);
    const desiredZoom=!preserveZoom && ratio>0 && ratio<1 ? zoom*ratio*.94 : zoom;
    const targetZoom=!preserveZoom && processBoard() ? Math.max(.85,desiredZoom) : Math.max(.2,desiredZoom);
    const oversized=processBoard()&&((box.bottom-box.top)*targetZoom>area.bottom-area.top||(box.right-box.left)*targetZoom>area.right-area.left);
    moveCamera({zoom:targetZoom,pageTop,
      left:oversized?stage.offsetLeft+box.left*targetZoom-(area.left-frame.left):stage.offsetLeft+(box.left+box.right)*targetZoom/2-((area.left+area.right)/2-frame.left),
      top:oversized?stage.offsetTop+box.top*targetZoom-(area.top-frameTop):stage.offsetTop+(box.top+box.bottom)*targetZoom/2-((area.top+area.bottom)/2-frameTop)},smooth,done);
  }
  function processHeadingBoxes(ids) {
    if(isAtlas)return [];
    return [...$('region-layer').children].filter(block=>
      regionMap.get(block.dataset.id).nodeIds.some(id=>ids.includes(id))).map(block=>{
        const label=block.querySelector('.map-region-label');
        return {x:block.offsetLeft+label.offsetLeft,y:block.offsetTop+label.offsetTop,
          width:label.offsetWidth,height:label.offsetHeight};
      });
  }
  function revealConnection(edge,smooth = false,done = null) {
    const nodes = [...document.querySelectorAll('.node')].filter(n => n.dataset.id === edge.from || n.dataset.id === edge.to);
    const group = [...document.querySelectorAll('.edge')].find(n => n.dataset.id === edge.id);
    if (!nodes.length) {done?.();return;}
    const boxes=nodes.map(n=>({x:n.offsetLeft,y:n.offsetTop,width:n.offsetWidth,height:n.offsetHeight}));
    if(group)boxes.push(group.querySelector('.edge-path').getBBox(),group.querySelector('.edge-label-bg').getBBox());
    boxes.push(...processHeadingBoxes([edge.from,edge.to]));
    frameBounds({left:Math.min(...boxes.map(b=>b.x)),right:Math.max(...boxes.map(b=>b.x+b.width)),
      top:Math.min(...boxes.map(b=>b.y)),bottom:Math.max(...boxes.map(b=>b.y+b.height))},smooth,done);
  }
  function revealRegion(id,smooth = false,done = null) {
    const block=[...$('region-layer').children].find(region=>region.dataset.id===id);
    if(!block){revealNode(regionMap.get(id)?.nodeIds[0],smooth,done);return;}
    // Include the complete responsibility and space for its elevation shadow,
    // rather than centering only its first processing node.
    const margin=24;
    frameBounds({left:block.offsetLeft-margin,top:block.offsetTop-margin,
      right:block.offsetLeft+block.offsetWidth+margin,
      bottom:block.offsetTop+block.offsetHeight+margin},smooth,done);
  }
  function revealNode(id,smooth = false,done = null,preserveZoom = false) {
    const target=[...document.querySelectorAll('.node')].find(n=>n.dataset.id===id);
    if (!target) {done?.();return;}
    // Manual zoom keeps the requested scale and centers the inspected node;
    // include the group heading only during automatic framing.
    const boxes=[{x:target.offsetLeft,y:target.offsetTop,width:target.offsetWidth,height:target.offsetHeight},
      ...(preserveZoom?[]:processHeadingBoxes([id]))];
    frameBounds({left:Math.min(...boxes.map(b=>b.x)),top:Math.min(...boxes.map(b=>b.y)),
      right:Math.max(...boxes.map(b=>b.x+b.width)),bottom:Math.max(...boxes.map(b=>b.y+b.height))},smooth,done,preserveZoom);
  }
  function chooseNode(node, inspection=node) {
    stop();
    if(regionId&&!visibleNodes().some(n=>n.id===node.id)){regionId=null;draw();updateNavigation();}
    if (!detail && node.importance==='detail') {detail=true;$('mode').value='detail';draw(selectedNodeId()||edgeMap.get(selected)?.to);}
    showItem(inspection,true);
  }
  function changeMode() {
    stop();detail=$('mode').value==='detail';
    if (view==='flow' && data.scenarios.length) {
      stepIndex=-1;draw();setStep(0);
      return;
    }
    const visibleIds=new Set(visibleNodes().map(n=>n.id));
    const visible=id=>visibleIds.has(id);
    if (focusId && !visible(focusId)) focusId=null;
    const edge=edgeMap.get(selected);
    if ((selectedNodeId() && !visible(selectedNodeId())) || (edge && (!visible(edge.from)||!visible(edge.to)))) {
      selected=null;closePanel(false);
    }
    draw();updateNavigation();
    if (selectedNodeId()) revealNode(selectedNodeId());
  }
  function updateNavigation() {
    $('structure').setAttribute('aria-pressed',String(view==='structure'));
    $('workflow').setAttribute('aria-pressed',String(view==='flow'));
    $('overview').classList.toggle('active',view==='structure'&&!focusId&&!regionId);
    for(const button of $('flows').children) button.classList.toggle('active',view==='flow'&&Number(button.dataset.index)===scenarioIndex);
    $('crumb').textContent = focusId ? t('연결 강조 중 · ','Connections focused · ')+nodeMap.get(focusId).label : view==='flow' ?
      data.scenarios[scenarioIndex].title : regionId?regionMap.get(regionId).label:
      isAtlas?t('프로젝트 / 전체 구성','Project / overview'):t('설명 범위 / 구성','Explanation scope / structure');
    const focused = !!focusId && focusId === selected;
    $('focus-related').textContent = focused ? t('연결 강조 해제','Clear connection focus') : t('연결된 부분에 집중','Focus on connections');
    $('focus-related').setAttribute('aria-pressed',String(focused));
    $('back').hidden=!history.length;
    if(!isAtlas) {
      $('show-connections').hidden=view!=='structure';
      $('show-connections').textContent=showConnections?t('연결선 숨기기','Hide links'):t('연결선 보기','Show links');
      $('show-connections').setAttribute('aria-pressed',String(showConnections));
      $('diagram-title').textContent=view==='flow'?t('처리 순서 따라가기','Follow the processing path'):processBoard()?t('무엇을 처리하나요?','What happens here?'):t('처리 간 연결','Connections between operations');
      $('diagram-hint').hidden=false;
      $('diagram-hint').textContent=view==='flow'?
        t('같은 구성에서 선택한 경로를 한 단계씩 강조합니다. 오류·대안 경로는 경로 선택에서 바꿀 수 있습니다.','Follow the selected path on the same diagram. Choose a path to explore errors or alternatives.'):
        processBoard()?t('처리 종류·대상·설명을 묶음별로 읽어 보세요. 실행 순서는 경로를 선택해 확인합니다.','Read each group’s operations, targets and explanations. Choose a path to follow the recorded execution order.'):
        t('선은 기록된 관계를 나타냅니다. 실행 순서는 선택한 경로에서 확인하세요.','Lines show recorded relationships. Follow a selected path for execution order.');
    }
  }
  function setView(value) {
    const previousBoard=processBoard();
    if (value !== view) focusId = null;
    stop();view=value;
    if(value==='flow'&&regionId){regionId=null;draw();}
    else if(previousBoard!==processBoard()){draw();if(view==='structure')fit(true);}
    $('player').hidden=view!=='flow'||!data.scenarios.length;
    if(view==='flow'&&(stepIndex<0||!isAtlas))setStep(Math.max(0,stepIndex));
    renderLegend();updateNavigation();paint();
  }
  function locationHash() {
    const params=new URLSearchParams({s2s:'1',subject:data.subject.id,view,detail:detail?'detail':'core',speed:String(playbackRate)});
    if(!isAtlas&&view==='structure'&&!showConnections)params.set('connections','0');
    if(isAtlas&&view==='overview') {
      if(entryQuery)params.set('q',entryQuery);
      if(entryGroup)params.set('group',entryGroup);
      if(entryAvailability)params.set('available',entryAvailability);
      if(entrySelected)params.set('feature',entrySelected);
      if(entryArea)params.set('area',entryArea);
      return '#'+params.toString();
    }
    if(view==='flow'&&currentStep()) {
      params.set('scenario',data.scenarios[scenarioIndex].id);
      params.set('step',currentStep().id);
    }
    if(selected&&itemMap.has(selected))params.set(nodeMap.has(selected)?'node':edgeMap.has(selected)?'edge':'item',selected);
    if(selected&&$('panel').classList.contains('open'))params.set('panel','1');
    if(focusId)params.set('focus',focusId);
    if(regionId)params.set('region',regionId);
    return '#'+params.toString();
  }
  function savedAtlasLocation() {
    if(view==='overview')return locationHash();
    const params=new URLSearchParams(locationHash().slice(1));
    const camera=readCamera();
    params.set('camera',JSON.stringify([camera.zoom,...[camera.left,camera.top,camera.pageTop].map(n=>Math.round(n*1000)/1000)]));
    params.set('layout',JSON.stringify(cameraLayout()));
    return '#'+params.toString();
  }
  function cameraLayout() {
    return [innerWidth,innerHeight,$('canvas').clientWidth,$('canvas').clientHeight,graphWidth,graphHeight];
  }
  function syncLocation() {
    if(!navigationReady||restoringLocation||preparingStep||data.analysis.status==='insufficient')return;
    const hash=locationHash();
    if(location.hash===hash)return;
    // replaceState avoids creating a browser Back entry for every autoplay step.
    // Restricted file viewers can still copy a link from the current state.
    try{window.history.replaceState(null,'',hash);}catch{/* Keep navigation usable when URL updates are denied. */}
    $('navigation-notice').hidden=true;
  }
  function readLocation(hash) {
    const params=new URLSearchParams(hash.slice(1));
    const entryKeys=['tab','q','group','available','feature','area'];
    const allowed=new Set(['s2s','subject','view','detail','speed','scenario','step','node','edge','item','panel','focus','region','camera','layout','connections',...entryKeys]);
    if([...params.keys()].some(key=>!allowed.has(key)||params.getAll(key).length!==1)||
      params.get('s2s')!=='1'||params.get('subject')!==data.subject.id||
      !(isAtlas?['overview','structure','flow']:['structure','flow']).includes(params.get('view'))||
      (params.has('detail')&&!['core','detail'].includes(params.get('detail')))||
      (params.has('speed')&&!['1','1.5','2'].includes(params.get('speed')))||
      (params.has('panel')&&params.get('panel')!=='1')||
      (params.has('connections')&&(isAtlas||params.get('view')!=='structure'||!['0','1'].includes(params.get('connections')))))throw new Error('Invalid location');
    const result={view:params.get('view'),detail:params.get('detail')==='detail',rate:Number(params.get('speed')||1),scenario:0,step:-1,
      item:null,panel:params.has('panel'),focus:params.get('focus'),region:params.get('region'),camera:null,layout:null,connections:params.has('connections')?params.get('connections')==='1':true};
    if(result.view==='overview') {
      if(['scenario','step','node','edge','item','panel','focus','region','camera','layout'].some(k=>params.has(k))||
        (params.has('tab')&&!['roles','files'].includes(params.get('tab')))||
        (params.get('q')||'').length>240||
        (params.has('group')&&!regionMap.has(params.get('group')))||
        (params.has('area')&&!regionMap.has(params.get('area')))||
        (params.has('available')&&!['ready','missing'].includes(params.get('available')))||
        (params.has('feature')&&!subjectMap.has(params.get('feature'))))throw new Error('Invalid overview');
      return {...result,tab:params.get('tab')||'roles',query:params.get('q')||'',group:params.get('group')||'',
        availability:params.get('available')||'',feature:params.get('feature'),area:params.get('area')};
    }
    if(entryKeys.some(k=>params.has(k)))throw new Error('Unexpected overview state');
    if(result.region&&(!isAtlas||!regionMap.has(result.region)||result.view!=='structure'))throw new Error('Missing region');
    if(params.has('camera')) {
      result.camera=JSON.parse(params.get('camera'));
      if(!isAtlas||!Array.isArray(result.camera)||result.camera.length!==4||result.camera.some(n=>typeof n!=='number'||!Number.isFinite(n)||n<0||n>1e7)||result.camera[0]<.2||result.camera[0]>2)throw new Error('Invalid camera');
    }
    if(params.has('layout')) {
      result.layout=JSON.parse(params.get('layout'));
      if(!result.camera||!Array.isArray(result.layout)||result.layout.length!==6||result.layout.some(n=>typeof n!=='number'||!Number.isFinite(n)||n<=0||n>1e7))throw new Error('Invalid camera layout');
    }
    if(result.view==='flow') {
      result.scenario=data.scenarios.findIndex(s=>s.id===params.get('scenario'));
      if(result.scenario<0)throw new Error('Missing scenario');
      result.step=params.has('step')?data.scenarios[result.scenario].steps.findIndex(s=>s.id===params.get('step')):0;
      if(result.step<0)throw new Error('Missing step');
    } else if(params.has('scenario')||params.has('step'))throw new Error('Unexpected scenario');
    const selection=['node','edge','item'].filter(key=>params.has(key));
    if(selection.length>1)throw new Error('Ambiguous selection');
    if(selection.length) {
      const key=selection[0],id=params.get(key);
      if(!(key==='node'?nodeMap:key==='edge'?edgeMap:itemMap).has(id))throw new Error('Missing item');
      result.item=id;
    }
    if(result.panel&&!result.item)throw new Error('Missing inspection');
    if(result.focus&&(!nodeMap.has(result.focus)||result.focus!==result.item))throw new Error('Missing focus');
    return result;
  }
  function restoreLocation(hash) {
    if(hash&&hash!=='#'&&!hash.startsWith('#s2s='))return;
    let restored={view:isAtlas?'overview':'structure',detail:false,rate:1,scenario:0,step:-1,item:null,panel:false,focus:null,connections:true},invalid=false;
    if(hash&&hash!=='#') {
      try{restored=readLocation(hash);}catch{invalid=true;}
    }
    restoringLocation=true;
    closeEntryContext(false);closeEntryPalette(false);
    stop();history.length=0;closePanel(false);
    selected=null;focusId=null;stepIndex=-1;stepElapsed=0;playbackState='idle';
    view=restored.view;detail=restored.detail;scenarioIndex=restored.scenario;playbackRate=restored.rate;regionId=restored.region||null;
    showConnections=restored.connections!==false;
    if(isAtlas) {
      if(view==='overview') {
        entryTab=restored.tab||'roles';entryQuery=restored.query||'';entryGroup=restored.group||'';
        entryAvailability=restored.availability||'';entrySelected=restored.feature||null;
        entryArea=restored.area||null;
        if(entrySelected)entryArea=regionOwner(subjectMap.get(entrySelected).nodeId)?.id||null;
        if(pagedEntry())entrySection=entrySelected?'feature:'+entrySelected:'overview';
        renderEntryFilters();
      }
      applyAtlasView();
    }
    if(data.analysis.status==='insufficient') {invalid=!!hash;view='structure';}
    else if(view!=='overview') {
      const inspection=itemMap.get(restored.item),edge=edgeMap.get(restored.item);
      const inspectedNodes=nodeMap.has(restored.item)?[restored.item]:subjectMap.has(restored.item)?[subjectMap.get(restored.item).nodeId]:edge?[edge.from,edge.to]:[];
      if(regionId&&inspectedNodes.some(id=>!visibleNodes().some(n=>n.id===id)))regionId=null;
      if(inspectedNodes.some(id=>nodeMap.get(id).importance==='detail'))detail=true;
      $('mode').value=detail?'detail':'core';$('scenario').value=String(scenarioIndex);
      $('playback-speed').value=String(playbackRate);
      document.documentElement.style.setProperty('--step-interval',(stepDuration/playbackRate)+'ms');
      draw();
      if(restored.step>=0)setStep(restored.step);
      if(inspection) {
        if(restored.panel)showItem(inspection,true);
        else selected=inspection.id;
      }
      focusId=restored.focus;
      if(nodeMap.has(selected))revealNode(selected);
      else if(edgeMap.has(selected))revealConnection(edgeMap.get(selected));
      else if(subjectMap.has(selected))revealNode(subjectMap.get(selected).nodeId);
      else if(!isAtlas&&regionMap.has(selected))revealRegion(selected);
      else if(view==='flow')revealStep(false);
      else fit(true);
      $('player').hidden=view!=='flow'||!data.scenarios.length;
      renderLegend();updateNavigation();paint();
      // Coordinates belong to the layout they were captured in. After a resize
      // (or for an older link without dimensions), keep the selection framed above.
      if(restored.camera&&restored.layout?.every((n,i)=>n===cameraLayout()[i])) {
        const [zoom,left,top,pageTop]=restored.camera;applyCamera({zoom,left,top,pageTop});updateMini();
      }
    }
    if(isAtlas&&view==='overview'&&entrySelected) {
      const card=entryMapTarget(entrySelected)||entryCard(entrySelected);
      if(!entryMapTarget(entrySelected))$('entry-catalog').open=true;
      card?.focus({preventScroll:true});
      // Returning to a capability restores its visible location as well as
      // its selection. Apply immediately, including under reduced motion.
      card?.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    }
    restoringLocation=false;
    syncLocation();
    $('navigation-notice').textContent=invalid?t('현재 파일에서 링크의 위치를 찾을 수 없어 기본 화면으로 열었습니다.','This location is unavailable in the current file. The default view is shown.'):'';
    $('navigation-notice').hidden=!invalid;
  }
  function visibleNodes() {
    if(!isAtlas||!regionId)return data.nodes.filter(n=>detail||n.importance==='core');
    const members=new Set(regionMap.get(regionId).nodeIds),visible=new Set(members);
    for(const e of data.edges){if(members.has(e.from))visible.add(e.to);if(members.has(e.to))visible.add(e.from);}
    return data.nodes.filter(n=>visible.has(n.id));
  }
  function rememberView() {
    history.push({focusId,selected,zoom,detail,view,scenarioIndex,stepIndex,regionId,showConnections,left:$('canvas').scrollLeft,top:$('canvas').scrollTop});
  }
  function enterRegion(id) {
    stop();rememberView();closePanel(false);regionId=id;focusId=null;selected=null;view='structure';
    $('player').hidden=true;
    draw();fit(true);updateNavigation();paint();
  }
  function capabilityButton(subject) {
    const button=element('button',subject.label,'capability-button');button.type='button';button.dataset.capabilityId=subject.id;
    button.append(element('small',subject.link.generated?t('동작 설명 준비됨','Explanation available'):t('상세 설명 미생성','Detail not generated')));
    button.addEventListener('click',()=>{
      chooseNode(nodeMap.get(subject.nodeId),subjectMap.get(subject.id));
    });return button;
  }
  function initializeAtlas() {
    if(!isAtlas)return;
    document.body.classList.add('atlas-page');$('atlas-navigation').hidden=false;$('atlas-summary').hidden=false;
    const counts=t('역할별 묶음 ','Role groups ')+data.regions.length+' · '+t('구성 요소 ','Components ')+data.nodes.length+' · '+t('주요 기능 ','Capabilities ')+data.subjects.length;
    $('atlas-summary').append(element('span',counts));
    // Count recorded, reviewed items, not repository-wide or test coverage.
    // Legacy capabilities inherit the owner's review state, as their cards do.
    const reviewed=[...data.nodes.filter(n=>!n.contextOnly),...data.regions,...subjectMap.values(),...(data.structureEntries||[])];
    const checked=reviewed.filter(item=>item.displayStatus==='confirmed').length;
    const coverage=element('span',undefined,'coverage');
    coverage.style.setProperty('--coverage',(reviewed.length?checked/reviewed.length*100:0)+'%');
    coverage.append(element('span',t('기록된 항목 확인 ','Recorded items checked ')+checked+' / '+reviewed.length,'coverage-label'));
    coverage.title=t('이 지도에 기록된 구성 요소·구역·기능·경로의 확인 비율입니다. 프로젝트 전체나 테스트 커버리지가 아닙니다.','Review status of components, regions, capabilities and paths recorded in this map; not repository-wide or test coverage.');
    $('atlas-summary').append(coverage);
    const scope=element('button',t('분석 범위와 한계 ▸','Analysis scope and limits ▸'));scope.type='button';scope.addEventListener('click',()=>{
      if(view==='overview'&&!$('atlas-entry').hidden) {
        if(pagedEntry())openEntrySection('gaps');
        else focusEntry($('entry-gaps-title'));
      }
      else {const section=$('scope-title').parentElement;section.open=true;section.scrollIntoView({behavior:reducedMotion.matches?'instant':'smooth'});}
    });$('atlas-summary').append(scope);
    $('atlas-regions-title').textContent=t('역할별 묶음','ROLE GROUPS');$('atlas-regions-title').hidden=!data.regions.length;
    $('capabilities-title').textContent=t('주요 기능','CAPABILITIES');$('capabilities-title').hidden=!data.subjects.length;
    for(const region of data.regions){const button=element('button',region.label);button.type='button';button.dataset.regionId=region.id;
      button.append(element('small',region.nodeIds.length+t('개 구성 · 펼쳐 보기',' parts · explore')));button.addEventListener('click',()=>enterRegion(region.id));$('atlas-regions').append(button);}
    for(const subject of data.subjects)$('capabilities').append(capabilityButton(subject));
    $('diagram-title').textContent=t('프로젝트를 한눈에','Explore the project');
    $('diagram-hint').textContent=t('호출·의존·데이터 관계','Calls, dependencies and data relationships');
    $('diagram-hint').hidden=false;
    if(data.subjects.every(s=>s.scope))$('regions').hidden=true;
    initializeEntry();
  }
  function applyAtlasView() {
    const home=view==='overview', usable=data.analysis.status!=='insufficient';
    $('atlas-entry').hidden=!home||!usable;
    $('workspace').hidden=home||!usable;
    document.body.classList.toggle('atlas-overview',home);
    if(home&&usable)renderEntryMap();
    if(!home||!usable){entryObserver?.disconnect();closeEntryContext(false);closeEntryPalette(false);}
    const skip=document.querySelector('.skip');
    skip.href=home?'#entry-title':'#canvas';
    skip.textContent=home?t('프로젝트 소개로 건너뛰기','Skip to project overview'):t('다이어그램으로 건너뛰기','Skip to diagram');
  }
  function openEntryDiagram(action) {
    closeEntryContext(false);closeEntryPalette(false);
    restoreLocation('#'+new URLSearchParams({s2s:'1',subject:data.subject.id,view:'structure',detail:'core',speed:'1'}));
    $('canvas').scrollIntoView({block:'center'});
    $('canvas').focus({preventScroll:true});
    if(action)action();
  }
  function entryButton(label, handler, className) {
    const button=element('button',label,className);button.type='button';
    button.addEventListener('click',handler);return button;
  }
  function entryEvidence(item) {
    const details=element('details',undefined,'entry-evidence');
    details.append(element('summary',t('근거와 확인 메모','Evidence and review note')));
    details.append(element('p',item.verificationNote));
    evidenceSection(details,item.evidenceIds);
    return details;
  }
  function entryGlyph(kind) {
    const paths={
      feature:'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z',
      input:'M14 4h6v16h-6 M3 12h12 M9 6l6 6-6 6',
      output:'M10 4H4v16h6 M9 12h12 M15 6l6 6-6 6',
      project:'M12 3l9 5-9 5-9-5z M3 12l9 5 9-5 M3 16l9 5 9-5'
    };
    const icon=svg('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.4','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'entry-icon'});
    icon.append(svg('path',{d:paths[kind]||paths.feature}));return icon;
  }
  function entryCard(id) {
    return [...$('entry-features').querySelectorAll('.feature-card')].find(card=>card.dataset.featureId===id);
  }
  function entryMapTarget(id) {
    const heading=[...$('entry-map-stage').querySelectorAll('.feature-heading[data-feature-id]')].find(node=>node.dataset.featureId===id);
    if(heading)return heading;
    return [...$('entry-map-stage').querySelectorAll('[data-feature-id]')].find(node=>node.dataset.featureId===id);
  }
  function regionAncestors(group) {
    const chain=[];
    for(let current=group;current;current=regionMap.get(current.parentId))chain.unshift(current);
    return chain;
  }
  function regionOwner(nodeId) {
    return data.regions.filter(group=>group.nodeIds.includes(nodeId)).sort((a,b)=>regionAncestors(b).length-regionAncestors(a).length)[0];
  }
  function openEntryArea(id) {
    entryArea=id||null;entrySelected=null;
    if(navigationReady&&!restoringLocation) {
      try{window.history.pushState(null,'',locationHash());}catch{/* Local file navigation remains available. */}
    }
    renderEntryMap();syncLocation();focusEntry($('entry-title'));
  }
  function areaButton(group,destination=false) {
    const label=destination?group.label+t(' 영역 보기 →',' · open area →'):group.label;
    const button=entryButton(label,()=>openEntryArea(group.id),'atlas-area-destination');
    button.dataset.openArea=group.id;return button;
  }
  function areaInterface(group) {
    const section=element('div',undefined,'atlas-area-interface');
    const contract=group.interface;
    if(contract?.example) {
      section.classList.add('atlas-area-example');
      if(group.displayStatus!=='confirmed') {
        section.append(element('p',t('근거를 다시 확인한 뒤 예시를 표시합니다.','The example will be shown after its supporting evidence is checked again.'),'atlas-area-missing'));
        return section;
      }
      section.append(element('p',t('내용을 이해하기 위한 예시','ILLUSTRATIVE EXAMPLE'),'atlas-example-caption'));
      for(const [side,key,label] of [['input','inputs',t('들어오는 것','COMES IN')],['output','outputs',t('만들어지는 것','COMES OUT')]]) {
        if(side==='output'){const arrow=element('span','→','atlas-area-arrow');arrow.setAttribute('aria-hidden','true');section.append(arrow);}
        const column=element('div',undefined,'atlas-example-column');
        column.append(element('p',label,'atlas-example-label'),element('p',contract[key].join(' + '),'atlas-example-contract'));
        column.append(areaExampleArtifact(contract.example[side]));section.append(column);
      }
      return section;
    }
    for(const [key,label] of [['inputs',t('들어오는 것','COMES IN')],['activity',t('하는 일','WHAT HAPPENS')],['outputs',t('만들어지는 것','COMES OUT')]]) {
      if(key!=='inputs'){const arrow=element('span','→','atlas-area-arrow');arrow.setAttribute('aria-hidden','true');section.append(arrow);}
      const column=element('div',undefined,'atlas-area-io atlas-area-'+key);
      column.append(element('h4',label));
      const values=key==='activity'?[contract?.activity||group.summary]:contract?.[key];
      if(values?.length) {
        const list=element('ul');for(const value of values)list.append(element('li',value));column.append(list);
      } else column.append(element('p',contract?t('기록된 항목 없음','No recorded items'):t('입출력 미기록','Inputs / outputs not recorded'),'atlas-area-missing'));
      section.append(column);
    }
    return section;
  }
  function areaExampleArtifact(artifact) {
    const box=element('div',undefined,'atlas-example-artifact');box.dataset.artifactType=artifact.type;
    const head=element('div',undefined,'atlas-example-artifact-head');
    head.append(entryGlyph(artifact.type==='request'?'input':artifact.type==='page'?'project':'feature'),element('strong',artifact.title));
    box.append(head);
    const list=element('ul');
    for(const [index,item] of artifact.items.entries()) {
      const row=element('li',item);if(artifact.type==='selection'&&index===0)row.classList.add('chosen');list.append(row);
    }
    box.append(list);return box;
  }
  function labelRelationDirection(container,from,to) {
    container.setAttribute('role','group');
    container.setAttribute('aria-label',t('출발: ','From: ')+from+t(' · 도착: ',' · To: ')+to);
  }
  function overviewRelationArrow(presentation,className='',direction='right') {
    const arrow=svg('svg',{class:'overview-relation-arrow '+className,viewBox:'0 0 36 20',width:36,height:20,'aria-hidden':'true'});
    const shaft=direction==='incoming'?'M 7 1 V 10 H 28':'M 2 10 H 28';
    arrow.append(svg('path',{class:'overview-arrow-shaft',d:shaft}),
      svg('path',{class:'overview-arrow-tip',d:presentation.family==='structural'?'M 25 5 L 32 10 L 25 15':'M 25 5 L 32 10 L 25 15 Z'}));
    return arrow;
  }
  function renderAreaConnections(group,includeIncoming=false) {
    const section=element('div',undefined,'atlas-area-connections');
    const related=element('details',undefined,'atlas-area-related');
    const relatedTitle=element('summary',t('함께 사용하는 기능·검사','Shared tools and tests'));related.append(relatedTitle);
    const members=new Set(group.nodeIds),connections=new Map();
    for(const edge of data.edges) {
      const from=members.has(edge.from),to=members.has(edge.to);
      if(from===to||(!from&&!includeIncoming))continue;
      const otherId=from?edge.to:edge.from;
      let peer=regionOwner(otherId);
      while(peer?.parentId&&peer.parentId!==group.parentId)peer=regionMap.get(peer.parentId);
      const key=[from,peer?.id||otherId,edge.type,edge.derivation==='test-example'].join('|');
      if(!connections.has(key))connections.set(key,{peer,node:nodeMap.get(otherId),outgoing:from,edges:[]});
      connections.get(key).edges.push(edge);
    }
    for(const connection of connections.values()) {
      const {peer,node,outgoing,edges}=connection,edge=edges[0];
      const structural=['depends-on','registers'].includes(edge.type),testing=edge.derivation==='test-example';
      const uncertain=edges.find(edge=>edge.displayStatus!=='confirmed');
      const presentation=edgePresentation(uncertain||edge);
      const row=element('div',undefined,'atlas-area-transfer'+(structural||testing?' dependency':''));
      row.dataset.edgeIds=JSON.stringify(edges.map(edge=>edge.id));
      row.dataset.relation=presentation.family;row.dataset.unverified=String(presentation.uncertain);
      const peerLabel=peer?.label||node.label;
      labelRelationDirection(row,outgoing?group.label:peerLabel,outgoing?peerLabel:group.label);
      const arrow=overviewRelationArrow(presentation,'atlas-area-transfer-arrow'+(outgoing&&!structural?' outgoing':''),outgoing?'right':'incoming');row.append(arrow);
      const description=element('div',undefined,'atlas-area-transfer-description');
      description.append(element('small',presentation.typeLabel+' · '+(testing?t('검사에서 사용','Used by tests'):outgoing?t('나가는 연결','OUTGOING'):t('들어오는 연결','INCOMING'))));
      description.append(element('span',[...new Set(edges.map(edge=>edge.label))].join(' · ')));
      if(uncertain)description.append(statusBadge(uncertain));
      row.append(description,peer?areaButton(peer,true):entryButton(node.label+t(' · 연결 보기',' · view connections'),()=>openEntryDiagram(()=>showItem(node,true)),'atlas-area-destination'));
      if(structural||testing) {
        related.append(row);
        if(uncertain&&!relatedTitle.querySelector('.pill'))relatedTitle.append(statusBadge(uncertain));
      } else section.append(row);
    }
    if(related.children.length>1)section.append(related);
    return section;
  }
  function renderAreaCard(group,expanded=false) {
    const card=element('article',undefined,'atlas-area-card '+group.displayStatus);card.dataset.areaId=group.id;
    card.classList.toggle('has-example',!!group.interface?.example);
    const heading=element('div',undefined,'atlas-area-heading');
    const title=element('div');
    if(group.interface?.example)title.append(element('span',group.label,'atlas-area-name'));
    const name=element('h3',group.interface?.example?group.interface.activity:group.label);
    name.id='entry-area-heading-'+group.id;name.tabIndex=-1;name.dataset.entryToc='';
    title.append(name,element('p',group.summary));
    if(group.interface?.actor)title.append(element('p',t('담당 · ','WHO · ')+group.interface.actor,'atlas-area-actor'));
    heading.append(title);
    if(group.displayStatus!=='confirmed')heading.append(statusBadge(group));
    card.append(heading,areaInterface(group));
    if(!expanded) {
      const children=data.regions.filter(child=>child.parentId===group.id);
      const capabilities=data.subjects.filter(subject=>group.nodeIds.includes(subject.nodeId));
      const footer=element('div',undefined,'atlas-area-footer');
      footer.append(element('span',t('열리는 내용 · ','OPENS · ')+(children.length?children.length+t('개 하위 영역',' subareas'):capabilities.length?capabilities.length+t('개 기능 목록',' capabilities'):group.nodeIds.length+t('개 구성 요소',' components'))));
      const action=group.interface?.entryLabel||(children.length?t('하위 영역 열기','Open subareas'):t('이 영역의 기능 목록 열기','Open this area’s capabilities'));
      const button=entryButton(action+' →',()=>openEntryArea(group.id),'atlas-area-open');button.dataset.openArea=group.id;
      footer.append(button);card.append(footer);
    }
    return card;
  }
  function scenarioTitle(scenario) {
    return scenarioLabels[scenario.kind]+' · '+scenario.title;
  }
  function initializeProcessContext() {
    if(isAtlas)return;
    const groups=data.regions.filter(group=>group.role==='primary');
    $('process-context').hidden=false;
    $('process-groups-label').textContent=t('묶음','Groups');
    $('process-groups-label').hidden=!groups.length;
    $('process-groups').setAttribute('aria-label',t('처리 묶음 선택','Choose a processing group'));
    for(const group of groups) {
      const button=element('button',group.label);
      button.type='button';button.dataset.processGroup=group.id;
      button.title=group.summary;
      if(group.displayStatus!=='confirmed')button.append(statusBadge(group));
      button.addEventListener('click',()=>{
        stop();setView('structure');detail=true;$('mode').value='detail';draw();
        showItem(group,true);
      });
      $('process-groups').append(button);
    }
    $('process-path-label').textContent=t('경로','Path');
    $('process-path-control').hidden=!data.scenarios.length;
    data.scenarios.forEach((scenario,index)=>{
      const option=element('option',scenarioTitle(scenario));option.value=index;
      $('process-path').append(option);
    });
    $('process-path').addEventListener('change',()=>{
      const next=Number($('process-path').value);
      stop();scenarioIndex=next;$('scenario').value=String(scenarioIndex);
      stepIndex=-1;setView('flow');
    });
  }
  function updateProcessContext() {
    if(isAtlas)return;
    const step=view==='flow'?currentStep():null;
    const edge=step?stepConnection():edgeMap.get(selected);
    const ids=edge?[edge.from,edge.to]:step?[step.nodeId]:selectedNodeId()?[selectedNodeId()]:[];
    for(const button of $('process-groups').children) {
      const group=regionMap.get(button.dataset.processGroup);
      const active=group.id===selected||group.nodeIds.some(id=>ids.includes(id));
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',String(active));
    }
    for(const block of $('region-layer').children) {
      const group=regionMap.get(block.dataset.id);
      block.classList.toggle('path-active',!!step&&group.nodeIds.some(id=>ids.includes(id)));
    }
    $('process-path').value=String(scenarioIndex);
    $('process-current').hidden=!step;
    const location=edge?nodeMap.get(edge.from).label+' → '+nodeMap.get(edge.to).label:step?nodeMap.get(step.nodeId).label:'';
    $('process-current').textContent=step?
      (stepIndex+1)+' / '+data.scenarios[scenarioIndex].steps.length+' · '+location+' — '+step.caption+
      (step.condition?' · '+t('조건: ','When: ')+step.condition:''):'';
  }
  function readingPath(current,componentOnly=false) {
    const path=element('ol',undefined,'reading-path');path.setAttribute('aria-label',t('설명 탐색 단계','Explanation reading stages'));
    const stages=[t('영역 선택','Choose area'),t('기능 선택','Choose capability'),t('처리 과정','Process'),t('조건·결과 그림','Condition & result pictures')];
    if(!isAtlas){stages[0]=t('프로젝트','Project');stages[1]=t('기능','Capability');}
    if(componentOnly)stages[1]=t('구성 선택','Choose component');
    for(const [index,label] of stages.entries()) {
      if(!isAtlas&&!data.links.atlas?.generated&&index<2)continue;
      const step=element('li',label);if(index===current)step.setAttribute('aria-current','step');path.append(step);
    }
    return path;
  }
  function renderComposition() {
    const section=element('section',undefined,'project-composition');
    if(!data.composition.regionIds.length)section.append(element('p',t('표시할 프로젝트 구성이 없습니다.','No project composition is available.'),'feature-lane-note'));
    const groups=element('div',undefined,'composition-groups');
    const nodeCards=new Map();
    for(const id of data.composition.regionIds) {
      const region=regionMap.get(id),group=element('section',undefined,'composition-group');group.dataset.regionId=id;
      group.classList.toggle('composition-cluster',region.nodeIds.length>2);
      const heading=element('h3',region.label);group.append(heading);
      if(region.displayStatus!=='confirmed')heading.append(statusBadge(region));
      for(const nodeId of region.nodeIds) {
        const node=nodeMap.get(nodeId);
        const box=entryButton(undefined,()=>openEntryDiagram(()=>showItem(node,true)),'composition-node');
        box.dataset.nodeId=nodeId;
        box.append(
          element('small',node.roleLabel),
          element('strong',node.label),
          element('p',node.summary),
          element('span',t('관계도에서 보기 →','View in diagram →'),'composition-node-action')
        );
        if(node.displayStatus!=='confirmed')box.append(statusBadge(node));
        nodeCards.set(nodeId,box);
        group.append(box);
      }
      groups.append(group);
    }
    section.append(groups);
    const connections=element('div',undefined,'composition-connections');
    for(const id of data.composition.edgeIds) {
      const edge=edgeMap.get(id);
      const row=entryButton(undefined,()=>openEntryDiagram(()=>showItem(edge,true)),'composition-connection');
      row.dataset.edgeId=id;
      const presentation=edgePresentation(edge);row.dataset.relation=presentation.family;row.dataset.unverified=String(presentation.uncertain);
      labelRelationDirection(row,nodeMap.get(edge.from).label,nodeMap.get(edge.to).label);
      row.append(element('strong',nodeMap.get(edge.from).label),overviewRelationArrow(presentation),element('strong',nodeMap.get(edge.to).label),element('small',presentation.label));
      if(edge.displayStatus!=='confirmed')row.append(statusBadge(edge));
      const highlight=on=>{
        nodeCards.get(edge.from)?.classList.toggle('is-linked',on);
        nodeCards.get(edge.to)?.classList.toggle('is-linked',on);
      };
      row.addEventListener('mouseenter',()=>highlight(true));
      row.addEventListener('mouseleave',()=>highlight(false));
      row.addEventListener('focus',()=>highlight(true));
      row.addEventListener('blur',()=>highlight(false));
      connections.append(row);
    }
    section.append(connections);return section;
  }
  function featureDetailLink(subject,child,group) {
    const link=element('a',undefined,group?'feature-step':'feature-open');
    const update=()=>{
      const url=new URL(subject.link.url,location.href);url.searchParams.set('s2s-atlas',savedAtlasLocation());
      const state=new URLSearchParams({s2s:'1',subject:child.subject.id,view:'structure',detail:'detail',speed:'1'});
      if(group){state.set('item',group.id);state.set('panel','1');}
      url.hash=state.toString();
      link.href=url.href;
    };
    const select=()=>{entrySelected=subject.id;updateEntrySelection();syncLocation();update();};
    update();link.addEventListener('click',select);link.addEventListener('auxclick',select);
    if(group) {
      link.dataset.groupId=group.id;
      link.append(element('strong',group.label),element('p',group.summary),element('span',t('처리 과정 열기 (02) →','Open process (02) →'),'feature-step-action'));
      if(group.displayStatus!=='confirmed')link.append(statusBadge(group));
      for(const node of child.nodes.filter(node=>group.nodeIds.includes(node.id)&&node.displayStatus!=='confirmed')) {
        const status=statusBadge(node);status.title=node.label;link.append(status);
      }
    } else link.textContent=t('처리 과정 열기 (02) →','Open process (02) →');
    return link;
  }
  function renderFeatureLane(subject,child) {
    const host=element('div',undefined,'feature-lanes');
    const groups=child.regions.filter(group=>group.role==='primary');
    if(!groups.length) {
      host.append(element('p',t('구성별 역할 요약 미기록','Responsibility summary not recorded'),'feature-lane-note'));
      return host;
    }
    const owners=new Map(groups.flatMap(group=>group.nodeIds.map(id=>[id,group])));
    const scenario=child.scenarios.find(s=>s.kind==='typical')||child.scenarios[0];
    const steps=new Map((scenario?.steps||[]).filter(step=>step.edgeId).map(step=>[step.edgeId,step]));
    const edges=child.edges.filter(edge=>owners.has(edge.from)&&owners.has(edge.to)&&owners.get(edge.from)!==owners.get(edge.to));
    const used=new Set();let lane=null;
    for(const [index,group] of groups.entries()) {
      const previous=groups[index-1];
      const incoming=edges.filter(edge=>owners.get(edge.from)===previous&&owners.get(edge.to)===group);
      const edge=incoming.length===1?incoming[0]:null,step=edge&&steps.get(edge.id);
      if(lane&&edge&&step&&!nonSequential(step)) {
        const connector=element('div',undefined,'feature-connector'+(['depends-on','registers'].includes(edge.type)?' dependency':''));connector.dataset.edgeId=edge.id;
        const presentation=edgePresentation(edge);connector.dataset.relation=presentation.family;connector.dataset.unverified=String(presentation.uncertain);
        labelRelationDirection(connector,owners.get(edge.from).label,owners.get(edge.to).label);
        connector.append(element('span',presentation.label),overviewRelationArrow(presentation));
        if(edge.displayStatus!=='confirmed')connector.append(statusBadge(edge));
        if(step.displayStatus!=='confirmed')connector.append(statusBadge(step));
        lane.append(connector);used.add(edge.id);
      } else {lane=element('div',undefined,'feature-lane');host.append(lane);}
      lane.append(featureDetailLink(subject,child,group));
    }
    const relations=element('div',undefined,'feature-relations');
    for(const edge of edges.filter(edge=>!used.has(edge.id))) {
      const row=element('div',undefined,'composition-connection');row.dataset.edgeId=edge.id;
      const presentation=edgePresentation(edge);row.dataset.relation=presentation.family;row.dataset.unverified=String(presentation.uncertain);
      labelRelationDirection(row,owners.get(edge.from).label,owners.get(edge.to).label);
      row.append(element('strong',owners.get(edge.from).label),overviewRelationArrow(presentation),element('strong',owners.get(edge.to).label),element('small',presentation.label));
      const step=steps.get(edge.id);
      if(step&&nonSequential(step))row.append(element('small',executionLabels[step.execution]));
      if(edge.displayStatus!=='confirmed')row.append(statusBadge(edge));
      if(step&&step.displayStatus!=='confirmed')row.append(statusBadge(step));
      relations.append(row);
    }
    if(relations.childElementCount)host.append(relations);
    return host;
  }
  function featureExampleRegion(subject) {
    return data.regions.filter(group=>group.nodeIds.includes(subject.nodeId)&&group.interface?.example)
      .sort((a,b)=>regionAncestors(b).length-regionAncestors(a).length||a.nodeIds.length-b.nodeIds.length)[0];
  }
  function renderFeatureOverview(subject,child,index) {
    const article=element('article',undefined,'feature-overview');article.id='feature-'+subject.id;article.dataset.subjectId=subject.id;
    const heading=element('h3',String(index+1).padStart(2,'0')+' / '+subject.label,'feature-heading');heading.tabIndex=-1;heading.dataset.featureId=subject.id;
    heading.id='entry-feature-heading-'+subject.id;heading.dataset.entryToc='';
    article.append(heading);
    if(subjectMap.get(subject.id).displayStatus!=='confirmed')article.append(statusBadge(subjectMap.get(subject.id)));
    const exampleRegion=featureExampleRegion(subject);
    const appendExample=()=>{
      if(!exampleRegion)return;
      const box=element('details',undefined,'feature-example');
      box.dataset.regionId=exampleRegion.id;
      box.append(element('summary',t('설명용 예시 · ','Illustrative example · ')+exampleRegion.label),areaInterface(exampleRegion));
      article.append(box);
    };
    if(!child) {
      article.append(element('p',subject.summary||nodeMap.get(subject.nodeId).summary,'feature-purpose'));
      appendExample();
      article.append(element('p',t('이 기능의 요청·결과와 처리 연결은 아직 준비되지 않았습니다.','This capability’s request, result and processing connections are not prepared yet.'),'feature-lane-note'));
      article.append(entryButton(t('기록된 설명 범위와 상세 요청 보기','View the recorded scope and detail request'),()=>selectEntryFeature(subject.id),'feature-open'));
      return article;
    }
    const ribbon=element('div',undefined,'feature-request');ribbon.setAttribute('aria-label',t('이 기능의 요청과 결과','This capability’s request and result'));
    for(const [key,kind,badge,label,missing] of [
      ['inputs','in',t('입력','Input'),t('들어오는 요청·데이터','Incoming request / data'),t('입력 정보 미기록','Inputs not recorded')],
      ['outputs','out',t('결과','Output'),t('만들어지는 결과','Produced result'),t('결과 정보 미기록','Outputs not recorded')]
    ]) {
      if(key==='outputs'){const arrow=element('span','→','feature-request-arrow');arrow.setAttribute('aria-hidden','true');ribbon.append(arrow);}
      const side=element('div',undefined,'feature-request-side feature-request-'+kind);
      const head=element('div',undefined,'feature-request-head');
      head.append(element('span',badge,'node-data-badge'),element('small',label));
      side.append(head,element('strong',child.summary[key].join(' + ')||missing));
      ribbon.append(side);
    }
    article.append(ribbon);
    const purpose=element('p',subject.summary||child.summary.purpose,'feature-purpose');
    article.append(purpose);
    appendExample();
    const canvas=element('div',undefined,'feature-process');
    canvas.append(renderFeatureLane(subject,child));article.append(canvas);
    // Group cards are the detail entry points. Keep a single fallback only
    // when no reviewed group exists, so the detail page remains reachable.
    if(!child.regions.some(group=>group.role==='primary')) {
      const footer=element('div',undefined,'feature-overview-footer');
      footer.append(featureDetailLink(subject,child));article.append(footer);
    }
    return article;
  }
  function renderFeatureHome(details) {
    const section=element('section',undefined,'feature-overview-home');
    section.dataset.entryPanel='overview';
    if(!data.subjects.length) {
      section.append(element('p',t('기록된 주요 기능이 없습니다.','No main capabilities are recorded.'),'entry-note'));
      return section;
    }
    const label=element('h3',t('주요 기능 살펴보기','Explore main capabilities'),'feature-home-heading');
    section.append(label);
    const grid=element('div',undefined,'feature-home-grid');
    data.subjects.forEach((subject,index)=>{
      const child=details.get(subject.id);
      const button=element('button',undefined,'feature-home-card');
      button.type='button';
      button.dataset.openFeature=subject.id;
      const top=element('div',undefined,'feature-home-card-top');
      top.append(element('span',String(index+1).padStart(2,'0'),'feature-home-num'));
      if(subjectMap.get(subject.id).displayStatus!=='confirmed')top.append(statusBadge(subjectMap.get(subject.id)));
      else if(!child)top.append(element('span',t('상세 준비 전','Detail pending'),'feature-home-tag'));
      button.append(top,element('strong',subject.label));
      button.append(element('p',subject.summary||child?.summary.purpose||nodeMap.get(subject.nodeId).summary,'feature-home-summary'));
      if(child) {
        const io=element('div',undefined,'feature-home-io');
        const row=(kind,badge,text)=>{
          const line=element('span',undefined,'feature-home-io-row is-'+kind);
          line.append(element('span',badge,'feature-home-io-tag'),element('span',text,'feature-home-io-text'));
          return line;
        };
        const arrow=element('span','↓','feature-home-arrow');
        arrow.setAttribute('aria-hidden','true');
        io.append(
          row('in',t('입력','IN'),child.summary.inputs.join(' + ')||t('입력 미기록','Inputs not recorded')),
          arrow,
          row('out',t('결과','OUT'),child.summary.outputs.join(' + ')||t('결과 미기록','Outputs not recorded'))
        );
        button.append(io);
      }
      button.append(element('span',t('기능 요약 보기 →','View summary →'),'feature-home-action'));
      button.addEventListener('click',()=>openEntrySection('feature:'+subject.id));
      grid.append(button);
    });
    section.append(grid);
    return section;
  }
  function applyEntrySection({focus=false}={}) {
    if(!pagedEntry())return;
    const validFeatures=new Set(data.subjects.map(s=>'feature:'+s.id));
    const valid=new Set(['overview','composition','catalog','files','gaps',
      ...(data.scenarios.length?['recorded-flow']:[]),
      ...(data.rules.length?['recorded-cautions']:[]),
      ...validFeatures]);
    if(!valid.has(entrySection))entrySection='overview';
    const isFeature=entrySection.startsWith('feature:');
    $('entry-purpose').hidden=entrySection!=='overview';
    const stage=$('entry-map-stage');
    const inStage=entrySection==='overview'||entrySection==='composition'||isFeature;
    $('entry-map').hidden=!inStage;
    for(const panel of stage.querySelectorAll(':scope > [data-entry-panel]')) {
      panel.hidden=panel.dataset.entryPanel!==entrySection;
    }
    $('entry-catalog').hidden=entrySection!=='catalog';
    if(entrySection==='catalog')$('entry-catalog').open=true;
    $('entry-recorded-flow').hidden=entrySection!=='recorded-flow'||!data.scenarios.length;
    $('entry-recorded-cautions').hidden=entrySection!=='recorded-cautions'||!data.rules.length;
    $('entry-files-section').hidden=entrySection!=='files';
    if(entrySection==='files')$('entry-files-section').open=true;
    $('entry-gaps').hidden=entrySection!=='gaps';
    const titles={
      overview:t('개요','Overview'),
      composition:t('프로젝트 구성','Project composition'),
      'recorded-flow':t('기록된 처리 흐름','Recorded processing flow'),
      'recorded-cautions':t('기록된 판단 기준과 주의사항','Recorded rules and cautions'),
      catalog:t('기능 필터·비교','Filter & compare'),
      files:t('패키지·폴더 구조','Packages and folders'),
      gaps:t('분석 범위와 한계','Analysis scope and open questions')
    };
    $('entry-title').textContent=isFeature?t('주요 기능','Main capabilities'):titles[entrySection];
    for(const item of entryTocTargets) {
      const active=item.section===entrySection;
      item.button.parentElement.classList.toggle('current',active);
      if(active)item.button.setAttribute('aria-current','location');
      else item.button.removeAttribute('aria-current');
    }
    if(focus) {
      const target=isFeature?stage.querySelector(`[data-entry-panel="${CSS.escape(entrySection)}"] .feature-heading`):
        entrySection==='composition'?stage.querySelector('[data-entry-panel="composition"] .entry-panel-title'):
        entrySection==='overview'?$('title'):
        entrySection==='catalog'?$('entry-catalog-title'):
        entrySection==='files'?$('entry-files-title'):
        entrySection==='gaps'?$('entry-gaps-title'):
        entrySection==='recorded-flow'?$('entry-recorded-flow-title'):
        entrySection==='recorded-cautions'?$('entry-recorded-cautions-title'):$('entry-title');
      if(target) {
        if(!target.matches('summary')&&!target.hasAttribute('tabindex'))target.tabIndex=-1;
        focusEntry(target);
      }
    }
  }
  function openEntrySection(section,{focus=true,sync=true}={}) {
    if(!pagedEntry())return;
    closeEntryContext(false);closeEntryPalette(false);
    entrySection=section;
    if(section.startsWith('feature:')) {
      entrySelected=section.slice(8);
    } else if(sync) {
      entrySelected=null;
    }
    updateEntrySelection();
    applyEntrySection({focus});
    if(sync)syncLocation();
  }
  function renderFeatureProject(stage) {
    entryArea=null;document.body.classList.add('feature-project');document.body.classList.remove('atlas-scoped');
    $('entry-area-breadcrumb').replaceChildren();
    const journey=element('ol',undefined,'reading-path feature-journey');
    journey.setAttribute('aria-label',t('문서 탐색 단계','Documentation stages'));
    [
      [t('01 프로젝트 지도','01 Project map'),true],
      [t('02 기능별 처리 과정','02 Capability process'),false],
      [t('03 조건·결과 그림','03 Condition & result pictures'),false]
    ].forEach(([label,current])=>{
      const step=element('li',label);
      if(current)step.setAttribute('aria-current','step');
      journey.append(step);
    });
    $('entry-reading-path').replaceChildren(journey);
    const projectIo=document.querySelector('.entry-project-io');
    if(projectIo)projectIo.open=true;
    const details=new Map((data.featureDetails||[]).map(child=>[child.subject.id,child]));
    stage.append(renderFeatureHome(details));
    data.subjects.forEach((subject,index)=>{
      const article=renderFeatureOverview(subject,details.get(subject.id),index);
      article.dataset.entryPanel='feature:'+subject.id;
      const pager=element('nav',undefined,'feature-pager');
      pager.setAttribute('aria-label',t('기능 간 이동','Navigate capabilities'));
      pager.append(entryButton(t('← 개요로','← Overview'),()=>openEntrySection('overview'),'feature-pager-home'));
      const pair=element('div',undefined,'feature-pager-steps');
      const prev=data.subjects[index-1],next=data.subjects[index+1];
      if(prev)pair.append(entryButton('← '+prev.label,()=>openEntrySection('feature:'+prev.id)));
      if(next)pair.append(entryButton(next.label+' →',()=>openEntrySection('feature:'+next.id)));
      pager.append(pair);
      article.append(pager);
      stage.append(article);
    });
    const compositionPanel=element('section',undefined,'feature-composition-panel');
    compositionPanel.dataset.entryPanel='composition';
    const compHead=element('div',undefined,'composition-panel-head');
    const compHeading=element('h3',t('실행 환경·패키지·저장소 구성','Architecture and component composition'),'entry-panel-title');
    compHeading.id='entry-composition-title';compHeading.tabIndex=-1;
    compHead.append(compHeading,entryButton(t('전체 관계도 캔버스로 보기 ↗','Open interactive diagram ↗'),()=>openEntryDiagram(),'composition-open-diagram'));
    compositionPanel.append(compHead,renderComposition());
    stage.append(compositionPanel);
    updateEntrySelection();
    renderToc();
    applyEntrySection({focus:false});
  }
  function renderEntryMap() {
    if(!isAtlas||data.analysis.status==='insufficient')return;
    const stage=$('entry-map-stage');stage.replaceChildren();
    if(data.composition){renderFeatureProject(stage);return;}
    const current=regionMap.get(entryArea);
    document.body.classList.toggle('atlas-scoped',!!current);
    const breadcrumb=$('entry-area-breadcrumb');breadcrumb.replaceChildren();
    breadcrumb.setAttribute('aria-label',t('현재 영역 경로','Current area path'));
    const root=entryButton(t('프로젝트 전체','Whole project'),()=>openEntryArea(null));
    if(!current){root.disabled=true;root.setAttribute('aria-current','page');}
    breadcrumb.append(root);
    for(const group of regionAncestors(current)) {
      const separator=element('span','/');separator.setAttribute('aria-hidden','true');breadcrumb.append(separator);
      const button=areaButton(group);
      if(group.id===entryArea){button.disabled=true;button.setAttribute('aria-current','page');}
      breadcrumb.append(button);
    }
    const children=data.regions.filter(group=>(group.parentId||null)===(entryArea||null));
    const capabilities=current?data.subjects.filter(subject=>current.nodeIds.includes(subject.nodeId)):[];
    const componentOnly=!!current&&!children.length&&!capabilities.length;
    $('entry-title').textContent=current?current.label+' · '+(children.length?t('하위 영역 선택','Choose a subarea'):componentOnly?t('구성 선택','Choose a component'):t('기능 선택','Choose a capability')):t('프로젝트는 어떤 영역으로 구성되어 있나요?','What areas make up the project?');
    $('entry-reading-path').replaceChildren(readingPath(current?1:0,componentOnly));
    const support=element('details',undefined,'atlas-area-support');support.append(element('summary',t('공통 지원 영역','Shared support areas')));
    let supportCount=0;
    for(const group of children) {
      const supporting=group.role==='support'||(!group.role&&group.nodeIds.every(id=>nodeMap.get(id).importance==='detail'));
      const target=supporting?support:stage;
      target.append(renderAreaCard(group),renderAreaConnections(group));
      if(supporting)supportCount++;
    }
    if(supportCount)stage.append(support);
    const grouped=new Set(children.flatMap(group=>group.nodeIds));
    const nodes=data.nodes.filter(node=>(current?current.nodeIds.includes(node.id):!regionOwner(node.id))&&!grouped.has(node.id));
    if(nodes.length) {
      const section=element('section',undefined,'atlas-area-features');
      section.append(element('h3',current?(componentOnly?t('어떤 구성을 살펴볼까요?','Which component would you like to inspect?'):t('어떤 기능의 처리 과정을 볼까요?','Which capability would you like to understand?')):t('개별 구성','Individual components')));
      const list=element('div',undefined,'atlas-feature-list');
      for(const node of nodes)list.append(entryNodeControl(node));
      section.append(list);stage.append(section);
    }
    if(current) {
      const context=element('details',undefined,'atlas-area-context');
      const summary=element('summary',current.label+t('의 역할·입출력·다른 영역과의 연결 다시 보기',' · review its role, inputs, outputs and connections'));
      if(current.displayStatus!=='confirmed'){summary.append(statusBadge(current));context.open=true;}
      context.append(summary,renderAreaCard(current,true),renderAreaConnections(current,true));stage.append(context);
    }
    if(!children.length&&!nodes.length&&!current)stage.append(element('p',t('기록된 영역과 구성이 없습니다.','No areas or components are recorded.'),'entry-note'));
    updateEntrySelection();
    renderToc();
  }
  function entryNodeControl(node) {
    const capabilities=data.subjects.filter(subject=>subject.nodeId===node.id);
    const subject=capabilities.length===1?capabilities[0]:null,ready=subject?.link.generated;
    const button=ready?linkControl('behavior',subject.link):entryButton(undefined,()=>{
      if(subject)selectEntryFeature(subject.id);else openEntryDiagram(()=>showItem(node,true));
    });
    const status=subject?subjectMap.get(subject.id):node;
    button.replaceChildren();button.className='atlas-feature-link '+status.displayStatus;button.dataset.nodeId=node.id;
    if(subject) {
      button.dataset.featureId=subject.id;
      const select=()=>{entrySelected=subject.id;updateEntrySelection();syncLocation();};
      button.addEventListener('click',select,{capture:true});button.addEventListener('auxclick',select,{capture:true});
    }
    button.append(element('strong',node.label),element('span',node.summary,'atlas-feature-summary'));
    const action=ready?t('이 기능의 처리 과정 열기 →','Open this capability’s process →'):subject?t('설명 범위·상세 요청 보기 →','View scope and request details →'):t('연결·코드 위치 패널 열기 →','Open connections and code locations →');
    button.append(element('span',action,'atlas-feature-action'));
    if(status.displayStatus!=='confirmed')button.append(statusBadge(status));
    button.setAttribute('aria-label',node.label+' · '+node.roleLabel+' · '+action+' · '+labels[status.displayStatus]);
    return button;
  }
  function entryPaths(nodeId) {
    return (data.structureEntries||[]).filter(entry=>entry.nodeIds.includes(nodeId));
  }
  function entryLandmark(nodeId) {
    return entryPaths(nodeId).filter(entry=>entry.path!=='.').sort((a,b)=>
      (a.kind==='file')-(b.kind==='file')||a.path.split('/').length-b.path.split('/').length||a.path.localeCompare(b.path))[0];
  }
  function openEntryPath(id) {
    const item=[...$('entry-files').querySelectorAll('.entry-tree-item')].find(el=>el.dataset.structureId===id);
    if(!item)return;
    closeEntryContext(false);closeEntryPalette(false);
    if(pagedEntry())openEntrySection('files',{focus:false,sync:false});
    $('entry-files-section').open=true;
    for(let parent=item;parent&&parent!==$('entry-files');parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;
    focusEntry(item.querySelector('summary'));
  }
  function renderEntrySummary() {
    const summary=$('entry-summary');summary.replaceChildren();
    summary.setAttribute('aria-label',t('프로젝트의 입력과 결과 · 실행 순서가 아닙니다','Project inputs and outputs · not execution order'));
    summary.hidden=!data.composition&&!data.summary.inputs.length&&!data.summary.outputs.length;
    for(const [key,label,kind,missing] of [
      ['inputs',t('들어오는 것','INPUT'),'input',t('입력 정보 미기록','Inputs not recorded')],
      ['outputs',t('만들어지는 것','OUTPUT'),'output',t('결과 정보 미기록','Outputs not recorded')]
    ]) {
      if(key==='outputs') {
        const center=element('div',undefined,'entry-io-center');
        center.append(entryGlyph('project'),element('span',t('이 프로젝트','This project')));summary.append(center);
      }
      const box=element('div',undefined,'entry-io');
      const heading=element('p',label,'entry-io-label');heading.prepend(entryGlyph(kind));box.append(heading);
      const values=element('ul');
      for(const value of data.summary[key])values.append(element('li',value));
      if(!values.childElementCount)values.append(element('li',missing));
      box.append(values);summary.append(box);
    }
    const limits=[...new Set([...data.warnings.filter(w=>w.severity==='high').map(w=>w.message),...data.analysis.unresolved,...data.summary.limitations])];
    const alerts=$('entry-alerts');alerts.replaceChildren();alerts.hidden=!limits.length;
    if(limits.length) {
      alerts.append(element('span',t('분석 범위','ANALYSIS SCOPE'),'entry-alert-label'),element('p',limits[0]));
      if(!pagedEntry()) {
        alerts.append(entryButton(t('분석 범위 보기','Review scope'),()=>focusEntry($('entry-gaps-title'))));
      }
    }
  }
  function renderEntryFilters() {
    $('entry-search').value=entryQuery;$('entry-group').value=entryGroup;$('entry-availability').value=entryAvailability;
    const query=entryQuery.trim().toLocaleLowerCase();
    const matches=data.subjects.filter(subject=>{
      const owner=nodeMap.get(subject.nodeId),paths=entryPaths(subject.nodeId).map(entry=>entry.path);
      return (!entryGroup||regionMap.get(entryGroup).nodeIds.includes(subject.nodeId))&&
        (!entryAvailability||(entryAvailability==='ready')===subject.link.generated)&&
        [subject.label,subject.summary,subject.question,subject.module,owner.label,owner.codeName,...paths,
          ...(subject.targets||[]).flatMap(target=>[target.file,target.symbol,target.label])]
          .some(value=>value?.toLocaleLowerCase().includes(query));
    });
    $('entry-count').textContent=t('기록된 기능 ','Recorded capabilities: ')+matches.length+' / '+data.subjects.length;
    $('entry-features').replaceChildren();
    const containers=new Map();
    for(const subject of matches) {
      const item=subjectMap.get(subject.id),owner=nodeMap.get(subject.nodeId);
      const group=regionOwner(subject.nodeId)||owner;
      if(!containers.has(group.id)) {
        const section=element('section',undefined,'entry-capability-group');section.dataset.groupId=group.id;section.setAttribute('aria-label',group.label);
        const heading=element('div',undefined,'entry-group-heading');
        const title=element('h3',group.label);heading.append(title);
        const belongs=capability=>(regionOwner(capability.nodeId)?.id||capability.nodeId)===group.id;
        const shown=matches.filter(belongs).length,total=data.subjects.filter(belongs).length;
        const count=element('span',t('기능 ','Capabilities: ')+(shown===total?total:shown+' / '+total),'entry-group-count');
        count.title=t('현재 필터에 표시된 기능 / 이 그룹에 기록된 기능','Visible capabilities / capabilities recorded in this group');heading.append(count);
        if(regionMap.has(group.id))heading.append(statusBadge(group));
        heading.append(entryButton(t('구역 관계도 보기 ↗','View group diagram ↗'),()=>openEntryDiagram(()=>{
          if(regionMap.has(group.id))enterRegion(group.id);else chooseNode(owner);
        })));
        const cards=element('div',undefined,'entry-grid');
        section.append(heading,cards);$('entry-features').append(section);containers.set(group.id,cards);
      }
      const card=element('article',undefined,'entry-card feature-card');card.dataset.featureId=subject.id;card.tabIndex=-1;
      card.classList.toggle('entry-selected',entrySelected===subject.id);
      const title=element('h4'),selectButton=entryButton(undefined,()=>selectEntryFeature(subject.id,{reset:false,inspect:true}),'entry-select');
      selectButton.setAttribute('aria-haspopup','dialog');
      selectButton.setAttribute('aria-controls','entry-context');
      selectButton.title=t('기능 요약 열기: ','Open capability summary: ')+subject.label;
      selectButton.append(entryGlyph('feature'),element('span',subject.label),element('span','→','entry-select-arrow'));title.append(selectButton);
      card.append(title,element('p',subject.summary||owner.summary,'entry-feature-summary'));
      const meta=element('div',undefined,'entry-feature-meta');meta.append(element('span',t('담당 · ','Owner · ')+owner.label));
      const landmark=entryLandmark(owner.id);
      if(landmark) {
        const path=entryButton(landmark.path,()=>openEntryPath(landmark.id),'entry-path-link '+landmark.displayStatus);
        path.title=landmark.label+' · '+labels[landmark.displayStatus];
        if(landmark.displayStatus!=='confirmed')path.append(element('span',' · '+labels[landmark.displayStatus]));
        meta.append(path);
      }
      card.append(meta);
      const state=element('div',undefined,'entry-feature-state');state.append(statusBadge(item),
        element('span',subject.link.generated?t('상세 준비됨','Detail ready'):t('상세 문서 미생성','Detail not generated'),'entry-availability'));
      card.append(state);
      const actions=element('div',undefined,'entry-actions');
      const control=linkControl('behavior',subject.link);
      control.textContent=subject.link.generated?t('처리 과정 열기 (02) →','Open process (02) →'):t('상세 생성 요청 복사','Copy detail request');
      // Capture the selected capability before return-state serialization.
      const select=()=>{entrySelected=subject.id;updateEntrySelection();syncLocation();};
      for(const event of ['click','auxclick'])control.addEventListener(event,select,{capture:true});
      actions.append(control,entryButton(t('관계도에서 보기','View in diagram'),()=>{entrySelected=subject.id;openEntryDiagram(()=>chooseNode(owner,item));}));
      card.append(actions);containers.get(group.id).append(card);
    }
    if(!matches.length)$('entry-features').append(element('p',data.subjects.length?
      t('일치하는 기능이 없습니다. 검색이나 필터를 초기화해 보세요.','No matching capabilities. Clear the search or filters.'):
      t('기능 목록이 아직 기록되지 않았습니다. 아래 구성과 분석 범위를 확인해 주세요.','No capabilities have been cataloged. Explore the components and analysis scope below.'),'entry-empty'));
    renderEntryContext();
  }
  function focusEntry(target) {
    if(!target)return;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'start',behavior:reducedMotion.matches?'instant':'smooth'});
  }
  function updateEntrySelection() {
    for(const card of $('entry-features').querySelectorAll('.feature-card')) {
      const active=entrySelected===card.dataset.featureId;
      card.classList.toggle('entry-selected',active);
    }
    for(const node of $('entry-map-stage').querySelectorAll('[data-feature-id]'))node.classList.toggle('is-selected',node.dataset.featureId===entrySelected);
    renderEntryContext();
  }
  function selectEntryFeature(id,{reset=true,inspect=true}={}) {
    if(!subjectMap.has(id))return;
    $('entry-catalog').open=true;
    entrySelected=id;
    if(reset&&(entryQuery||entryGroup||entryAvailability)) {
      entryQuery='';entryGroup='';entryAvailability='';renderEntryFilters();
    } else updateEntrySelection();
    syncLocation();
    const card=entryCard(id);
    if(!card)return;
    // Search/tree navigation has a new return destination. Direct card clicks
    // leave the page still, including when it is only partly in the viewport.
    if(reset&&(!pagedEntry()||entrySection==='catalog'))card.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    const returnTarget=pagedEntry()&&entrySection!=='catalog'?(document.activeElement&&document.activeElement!==document.body?document.activeElement:$('entry-title')):card.querySelector('.entry-select');
    if(inspect)openEntryContext(returnTarget);
    else focusEntry(card);
  }
  function initializeEntryContext() {
    const overlay=$('entry-context'),box=overlay.querySelector('.entry-context-box'),fallback=$('copy-fallback');
    let previousFocus=null,background=[],previousOverflow='',previousPadding='',position=null,backdropStart=false;
    closeEntryContext=(restoreFocus=true)=>{
      if(overlay.hidden)return;
      overlay.hidden=true;
      fallback.hidden=true;document.body.insertBefore(fallback,$('announcement'));
      for(const [item,inert] of background)item.inert=inert;
      background=[];document.documentElement.style.overflow=previousOverflow;document.body.style.paddingRight=previousPadding;
      if(restoreFocus) {
        const target=previousFocus?.isConnected?previousFocus:entryCard(entrySelected)?.querySelector('.entry-select')||$('entry-title');
        target.focus({preventScroll:true});
        if(position)scrollTo({left:position.x,top:position.y,behavior:'instant'});
      }
      previousFocus=null;position=null;
    };
    openEntryContext=target=>{
      if(view!=='overview'||$('atlas-entry').hidden||!entryCard(entrySelected))return;
      closeEntryPalette(false);
      if(!overlay.hidden){$('entry-context-title').focus({preventScroll:true});return;}
      previousFocus=target;position={x:scrollX,y:scrollY};
      previousOverflow=document.documentElement.style.overflow;previousPadding=document.body.style.paddingRight;
      const gutter=innerWidth-document.documentElement.clientWidth;
      if(gutter)document.body.style.paddingRight=(parseFloat(getComputedStyle(document.body).paddingRight)+gutter)+'px';
      fallback.hidden=true;box.append(fallback);
      background=[...document.body.children].filter(item=>item!==overlay&&item!==$('announcement')).map(item=>[item,item.inert]);
      for(const [item] of background)item.inert=true;
      document.documentElement.style.overflow='hidden';overlay.hidden=false;
      for(const disclosure of overlay.querySelectorAll('details'))disclosure.open=false;
      $('entry-context-body').scrollTop=0;
      $('entry-context-title').focus({preventScroll:true});
    };
    const focusable=()=>[...overlay.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),textarea:not(:disabled),select:not(:disabled),summary,[tabindex="0"]')]
      .filter(item=>item.getClientRects().length&&getComputedStyle(item).visibility==='visible'&&!item.closest('[inert]'));
    $('entry-context-close').addEventListener('click',()=>closeEntryContext());
    overlay.addEventListener('pointerdown',event=>{backdropStart=event.target===overlay;});
    overlay.addEventListener('click',event=>{if(event.target===overlay&&backdropStart)closeEntryContext();backdropStart=false;});
    overlay.addEventListener('keydown',event=>{
      if(event.isComposing)return;
      if(event.key==='Escape') {
        event.preventDefault();event.stopPropagation();
        if(!fallback.hidden)$('close-copy').click();else closeEntryContext();
      } else if(event.key==='Tab') {
        const targets=focusable(),first=targets[0],last=targets.at(-1);
        if(!first){event.preventDefault();$('entry-context-title').focus();}
        else if(event.shiftKey&&(document.activeElement===first||!targets.includes(document.activeElement))){event.preventDefault();last.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
      }
    });
    document.addEventListener('focusin',event=>{
      if(!overlay.hidden&&!overlay.contains(event.target))$('entry-context-title').focus({preventScroll:true});
    });
  }
  function renderEntryContext() {
    const subject=entryCard(entrySelected)?subjectMap.get(entrySelected):null;
    if(!subject){closeEntryContext(false);return;}
    $('entry-context-title').textContent=subject.label;
    $('entry-context-note').textContent=subject.summary||nodeMap.get(subject.nodeId).summary;
    $('entry-context-status').replaceChildren(statusBadge(subject));
    if(subject.displayStatus!=='confirmed'&&subject.verificationNote)$('entry-context-status').append(element('p',subject.verificationNote,'entry-note'));
    const owner=nodeMap.get(subject.nodeId),actions=$('entry-context-actions');actions.replaceChildren();
    const control=linkControl('behavior',subject.link);
    control.textContent=subject.link.generated?t('상세 흐름 열기 ↗','Open detailed flow ↗'):t('상세 생성 요청 복사','Copy detail request');
    actions.append(control,entryButton(t('구조에서 확인','View in diagram'),()=>openEntryDiagram(()=>chooseNode(owner,subject))));
    const ownerBox=$('entry-context-owner');ownerBox.replaceChildren(element('h3',t('담당하는 부분','RESPONSIBLE COMPONENT')),element('p',owner.label),element('p',owner.summary,'entry-note'),statusBadge(owner));
    const paths=$('entry-context-paths');paths.replaceChildren(element('h3',t('관련 코드 위치','CODE LOCATIONS')));
    const locations=entryPaths(owner.id);
    const primary=entryLandmark(owner.id)||locations[0],extra=element('details',undefined,'entry-evidence');
    extra.append(element('summary',t('다른 관련 경로 ','More related paths: ')+Math.max(0,locations.length-1)));
    for(const entry of locations) {
      const button=entryButton(undefined,()=>openEntryPath(entry.id),'entry-location');
      button.append(element('code',entry.path),element('small',entry.label),statusBadge(entry));
      if(entry===primary)paths.append(button);else extra.append(button);
    }
    if(locations.length>1)paths.append(extra);
    if(!locations.length)paths.append(element('p',t('폴더 연결이 기록되지 않았습니다. 아래 근거 위치를 확인하세요.','No folder mapping is recorded. Check the evidence locations below.'),'entry-note'));
    const reviewIds=[...new Set([...(subject.evidenceIds||[]),...(owner.evidenceIds||[])])];
    const references=element('details',undefined,'entry-evidence');
    references.append(element('summary',t('소스 근거 확인','Review source evidence')));evidenceSection(references,reviewIds);paths.append(references);
    const connections=$('entry-context-connections');connections.replaceChildren(element('h3',t('연결된 부분','CONNECTED COMPONENTS')));
    const edges=data.edges.filter(edge=>edge.from===owner.id||edge.to===owner.id);
    for(const edge of edges) {
      const peer=nodeMap.get(edge.from===owner.id?edge.to:edge.from);
      const button=entryButton(undefined,()=>openEntryDiagram(()=>chooseNode(peer)),'entry-connection');
      button.append(element('span',nodeMap.get(edge.from).label+' → '+nodeMap.get(edge.to).label),element('small',edge.label),statusBadge(edge));connections.append(button);
    }
    connections.append(element('p',edges.length?
      t('기록된 직접 연결입니다. 변경 영향의 전체 목록은 아닙니다.','Recorded direct relationships, not an exhaustive change-impact analysis.'):
      t('직접 연결이 기록되지 않았습니다. 의존성이 없다는 뜻은 아닙니다.','No direct relationships are recorded; this does not establish that there are no dependencies.'),'entry-note'));
    renderEntryFlow(owner.id);renderCautions(owner.id);
    const tests=reviewIds.filter(id=>evidenceMap.get(id)?.kind==='test');
    const checks=$('entry-context-checks');checks.replaceChildren(element('summary',tests.length?
      t('연결된 테스트 근거 ','Linked test evidence: ')+tests.length:t('테스트 연결 미기록','Test mapping not recorded')));
    if(tests.length) {
      checks.append(element('p',t('검토된 테스트 위치입니다. 테스트 실행 결과를 뜻하지 않습니다.','Reviewed test locations, not test execution results.'),'entry-note'));evidenceSection(checks,tests);
    } else checks.append(element('p',t('연결된 테스트가 기록되지 않았습니다. 변경 전에 별도로 찾아 확인해야 합니다.','No linked tests are recorded. Locate and check them before making a change.'),'entry-note'));
    const scope=$('entry-context-scope');scope.replaceChildren(element('summary',t('설명 범위와 한계','Scope and limits')));
    if(subject.scope) {
      list(scope,t('이 기능의 설명 범위','CAPABILITY SCOPE'),subject.scope.includes);
      list(scope,t('제외한 범위','OUTSIDE THIS SCOPE'),subject.scope.excludes);
    }
    scope.append(element('p',t('상세 문서 미생성은 기능이 없다는 뜻이 아닙니다. 기록된 범위 밖은 별도 분석이 필요합니다.','A missing detail page does not mean the capability is absent. Anything outside the recorded scope needs further analysis.'),'entry-note'));
  }
  function renderEntryFlow(ownerId,host=$('entry-flow'),stepsHost=$('entry-flow-steps')) {
    // Owner overlap establishes related context, not an exact capability trace.
    const scenarios=ownerId===undefined?data.scenarios.slice(0,1):data.scenarios.filter(scenario=>scenario.steps.some(step=>step.nodeId===ownerId||
      [edgeMap.get(step.edgeId)?.from,edgeMap.get(step.edgeId)?.to].includes(ownerId)));
    host.hidden=!scenarios.length;stepsHost.replaceChildren();
    for(const scenario of scenarios) {
      const section=element('details',undefined,'entry-flow-case');
      section.open=ownerId===undefined;
      section.append(element('summary',scenario.title));
      const steps=element('ol',undefined,'entry-flow-steps');
      for(const step of scenario.steps) {
        const node=nodeMap.get(step.nodeId||edgeMap.get(step.edgeId)?.to);
        const item=element('li',undefined,'entry-flow-step '+step.displayStatus);item.dataset.stepId=step.id;
        item.classList.toggle('nonsequential',nonSequential(step));
        const body=node?entryButton(undefined,()=>openEntryDiagram(()=>chooseNode(node)),'entry-flow-button'):element('div',undefined,'entry-flow-button');
        body.append(element('span',step.caption,'entry-flow-caption'));
        if(step.condition)body.append(element('small',t('이 조건에서: ','When: ')+step.condition));
        if(nonSequential(step)||step.branch&&step.branch!=='normal')body.append(element('small',
          [nonSequential(step)?executionLabels[step.execution]:null,step.branch&&step.branch!=='normal'?branchLabels[step.branch]:null].filter(Boolean).join(' · ')));
        if(node)body.append(element('small',node.label+' ↗','entry-flow-owner'));
        body.append(statusBadge(step));item.append(body);steps.append(item);
      }
      section.append(steps);stepsHost.append(section);
    }
  }
  function renderCautions(ownerId,host=$('entry-cautions'),listHost=$('entry-cautions-list')) {
    const rules=ownerId===undefined?data.rules:data.rules.filter(rule=>rule.nodeIds.includes(ownerId));
    host.hidden=!rules.length;listHost.replaceChildren();
    for(const rule of rules) {
      const card=element('article',undefined,'entry-caution');card.dataset.ruleId=rule.id;
      card.append(statusBadge(rule),element('h4',rule.plainText));
      const facts=element('dl',undefined,'entry-rule-facts');
      for(const [label,value] of [[t('언제','When'),rule.condition],[t('그러면','Then'),rule.outcome]])if(value)facts.append(element('dt',label),element('dd',value));
      if(rule.evidenceIds.some(id=>evidenceMap.get(id)?.kind==='documentation'))card.append(element('p',
        t('문서에 명시된 규약입니다. 모든 코드의 준수를 보장하지 않습니다.','A documented convention; this does not guarantee compliance throughout the code.'),'entry-meta'));
      const details=element('details',undefined,'entry-evidence');
      details.append(element('summary',t('조건·이유·예외·근거','Conditions, reasons, exceptions and evidence')));
      if(ownerId===undefined)card.append(facts);else details.append(facts);
      if(ownerId===undefined&&rule.nodeIds.length) {
        const owners=element('div',undefined,'entry-caution-owners');owners.append(element('span',t('관련 구성','Related components')));
        for(const id of rule.nodeIds)owners.append(entryButton(nodeMap.get(id).label,()=>openEntryDiagram(()=>chooseNode(nodeMap.get(id)))));
        card.append(owners);
      }
      if(rule.rationale)details.append(element('p',rule.rationale));
      list(ownerId===undefined?card:details,t('예외','Exceptions'),rule.exceptions||[]);
      details.append(element('p',rule.verificationNote));evidenceSection(details,rule.evidenceIds);
      card.append(details);listHost.append(card);
    }
  }
  function renderGaps() {
    const body=$('entry-gaps-body');body.replaceChildren();
    for(const [label,items] of [[t('아직 확인하지 못한 것','Unresolved'),data.analysis.unresolved],
      [t('설명의 한계','Limitations'),data.summary.limitations],
      [t('이번 분석에서 제외한 것','Outside this analysis'),data.subject.scope.excludes],
      [t('다음에 확인할 것','Next checks'),data.analysis.nextAttempts]]) {
      const group=element('div');list(group,label,[...new Set(items)]);
      if(group.childElementCount)body.append(group);
    }
    if(!body.childElementCount)body.append(element('p',t('기록된 미확인 항목이 없습니다.','No unresolved items are recorded.')));
  }
  function updateEntryToc() {
    if(view!=='overview'||$('atlas-entry').hidden||pagedEntry())return;
    const visible=entryTocTargets.filter(({target})=>target.getClientRects().length);
    const threshold=Math.min(160,innerHeight*.2);
    const current=scrollY>0&&scrollY+innerHeight>=document.documentElement.scrollHeight-2?visible.at(-1):
      [...visible].reverse().find(({target})=>target.getBoundingClientRect().top<=threshold)||visible[0];
    for(const item of entryTocTargets) {
      const active=item===current;item.button.parentElement.classList.toggle('current',active);
      if(active)item.button.setAttribute('aria-current','location');else item.button.removeAttribute('aria-current');
    }
  }
  function scheduleEntryToc() {
    if(entryTocFrame!==null)return;
    entryTocFrame=requestAnimationFrame(()=>{entryTocFrame=null;updateEntryToc();});
  }
  function renderToc() {
    entryObserver?.disconnect();
    const list=$('entry-toc-list');list.replaceChildren();entryTocTargets=[];
    if(pagedEntry()) {
      const addItem=(section,targetId,label,feature=false)=>{
        const item=element('li');
        item.classList.toggle('entry-toc-feature',feature);
        const button=entryButton(label,()=>openEntrySection(section,{focus:true}));
        button.dataset.tocTarget=targetId;
        button.dataset.entrySection=section;
        item.append(button);list.append(item);
        entryTocTargets.push({section,button});
      };
      list.append(element('li',t('한눈에 보기','Overview'),'entry-toc-group'));
      addItem('overview','title',t('개요','Overview'));
      if(data.subjects.length) {
        const heading=element('li',t('주요 기능','Main capabilities'),'entry-toc-group');
        list.append(heading);
        data.subjects.forEach((subject,index)=>{
          addItem('feature:'+subject.id,'entry-feature-heading-'+subject.id,String(index+1).padStart(2,'0')+' / '+subject.label,true);
        });
      }
      list.append(element('li',t('구조 · 찾아보기','Structure & tools'),'entry-toc-group'));
      addItem('composition','entry-composition-title',t('프로젝트 구성','Project composition'));
      if(data.scenarios.length)addItem('recorded-flow','entry-recorded-flow-title',t('기록된 처리 흐름','Recorded processing flow'));
      if(data.rules.length)addItem('recorded-cautions','entry-recorded-cautions-title',t('기록된 판단 기준','Recorded rules'));
      addItem('catalog','entry-catalog-title',t('기능 필터·비교','Filter & compare'));
      addItem('files','entry-files-title',t('패키지·폴더 구조','Packages and folders'));
      addItem('gaps','entry-gaps-title',t('분석 범위와 한계','Analysis scope & limits'));
      $('entry-toc').hidden=!entryTocTargets.length;
      applyEntrySection({focus:false});
      return;
    }
    const headings=[...(!entryArea?[$('title')]:[]),...$('atlas-entry').querySelectorAll('[data-entry-toc]')];
    for(const target of headings) {
      if(target.closest('[hidden]')||!target.textContent.trim())continue;
      // A collapsed disclosure contributes its summary, never its hidden body.
      let available=true;
      for(let parent=target.parentElement;parent;parent=parent.parentElement) {
        if(parent.tagName==='DETAILS'&&!parent.open&&!parent.querySelector(':scope > summary')?.contains(target)){available=false;break;}
      }
      if(!available)continue;
      const item=element('li');
      item.classList.toggle('entry-toc-feature',!!target.dataset.featureId);
      const button=entryButton(target.textContent.trim(),()=>{
        closeEntryContext(false);closeEntryPalette(false);
        for(let parent=target.parentElement;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;
        if(target.dataset.featureId){entrySelected=target.dataset.featureId;updateEntrySelection();syncLocation();}
        if(!target.matches('summary')&&!target.hasAttribute('tabindex'))target.tabIndex=-1;
        focusEntry(target);scheduleEntryToc();
      });
      button.dataset.tocTarget=target.id;item.append(button);list.append(item);entryTocTargets.push({target,button});
    }
    $('entry-toc').hidden=!entryTocTargets.length;
    if(typeof IntersectionObserver==='function') {
      entryObserver=new IntersectionObserver(scheduleEntryToc,{rootMargin:'-15% 0px -65% 0px'});
      for(const {target} of entryTocTargets)entryObserver.observe(target);
    }
    scheduleEntryToc();
  }
  function renderPalette() {
    const overlay=$('entry-palette'),input=$('entry-palette-input'),results=$('entry-palette-results');
    let previousFocus=null,background=[],previousOverflow='';
    const index=[
      ...data.subjects.map(subject=>({kind:t('기능','Capability'),label:subject.label,
        description:subject.summary||nodeMap.get(subject.nodeId).summary,
        search:[subject.question,subject.module,...(subject.targets||[]).flatMap(target=>[target.file,target.symbol,target.label])],
        open:()=>selectEntryFeature(subject.id)})),
      ...data.nodes.filter(node=>!node.contextOnly).map(node=>({kind:t('구성 요소','Component'),label:node.label,
        description:node.summary,search:[node.codeName,node.roleLabel],open:()=>openEntryDiagram(()=>chooseNode(node))})),
      ...(data.structureEntries||[]).map(entry=>({kind:t('경로','Path'),label:entry.path,description:entry.label+' · '+entry.summary,search:[],open:()=>openEntryPath(entry.id)}))
    ].map(item=>({...item,query:[item.label,item.description,...item.search].filter(Boolean).join(' ').toLocaleLowerCase()}));
    closeEntryPalette=(restoreFocus=true)=>{
      if(overlay.hidden)return;
      overlay.hidden=true;
      for(const [item,inert] of background)item.inert=inert;
      background=[];document.documentElement.style.overflow=previousOverflow;
      if(restoreFocus&&previousFocus?.isConnected)previousFocus.focus({preventScroll:true});
    };
    const render=()=>{
      const query=input.value.trim().toLocaleLowerCase(),matches=index.filter(item=>item.query.includes(query));
      results.replaceChildren();
      for(const match of matches) {
        const item=element('li'),button=entryButton(undefined,()=>{closeEntryPalette();match.open();});
        button.append(element('small',match.kind),element('span',match.label),element('small',match.description));
        item.append(button);results.append(item);
      }
      if(!matches.length)results.append(element('li',t('일치하는 항목이 없습니다. 다른 이름이나 경로로 찾아보세요.','No matches. Try another name or path.'),'entry-palette-empty'));
      $('entry-palette-hint').textContent=t('검색 결과 ','Results: ')+matches.length+t('개 · ↑↓ 이동 · Enter 선택 · Esc 닫기',' · ↑↓ navigate · Enter select · Esc close');
    };
    const open=()=>{
      if(view!=='overview'||$('atlas-entry').hidden)return;
      closeEntryContext();
      if(!overlay.hidden){input.focus();input.select();return;}
      previousFocus=document.activeElement;previousOverflow=document.documentElement.style.overflow;
      background=[...document.body.children].filter(item=>item!==overlay).map(item=>[item,item.inert]);
      for(const [item] of background)item.inert=true;
      document.documentElement.style.overflow='hidden';overlay.hidden=false;
      input.value='';render();input.focus();
    };
    $('entry-palette-open').addEventListener('click',open);
    $('entry-palette-close').addEventListener('click',()=>closeEntryPalette());
    overlay.addEventListener('click',event=>{if(event.target===overlay)closeEntryPalette();});
    input.addEventListener('input',render);
    document.addEventListener('keydown',event=>{
      if(event.defaultPrevented||event.isComposing||event.repeat||event.altKey||event.shiftKey)return;
      if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'&&view==='overview'&&!$('atlas-entry').hidden) {
        if(overlay.hidden&&event.target.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])'))return;
        event.preventDefault();open();
      }
    });
    overlay.addEventListener('keydown',event=>{
      if(event.isComposing)return;
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeEntryPalette();return;}
      const buttons=[...results.querySelectorAll('button')];
      if(['ArrowDown','ArrowUp'].includes(event.key)&&!event.ctrlKey&&!event.metaKey&&!event.altKey) {
        event.preventDefault();
        const current=buttons.indexOf(document.activeElement),direction=event.key==='ArrowDown'?1:-1;
        const next=current<0?(direction===1?0:buttons.length-1):(current+direction+buttons.length)%buttons.length;
        buttons[next]?.focus();
      } else if(event.key==='Enter'&&event.target===input) {event.preventDefault();buttons[0]?.click();}
      else if(event.key==='Tab') {
        const focusable=[$('entry-palette-close'),input,...buttons],first=focusable[0],last=focusable.at(-1);
        if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
      }
    });
  }
  function initializeEntry() {
    const texts={
      'entry-route':t('프로젝트 둘러보기','EXPLORE THE PROJECT'),
      'entry-toc-title':pagedEntry()?t('이 문서의 주제','Topics'):t('이 문서의 내용','On this page'),
      'entry-title':t('프로젝트는 어떤 영역으로 구성되어 있나요?','What areas make up the project?'),
      'entry-summary-title':t('입력과 결과','Inputs & outputs'),
      'entry-doc-tab':t('문서로 보기','Document'),
      'entry-diagram':t('관계도로 보기','Diagram'),
      'diagram-active-tab':t('관계도로 보기','Diagram'),
      'entry-catalog-title':t('기능 필터·비교','Filter & compare capabilities'),
      'entry-palette-open':t('검색 · Ctrl / ⌘ K','Search · Ctrl / ⌘ K'),
      'entry-palette-label':t('기능·구성 요소·경로 찾기','Find capabilities, components or paths'),
      'entry-palette-close':t('닫기','Close'),
      'entry-structure-title':t('함께 살펴볼 구성','Other components'),
      'entry-structure-note':t('별도 기능 카드가 연결되지 않은 구성입니다.','Components without separate capability cards.'),
      'entry-files-title':t('패키지·폴더 구조','Packages and folders'),
      'entry-files-note':t('기록된 실제 경로입니다. 들여쓰기는 포함 관계이며 호출·의존 관계가 아닙니다.','Recorded paths. Indentation means containment, not calls or dependencies.'),
      'entry-search-label':t('기능 필터','Filter capabilities'),
      'entry-group-label':t('담당 구역','Responsibility'),
      'entry-availability-label':t('상세 문서','Detail pages'),
      'entry-reset':t('초기화','Reset'),
      'entry-context-kicker':t('기능 요약','CAPABILITY SUMMARY'),
      'entry-context-close':t('닫기 ×','Close ×'),
      'entry-flow-title':t('담당 구성의 관련 흐름','RELATED COMPONENT FLOWS'),
      'entry-flow-note':t('같은 담당 구성을 포함하는 설명입니다. 이 기능만의 흐름을 보장하지 않습니다. 번호는 설명 순서이며 실제 실행 기록이 아닙니다.','These explanations share the owner component, not necessarily this exact capability scope. Numbers indicate explanation order, not an execution trace.'),
      'entry-cautions-title':t('담당 구성에서 지킬 규칙','COMPONENT CAUTIONS'),
      'entry-cautions-note':t('담당 구성에 연결된 규칙입니다.','Rules linked to the owner component.'),
      'entry-recorded-flow-title':t('기록된 처리 흐름','Recorded processing flow'),
      'entry-recorded-flow-note':t('번호는 기록된 설명 순서이며 실제 실행 기록이 아닙니다. 병렬·순서 미정 구간은 따로 표시합니다.','Numbers follow the recorded explanation, not an observed execution. Parallel and unordered segments are identified separately.'),
      'entry-recorded-cautions-title':t('기록된 판단 기준과 주의사항','Recorded rules and cautions'),
      'entry-gaps-title':t('분석 범위와 아직 모르는 것','Analysis scope and open questions'),
      'entry-gaps-note':t('기록된 항목의 확인 비율은 전체 프로젝트의 분석률이 아닙니다. 목록이 비어 있어도 전체 검증을 뜻하지 않습니다.','The recorded-item review ratio is not whole-project coverage. An empty list does not establish exhaustive validation.'),
      'entry-home':t('문서로 보기','Document')
    };
    for(const [id,value] of Object.entries(texts))$(id).textContent=value;
    $('entry-search').placeholder=t('기능 이름이나 코드 경로','Capability name or code path');
    initializeEntryContext();
    renderEntrySummary();renderGaps();renderPalette();
    renderEntryFlow(undefined,$('entry-recorded-flow'),$('entry-recorded-flow-steps'));
    renderCautions(undefined,$('entry-recorded-cautions'),$('entry-recorded-cautions-list'));
    // Native disclosure toggles do not bubble. Recollect headings when an
    // area becomes readable, and remove its entries when it is folded again.
    $('atlas-entry').addEventListener('toggle',renderToc,true);
    window.addEventListener('scroll',scheduleEntryToc,{passive:true});
    window.addEventListener('resize',scheduleEntryToc);
    $('atlas-diagram-switch').hidden=false;
    $('entry-home').hidden=false;
    $('entry-home').addEventListener('click',()=>{
      stop();closePanel(false);history.length=0;view='overview';selected=null;focusId=null;regionId=null;
      applyAtlasView();renderEntryFilters();syncLocation();$('entry-title').focus();$('entry-title').scrollIntoView({block:'start'});
    });
    $('entry-diagram').addEventListener('click',()=>openEntryDiagram());
    for(const [id,values] of [
      ['entry-group',[['',t('모든 구역','All responsibilities')],...data.regions.map(r=>[r.id,r.label])]],
      ['entry-availability',[['',t('모든 상태','Any availability')],['ready',t('준비됨','Available')],['missing',t('미생성','Not generated')]]]
    ])for(const [value,label] of values){const option=element('option',label);option.value=value;$(id).append(option);}
    const filter=()=>{entryQuery=$('entry-search').value;entryGroup=$('entry-group').value;entryAvailability=$('entry-availability').value;renderEntryFilters();syncLocation();};
    $('entry-search').addEventListener('input',filter);
    $('entry-group').addEventListener('change',filter);$('entry-availability').addEventListener('change',filter);
    $('entry-reset').addEventListener('click',()=>{entryQuery='';entryGroup='';entryAvailability='';entrySelected=null;renderEntryFilters();syncLocation();});
    const owners=new Set(data.subjects.map(subject=>subject.nodeId));
    const groups=data.nodes.filter(node=>!node.contextOnly&&!owners.has(node.id));
    $('entry-support').hidden=!groups.length;
    for(const group of groups) {
      const card=element('article',undefined,'entry-card role-card');
      card.append(statusBadge(group),element('h3',group.label),element('p',group.summary));
      const members=(group.nodeIds||[group.id]).map(id=>nodeMap.get(id));
      const chips=element('div',undefined,'entry-parts');
      for(const member of members)chips.append(element('span',member.label));
      card.append(chips,entryButton(t('관계도 펼쳐 보기 →','Explore relationships →'),()=>openEntryDiagram(()=>{
        if(regionMap.has(group.id))enterRegion(group.id);else chooseNode(group);
      })));$('entry-roles').append(card);
    }
    // The IR accepts language tags that a browser's Intl may reject. Sorting
    // must not stop initialization or change the recorded explanation language.
    let comparePaths=(left,right)=>left<right?-1:left>right?1:0;
    try{comparePaths=new Intl.Collator(data.language).compare;}catch{/* Use deterministic string order. */}
    const entries=[...(data.structureEntries||[])].sort((a,b)=>comparePaths(a.path,b.path));
    if(!entries.length)$('entry-files').append(element('p',t('이 JSON에는 패키지·폴더 구조가 기록되지 않았습니다. 기존 관계도는 계속 사용할 수 있습니다. 구조를 추가하려면 원본 경로와 근거를 검토해 JSON을 갱신해 주세요.','This JSON has no package/folder entries. The existing diagram is still available. Review the source paths and evidence before adding structure entries.'),'entry-empty'));
    const tree=element('div',undefined,'entry-tree');$('entry-files').append(tree);
    const containers=new Map();
    const pathDepth=path=>path==='.'?0:path.split('/').length;
    // Root depth is zero, even beside one-character folders. Attach recorded
    // ancestors first; never invent entries for omitted intermediate folders.
    for(const entry of [...entries].sort((a,b)=>pathDepth(a.path)-pathDepth(b.path))) {
      const ancestors=entries.filter(e=>e!==entry&&e.kind!=='file'&&(e.path==='.'||entry.path.startsWith(e.path+'/')));
      const parent=ancestors.sort((a,b)=>pathDepth(b.path)-pathDepth(a.path))[0];
      const details=element('details',undefined,'entry-tree-item');details.dataset.structureId=entry.id;
      const title=element('summary');
      const kind={package:t('패키지','Package'),directory:t('폴더','Folder'),file:t('파일','File')}[entry.kind];
      title.append(element('span',kind,'entry-kind'),element('code',entry.path),element('span',entry.label),statusBadge(entry));
      details.append(title);
      const body=element('div',undefined,'entry-tree-body');body.append(element('p',entry.summary));
      const actions=element('div',undefined,'entry-actions');
      for(const id of entry.nodeIds)actions.append(entryButton(nodeMap.get(id).label+' ↗',()=>openEntryDiagram(()=>chooseNode(nodeMap.get(id)))));
      const capabilities=data.subjects.filter(s=>entry.nodeIds.includes(s.nodeId));
      for(const subject of capabilities)actions.append(entryButton(t('기능: ','Capability: ')+subject.label,()=>selectEntryFeature(subject.id)));
      body.append(actions,entryEvidence(entry));details.append(body);
      (containers.get(parent?.id)||tree).append(details);containers.set(entry.id,body);
    }
    renderEntryFilters();
    renderToc();
  }
  function keyboardNavigation(event) {
    if(isAtlas&&view==='overview')return;
    if(event.defaultPrevented||event.isComposing||event.ctrlKey||event.metaKey||event.altKey||data.analysis.status==='insufficient')return;
    const target=event.target;
    if(!target.closest?.('#workspace')||target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),#panel'))return;
    if(view==='flow'&&data.scenarios.length&&['[',']','p','P'].includes(event.key)) {
      event.preventDefault();
      if(event.key.toLowerCase()==='p'){if(!event.repeat)togglePlayback();}
      else{stop();setStep(stepIndex+(event.key==='['?-1:1));}
      return;
    }
    if(target===$('canvas')) {
      if(event.key===' '&&view==='flow') {event.preventDefault();if(!event.repeat)togglePlayback();return;}
      if(event.key==='Enter') {
        const nodes=[...document.querySelectorAll('.node')];
        const node=nodes.find(n=>n.dataset.id===selected)||nodes[0];
        if(node){event.preventDefault();stop();node.focus({preventScroll:true});revealNode(node.dataset.id,true);}
      }
      return;
    }
    const current=target.closest('.node');
    if(!current||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
    event.preventDefault();stop();
    const nodes=[...document.querySelectorAll('.node')];
    let next;
    if(event.key==='Home')next=nodes[0];
    else if(event.key==='End')next=nodes.at(-1);
    else {
      const horizontal=['ArrowLeft','ArrowRight'].includes(event.key),sign=['ArrowLeft','ArrowUp'].includes(event.key)?-1:1;
      const x=current.offsetLeft+current.offsetWidth/2,y=current.offsetTop+current.offsetHeight/2;
      next=nodes.filter(n=>n!==current).map(n=>{
        const dx=n.offsetLeft+n.offsetWidth/2-x,dy=n.offsetTop+n.offsetHeight/2-y;
        return {node:n,forward:sign*(horizontal?dx:dy),side:Math.abs(horizontal?dy:dx)};
      }).filter(n=>n.forward>1).sort((a,b)=>(a.forward+a.side*2)-(b.forward+b.side*2))[0]?.node;
    }
    if(next){next.focus({preventScroll:true});revealNode(next.dataset.id,true);}
  }
  function initializeCanvas() {
    const theme=$('theme-toggle');
    function paintTheme() {
      const dark=document.documentElement.dataset.theme==='dark';
      theme.setAttribute('aria-checked',String(dark));
      theme.setAttribute('aria-label',t('다크 모드','Dark mode'));
      theme.title=dark?t('다크 모드 끄기','Turn dark mode off'):t('다크 모드 켜기','Turn dark mode on');
      $('theme-label').textContent=t('다크 모드','Dark mode');
    }
    theme.addEventListener('click',()=>{
      const value=document.documentElement.dataset.theme==='dark'?'light':'dark';
      document.documentElement.dataset.theme=value;
      try{localStorage.setItem('s2s-atlas-theme',value);}catch{/* File storage may be unavailable. */}
      paintTheme();
    });
    paintTheme();
    $('summary-details-title').textContent=t('입력과 결과','Inputs and outputs');
    $('summary-details-title').parentElement.hidden=isAtlas&&!data.summary.inputs.length&&!data.summary.outputs.length;
    if(!isAtlas&&data.analysis.status!=='insufficient')$('summary-details-title').parentElement.open=true;
    $('rail').setAttribute('aria-label',t('설명 탐색','Explore explanation'));
    $('rail-label').textContent=t('탐색','EXPLORE');
    $('search').placeholder=t('구성 요소 검색','Search components');
    $('search').setAttribute('aria-label',$('search').placeholder);
    $('overview').textContent=data.layer==='atlas'?t('◈ 전체 구성','◈ Overview'):t('◈ 설명 범위의 구성','◈ Scoped overview');
    $('list-title').textContent=t('구성 요소 목록','Components')+' · '+data.nodes.length;
    $('flows-title').textContent=t('처리 경로','PROCESSING PATHS');
    $('structure').textContent=isAtlas?t('전체 연결','All links'):t('처리 카드','Cards');
    $('workflow').textContent=t('순서 따라가기','Walkthrough');
    $('workflow').hidden=!data.scenarios.length;$('flow-list').hidden=!data.scenarios.length;
    if(isAtlas&&!data.scenarios.length)$('view-switch').hidden=true;
    $('view-switch').setAttribute('aria-label',t('설명 관점','Explanation view'));
    $('story-note').textContent=t('설명 순서 · 실제 실행 기록이 아닙니다','Explanation sequence · not a recorded execution');
    $('flow-transfer').setAttribute('aria-label',t('이번 단계의 연결 방향','Connection direction for this step'));
    $('playback-progress').setAttribute('aria-label',t('설명 재생 진행','Walkthrough progress'));
    $('scenario').setAttribute('aria-label',t('설명 흐름','Walkthrough'));
    $('step-picker-label').textContent=t('단계 선택','Jump to step');
    $('speed-label').textContent=t('설명 속도','Playback speed');
    $('copy-position').textContent=t('현재 위치 링크 복사','Copy link to this view');
    const copyPosition=()=>{stop();const url=new URL(location.href);url.hash=locationHash();copy(url.href);};
    $('copy-position').addEventListener('click',copyPosition);
    $('copy-inspection').textContent=t('링크','Link');
    $('copy-inspection').setAttribute('aria-label',t('이 설명 링크 복사','Copy link to this explanation'));
    $('copy-inspection').addEventListener('click',copyPosition);
    $('keyboard-help-title').textContent=t('키보드 안내','Keyboard help');
    $('keyboard-help-text').textContent=t('그림에서 Enter로 구성 요소 탐색을 시작합니다. 선택한 요소에서 방향키로 옆 부분을 찾고 Enter로 설명을 엽니다. 빈 그림 영역에서는 방향키로 지도를 이동하고 + / −로 확대·축소합니다. 흐름 보기에서 [ / ]는 이전·다음 단계, P는 재생·정지입니다. 검색창과 선택 목록에서는 원래 키 동작을 유지합니다.',
      'Enter on the map starts component navigation. Arrow keys on a node focus nearby parts; Enter opens the explanation. Arrow keys on the empty map pan; + / − zoom. In walkthrough view, [ / ] move between steps and P plays or pauses. Search and selection controls keep their native keys.');
    $('copy-label').textContent=t('텍스트를 선택해 복사해 주세요.','Select this text to copy it.');
    $('close-copy').textContent=t('닫기','Close');
    $('close-copy').addEventListener('click',()=>{$('copy-fallback').hidden=true;(copyReturnFocus?.isConnected?copyReturnFocus:$('copy-position')).focus({preventScroll:true});});
    $('step-picker').addEventListener('change',()=>{stop();setStep(Number($('step-picker').value));});
    $('playback-speed').addEventListener('change',changeSpeed);
    $('panel-size').addEventListener('click',()=>{
      stop();document.body.classList.toggle('panel-expanded');positionPanel();
      if(selectedNodeId())revealNode(selectedNodeId(),true);
      else if(edgeMap.has(selected))revealConnection(edgeMap.get(selected),true);
    });
    $('back').textContent=t('← 돌아가기','← Back');
    $('zoom-out').setAttribute('aria-label',t('축소','Zoom out'));
    $('zoom-in').setAttribute('aria-label',t('확대','Zoom in'));
    $('zoom-level').setAttribute('aria-label',t('100% 실제 크기로 보기','View at 100% actual size'));
    $('zoom-level').title=t('클릭하면 100% 실제 크기로 표시','Click to view at 100% actual size');
    $('fit').textContent=t('전체','Fit');
    $('fit').setAttribute('aria-label',t('지도를 화면에 맞추기','Fit map to view'));
    $('canvas').setAttribute('aria-label',t('관계도. Enter로 구성 요소 탐색, 방향키로 이동, +와 -로 확대 축소, 0으로 전체 보기',
      'Relationship map. Enter to explore components, arrow keys to move, + and - to zoom, 0 to fit.'));
    $('connections').setAttribute('aria-label',t('구성 요소 사이의 관계','Relationships between components'));
    $('links').setAttribute('aria-label',t('관련 설명','Related explanations'));
    for(const node of data.nodes) {
      const button=element('button',node.label);button.type='button';button.dataset.nodeId=node.id;
      button.append(element('small',node.roleLabel));
      button.addEventListener('click',()=>chooseNode(node));$('component-list').append(button);
    }
    $('search').addEventListener('input',()=>{
      const query=$('search').value.trim().toLocaleLowerCase();
      $('results').replaceChildren();$('results').hidden=!query;
      if(!query)return;
      const matches=data.nodes.filter(n=>[n.label,n.codeName,n.roleLabel,n.operation?.target,operationInfo(n).label].some(v=>v?.toLocaleLowerCase().includes(query)));
      for(const node of matches){const button=element('button',node.label);button.type='button';button.addEventListener('click',()=>chooseNode(node));$('results').append(button);}
      if(isAtlas) {
        for(const subject of data.subjects.filter(s=>[s.label,s.summary,s.question,...(s.targets||[]).map(t=>t.symbol)].some(v=>v?.toLocaleLowerCase().includes(query))))$('results').append(capabilityButton(subject));
        for(const region of data.regions.filter(r=>[r.label,r.summary].some(v=>v.toLocaleLowerCase().includes(query)))){const button=element('button',region.label+' · '+t('구역','region'));button.type='button';button.addEventListener('click',()=>enterRegion(region.id));$('results').append(button);}
      }
      if(!$('results').childElementCount)$('results').append(element('p',t('일치하는 구성 요소가 없습니다.','No matching components.')));
    });
    data.scenarios.forEach((scenario,index)=>{
      const button=element('button',scenarioTitle(scenario));button.type='button';button.dataset.index=index;
      button.append(element('small',scenario.steps.length+t('개 설명 단계',' explanation steps')));
      const first=scenario.steps[0],edge=edgeMap.get(first.edgeId),start=nodeMap.get(edge?.from||first.nodeId);
      if(start)button.append(element('small',t('시작: ','Starts at: ')+start.label+(first.condition?' · '+first.condition:'')));
      button.addEventListener('click',()=>{scenarioIndex=index;$('scenario').value=String(index);setView('flow');setStep(0);});
      $('flows').append(button);
    });
    $('structure').addEventListener('click',()=>setView('structure'));
    $('show-connections').addEventListener('click',()=>{
      stop();showConnections=!showConnections;draw();renderLegend();updateNavigation();
      if(selectedNodeId())revealNode(selectedNodeId());
      else if(edgeMap.has(selected))revealConnection(edgeMap.get(selected));
      else if(regionMap.has(selected))revealRegion(selected);
      else fit(true);
      syncLocation();
    });
    $('workflow').addEventListener('click',()=>setView('flow'));
    $('overview').addEventListener('click',()=>{history.length=0;focusId=null;selected=null;closePanel();regionId=null;showConnections=true;draw();setView('structure');fit(true);});
    $('focus-related').addEventListener('click',()=>{
      if(!nodeMap.has(selected))return;
      if(focusId===selected){focusId=null;updateNavigation();paint();return;}
      stop();
      rememberView();
      focusId=selected;closePanel();revealNode(focusId);updateNavigation();paint();
    });
    $('back').addEventListener('click',()=>{
      const saved=history.pop();if(!saved)return;stop();closePanel();
      ({focusId,selected,zoom,detail,view,scenarioIndex,stepIndex,regionId,showConnections}=saved);
      $('mode').value=detail?'detail':'core';$('scenario').value=String(scenarioIndex);draw();
      if(stepIndex>=0){const selection=selected;setStep(stepIndex,true);selected=selection;}
      setView(view);$('canvas').scrollLeft=saved.left;$('canvas').scrollTop=saved.top;
      if(itemMap.has(selected))showItem(itemMap.get(selected));
      updateMini();paint();
    });
    $('zoom-in').addEventListener('click',()=>setZoom(zoom*1.2));
    $('zoom-level').addEventListener('click',()=>setZoom(1));
    $('zoom-out').addEventListener('click',()=>setZoom(zoom/1.2));
    $('fit').addEventListener('click',()=>fit());
    $('canvas').addEventListener('scroll',updateMini,{passive:true});
    let drag=null;
    $('canvas').addEventListener('pointerdown',event=>{
      if(event.button!==0||event.target.closest('button,.edge'))return;
      stop();
      if(event.pointerType==='touch')return;
      drag={x:event.clientX,y:event.clientY,left:$('canvas').scrollLeft,top:$('canvas').scrollTop};
      $('canvas').setPointerCapture(event.pointerId);$('canvas').classList.add('dragging');
    });
    $('canvas').addEventListener('pointermove',event=>{
      if(!drag)return;
      $('canvas').scrollLeft=drag.left+drag.x-event.clientX;$('canvas').scrollTop=drag.top+drag.y-event.clientY;
    });
    function endDrag(){drag=null;$('canvas').classList.remove('dragging');}
    $('canvas').addEventListener('pointerup',endDrag);$('canvas').addEventListener('pointercancel',endDrag);
    $('canvas').addEventListener('keydown',event=>{
      if(event.target!==$('canvas')||event.defaultPrevented||event.isComposing||event.ctrlKey||event.metaKey||event.altKey)return;
      if(['+','=','-','0','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))event.preventDefault();
      if(event.key.startsWith('Arrow'))stop();
      if(['+','='].includes(event.key))setZoom(zoom*1.2);
      if(event.key==='-')setZoom(zoom/1.2);
      if(event.key==='0')fit();
      if(event.key==='ArrowLeft')$('canvas').scrollLeft-=80;
      if(event.key==='ArrowRight')$('canvas').scrollLeft+=80;
      if(event.key==='ArrowUp')$('canvas').scrollTop-=80;
      if(event.key==='ArrowDown')$('canvas').scrollTop+=80;
    });
    updateNavigation();
  }
  function renderLegend() {
    const legend=$('legend');
    legend.replaceChildren();
    legend.setAttribute('aria-label',t('그래프 표시 안내','Graph legend'));
    const addGroup=(key,title,hint,entries,note)=>{
      const group=element('section',undefined,'legend-group');
      group.dataset.legendGroup=key;
      const heading=element('h3',title,'legend-heading');heading.id='legend-'+key+'-title';
      group.setAttribute('aria-labelledby',heading.id);
      const header=element('div',undefined,'legend-heading-row');
      header.append(heading,element('span',hint,'legend-hint'));group.append(header);
      const items=element('ul',undefined,'legend-items');
      for(const [kind,label] of entries) {
        const item=element('li',undefined,'legend-item');
        let sample;
        if(key==='operations')sample=operationIcon(kind);
        else if(key==='nodes')sample=buildNodeShape(kind,34,24,true).svg;
        else {
          sample=svg('svg',{class:'legend-arrow '+kind,viewBox:'0 0 36 16',width:36,height:16});
          sample.append(svg('path',{class:'legend-arrow-shaft',d:'M 1 8 H 28'}),
            svg('path',{class:'legend-arrow-tip',d:kind==='structural'?'M 26 4 L 33 8 L 26 12':'M 26 4 L 34 8 L 26 12 Z'}));
        }
        sample.setAttribute('aria-hidden','true');
        item.append(sample,element('span',label));items.append(item);
      }
      group.append(items,element('p',note,'legend-note'));legend.append(group);
    };
    if(!isAtlas) {
      const operations=new Map(data.nodes.map(node=>{const info=operationInfo(node);return [info.label,info];}));
      addGroup('operations',t('처리 종류','Operations'),t('아이콘과 이름으로 구분','Icons and names'),
        [...operations.values()].map(info=>[info.icon,info.label]),
        t('대상과 설명은 카드에 표시합니다. 카드 위치는 실행 순서가 아닙니다.','Targets and explanations appear on each card. Card positions do not imply execution order.'));
    }
    const shapes=new Set(data.nodes.map(node=>nodeShapeKey(node)));
    const nodeEntries=[
      ['component',isAtlas?t('구성 요소','Component'):t('일반 처리','Processing step')],
      ['selected',isAtlas?t('선택한 요소','Selected component'):t('선택한 단계','Selected step')]
    ];
    if(shapes.has('database'))nodeEntries.push(['database',t('DB · 저장소','Database')]);
    if(shapes.has('artifact'))nodeEntries.push(['artifact',t('파일·문서','File / document')]);
    if(shapes.has('queue'))nodeEntries.push(['queue',t('메시지 큐','Queue')]);
    if(shapes.has('api'))nodeEntries.push(['api',t('외부 API·서비스','API / service')]);
    if(shapes.has('cache'))nodeEntries.push(['cache',t('캐시','Cache')]);
    if(shapes.has('decide'))nodeEntries.push(['decide',t('조건 판단','Decision')]);
    if(shapes.has('boundary'))nodeEntries.push(['boundary',isAtlas?t('외부 경계','External boundary'):t('중단·종료','Stop / boundary')]);
    if(shapes.has('stop')&&!shapes.has('boundary'))nodeEntries.push(['stop',t('종료','Stop')]);
    if(shapes.has('state'))nodeEntries.push(['state',t('상태','State')]);
    if(shapes.has('actor'))nodeEntries.push(['actor',t('참여자','Actor')]);
    addGroup('nodes',isAtlas?t('구성 요소 모양','Component shapes'):t('처리 단계 모양','Step shapes'),
      t('도형 모양으로 역할 구분','Shapes show roles'),nodeEntries,
      shapes.has('boundary')?(isAtlas?
        t('노란 점선 테두리는 외부 실행 환경·경계를 뜻하며, 오류 발생 표시는 아닙니다.',
          'A yellow dashed outline marks an external boundary or host environment, not an error.'):
        t('노란 점선 테두리는 조건에 따른 중단·종료 지점을 뜻하며, 오류 발생 표시는 아닙니다.',
          'A yellow dashed outline marks a stop or boundary point, not a live error.')):
        (isAtlas?
          t('보라색 테두리는 현재 선택한 구성 요소입니다.','A purple outline marks the selected component.'):
          t('보라색 테두리는 현재 선택한 처리 단계입니다.','A purple outline marks the selected step.')));
    if(!processBoard())addGroup('arrows',t('화살표','Arrows'),t('연결선의 색과 모양','Connection colors and styles'),[
      ['normal',t('호출·제어','Calls / control')],
      ['data',t('데이터 읽기·저장·전달·발행·수신','Data read / write / transfer / publish / consume')],
      ['structural',t('등록·의존 (실행 순서 아님)','Registration / dependency (not execution order)')],
      ['uncertain',t('추정·미확인 연결','Uncertain / unverified')],
      ['active',t('선택·설명: 같은 색, 굵은 선','Selected / explained: same color, thicker line')]
    ],t('등록은 나중 선택용 연결, 의존은 구현·실행에 필요한 관계를 뜻합니다. 데이터 화살표는 각 라벨의 행동(읽기·저장·전달 등)과 방향을 따릅니다. 노란 점선은 추정·미확인이며, 선택 시 관계색을 유지합니다.',
      'Registration links a target for later lookup; dependency means a component needs another to build or run. Data arrows follow each label’s action (read, write, pass, publish, consume) and direction. Yellow dotted lines mark uncertain or unverified connections. Selection keeps the relationship color.'));
  }

  function initializeCanvasResize() {
    const canvas=$('canvas'),handle=$('canvas-resize');
    const minimum=320,maximum=1600,storageKey='s2s-canvas-height';
    let drag=null;
    handle.setAttribute('aria-label',t('흐름도 높이','Diagram height'));
    handle.title=t('위아래로 드래그하거나 방향키로 높이 조절','Drag vertically or use arrow keys to resize');
    const sync=()=>{
      const height=Math.round(canvas.getBoundingClientRect().height);
      if(height) {
        handle.setAttribute('aria-valuenow',String(height));
        handle.setAttribute('aria-valuetext',height+t('픽셀',' pixels'));
      }
    };
    const persist=()=>{
      try {
        localStorage.setItem(storageKey,String(canvas.clientHeight));
      } catch { /* File storage may be unavailable; resizing still works. */ }
    };
    const center=()=>({
      x:(canvas.scrollLeft+canvas.clientWidth/2-$('stage').offsetLeft)/zoom,
      y:(canvas.scrollTop+canvas.clientHeight/2-$('stage').offsetTop)/zoom
    });
    const setHeight=(value,anchor=center())=>{
      const stage=$('stage'),cx=anchor.x,cy=anchor.y;
      canvas.style.height=Math.max(minimum,Math.min(maximum,Math.round(value)))+'px';
      if(graphWidth&&canvas.clientWidth) {
        // Preserve the graph point at the viewport center without relaying nodes.
        applyZoom();
        canvas.scrollLeft=cx*zoom+stage.offsetLeft-canvas.clientWidth/2;
        canvas.scrollTop=cy*zoom+stage.offsetTop-canvas.clientHeight/2;
        updateMini();
        positionPanel();
      }
      sync();
    };
    handle.addEventListener('pointerdown',event=>{
      if(event.button!==0||drag)return;
      event.preventDefault();stop();finishCamera();
      handle.focus({preventScroll:true});
      drag={id:event.pointerId,y:event.pageY,height:canvas.clientHeight,center:center()};
      handle.setPointerCapture(event.pointerId);handle.classList.add('resizing');
    });
    handle.addEventListener('pointermove',event=>{
      if(drag?.id===event.pointerId)setHeight(drag.height+event.pageY-drag.y,drag.center);
    });
    const endDrag=event=>{
      if(drag?.id!==event.pointerId)return;
      drag=null;handle.classList.remove('resizing');
      if(handle.hasPointerCapture(event.pointerId))handle.releasePointerCapture(event.pointerId);
      persist();
    };
    handle.addEventListener('pointerup',endDrag);
    handle.addEventListener('pointercancel',endDrag);
    handle.addEventListener('lostpointercapture',endDrag);
    handle.addEventListener('keydown',event=>{
      if(!['ArrowUp','ArrowDown','Home','End'].includes(event.key)||event.altKey||event.ctrlKey||event.metaKey)return;
      event.preventDefault();event.stopPropagation();stop();finishCamera();
      const step=event.shiftKey?100:40;
      setHeight(event.key==='Home'?minimum:event.key==='End'?maximum:canvas.clientHeight+(event.key==='ArrowDown'?step:-step));
      persist();
    });
    try {
      const saved=Number(localStorage.getItem(storageKey));
      if(Number.isFinite(saved)&&saved>=minimum&&saved<=maximum)setHeight(saved);
    } catch { /* Use the responsive default when file storage is unavailable. */ }
    new ResizeObserver(sync).observe(canvas);
    sync();
  }

  async function initialize() {
    // Card heights depend on actual text metrics. Load the offline font before
    // measuring so switching between cards and connections cannot move rows.
    if(document.fonts) {
      try {await document.fonts.load('12px S2S');await document.fonts.ready;}
      catch { /* Keep the fallback font usable when bundled font loading fails. */ }
    }
    if(isAtlas)document.body.classList.add('atlas-page');
    else document.body.classList.add('behavior-page');
    document.querySelector('.skip').textContent=t('그림으로 바로 이동','Skip to diagram');
    $('snapshot').textContent=data.snapshot.repository+' · '+(data.snapshot.commit?.slice(0,8)||t('Git 정보 없음','No Git snapshot'))+
      (data.snapshot.workingTreeClean===false ? t(' · 미커밋 변경 있음',' · Uncommitted changes') : '');
    if(data.snapshot.branch) $('snapshot').textContent+=' · '+data.snapshot.branch;
    $('snapshot').textContent+='\n'+data.snapshot.generatedAt;
    $('layer-label').textContent={atlas:t('01 / 프로젝트 지도','01 / PROJECT MAP'),behavior:t('02 / 동작과 협력','02 / HOW IT WORKS'),logic:t('03 / 규칙과 이유','03 / RULES & REASONS')}[data.layer];
    $('status-badge').textContent={complete:t('지정 범위 확인','Scoped analysis'),partial:t('일부 미확인','Partial analysis'),insufficient:t('근거 부족','Insufficient evidence')}[data.analysis.status];
    if(data.analysis.status!=='complete') $('status-badge').classList.add('uncertain');
    $('title').textContent=data.summary.title;$('purpose').textContent=data.summary.purpose;
    if(!isAtlas&&data.analysis.status!=='insufficient') {
      const guide=element('div',undefined,'reading-guide');guide.append(readingPath(data.layer==='logic'?3:2));
      $('purpose').after(guide);
    }
    $('review-details-title').textContent=t('분석 기준과 확인 범위','Analysis source and review scope');
    $('review-details-title').parentElement.open=data.provenance.kind==='synthetic';
    $('provenance').textContent=data.provenance.kind==='synthetic' ?
      t('합성 예시 · 화면과 계약을 검증하는 데이터입니다. 실제 프로젝트 분석 결과가 아닙니다.','Synthetic example · tests the viewer contract; not a real project analysis.') :
      data.provenance.description+(data.provenance.humanReviewed?'':t(' · 사람 검토 전',' · Pending human review'));
    for (const [key,label,missing] of [
      ['inputs',t('입력','INPUT'),t('입력 정보 미기록','Inputs not recorded')],
      ['outputs',t('결과','OUTPUT'),t('결과 정보 미기록','Outputs not recorded')]
    ]) {
      if($('io').childElementCount) $('io').append(element('span','→','io-arrow'));
      const box=element('div',undefined,'io-box');
      box.append(element('span',label,'io-tag'),element('span',data.summary[key].join(' · ')||missing,'io-text'));
      $('io').append(box);
    }
    for(const [kind,link] of Object.entries(data.links)) $('links').append(linkControl(kind,link));
    $('warnings').hidden=!data.warnings.length;
    $('warnings-title').textContent=t('확인할 점 ','Things to check: ')+data.warnings.length;
    $('warnings').open=data.analysis.status!=='complete'||data.warnings.some(w=>w.severity==='high');
    const warnings=element('ul');
    for(const warning of data.warnings) {
      const li=element('li',warning.message);
      for(const candidate of warning.candidates) li.append(element('div',candidate.label+' · '+candidate.file+':'+candidate.line,'warning-location'));
      warnings.append(li);
    }
    $('warning-list').append(warnings);
    renderTrustSummary();
    $('diagram-title').textContent=t('데이터가 흐르고, 판단이 일어나는 곳','Where data moves and decisions happen');
    $('diagram-hint').hidden=!!data.scenarios.length;
    $('diagram-hint').textContent=data.scenarios.length?'':
      t('관계도입니다. 실행 순서를 뜻하지 않습니다.','A relationship map; it does not imply execution order.');
    $('mode-label').textContent=t('표시 범위','Show');
    const modes=isAtlas?[['core',t('주요 구성','Main components')],['detail',t('전체 구성','All components')]]:
      [['core',t('주요 처리','Main processing')],['detail',t('전체 처리','All processing')]];
    for(const [value,label] of modes) {const option=element('option',label);option.value=value;$('mode').append(option);}
    renderLegend();
    $('mode').addEventListener('change',changeMode);
    $('close-panel').setAttribute('aria-label',t('설명 닫기','Close explanation'));
    $('close-panel').addEventListener('click',closePanel);
    $('player').hidden=true;
    $('previous').setAttribute('aria-label',t('이전 단계','Previous step'));
    $('next').setAttribute('aria-label',t('다음 단계','Next step'));
    $('previous').addEventListener('click',()=>{stop();setStep(stepIndex-1);});
    $('next').addEventListener('click',()=>{stop();setStep(stepIndex+1);});
    $('play').addEventListener('click',togglePlayback);stop();
    data.scenarios.forEach((s,i)=>{const option=element('option',scenarioTitle(s));option.value=i;$('scenario').append(option);});
    $('scenario').addEventListener('change',()=>{stop();scenarioIndex=Number($('scenario').value);setStep(0);updateNavigation();});
    for(const region of data.regions) {
      const block=element('div',undefined,'region');
      block.dataset.id=region.id;
      block.append(statusBadge(region),element('h3',region.label),element('p',region.summary));
      const evidenceButton=element('button',t('구역 근거 확인','View region evidence'));
      evidenceButton.type='button';
      evidenceButton.setAttribute('aria-label',region.label+' · '+t('구역 근거 확인','View region evidence'));
      evidenceButton.addEventListener('click',()=>{stop();showItem(region,true);});
      block.append(evidenceButton);
      for(const id of region.nodeIds) {const button=element('button',nodeMap.get(id).label);button.type='button';button.addEventListener('click',()=>{detail=true;$('mode').value='detail';draw();showItem(nodeMap.get(id),true);});block.append(button);}
      $('regions').append(block);
    }
    if(!isAtlas)for(const subject of data.subjects) $('regions').append(linkControl('behavior',subject.link,subject.label));
    $('rules-section').hidden=!data.rules.length;$('rules-title').textContent=t('어떤 규칙을 따르나요?','What rules apply?');
    for(const rule of data.rules) {
      const box=element('article',undefined,'rule-card');
      box.append(statusBadge(rule),element('p',rule.plainText),element('small',rule.condition+' → '+rule.outcome));
      const button=element('button',t('근거 확인','View evidence'));button.type='button';button.addEventListener('click',()=>showItem(rule,true));box.append(button);$('rules-list').append(box);
    }
    $('scope-title').textContent=t('설명 범위와 한계','Scope and limitations');
    const scope=element('div',undefined,'scope-body-grid');
    const included=element('div');list(included,t('포함한 범위','Included'),data.subject.scope.includes);list(included,t('제외한 범위','Excluded'),data.subject.scope.excludes);
    const limitations=element('div'),scopeSeen=new Set();list(limitations,t('확인하지 못한 내용','Unresolved'),data.analysis.unresolved,scopeSeen);list(limitations,t('탐색한 위치','Searched'),data.analysis.searched,scopeSeen);list(limitations,t('한계','Limitations'),data.summary.limitations,scopeSeen);list(limitations,t('다음 시도','Next attempts'),data.analysis.nextAttempts,scopeSeen);
    scope.append(included,limitations);$('scope-body').append(scope);
    if(isAtlas) {
      // Header metadata is hidden on narrow screens; keep an accessible copy
      // in the scope disclosure without calling a captured snapshot "current".
      list($('scope-body'),t('분석 기준 · 현재 소스와 다를 수 있음','Analysis snapshot · may differ from current source'),
        [$('snapshot').textContent]);
    }
    $('offline-note').textContent=t('오프라인 설명서 · 하위 페이지를 만든 뒤 상위 페이지를 새로 생성하면 링크가 갱신됩니다.','Offline explanation · regenerate the parent page after creating a child to update its links.');
    if(data.analysis.status==='insufficient') {
      $('workspace').hidden=true;$('insufficient').hidden=false;
      $('insufficient').append(element('h2',t('아직 설명할 근거가 충분하지 않습니다.','There is not enough evidence yet.')));
      list($('insufficient'),t('확인하지 못한 이유','Why'),data.analysis.unresolved);
      list($('insufficient'),t('살펴본 범위','Searched'),data.analysis.searched);
      list($('insufficient'),t('다음에 시도할 것','Next attempts'),data.analysis.nextAttempts);
    } else if(!isAtlas) {
      // Atlas layout is deferred until the reader opens a diagram (or restores
      // a diagram deep link). The entry does not need a hidden graph layout.
      draw();
      if(data.scenarios.length) setStep(0);
      selected=null;
      closePanel();
      paint();
    }
    let resizeTimer;
    addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{
      if(data.analysis.status!=='insufficient'&&view!=='overview') {
        finishCamera();
        const frame=$('canvas').getBoundingClientRect();
        const readingNode=processBoard()?(selectedNodeId()||[...$('node-layer').children].find(node=>{
          const box=node.getBoundingClientRect();return box.right>frame.left&&box.left<frame.right&&box.bottom>frame.top&&box.top<frame.bottom;
        })?.dataset.id||visibleNodes()[0]?.id):null;
        draw();
        positionPanel();
        if(isPlaying())revealStep(false);
        else if(!isAtlas&&regionMap.has(selected))revealRegion(selected);
        else if($('panel').classList.contains('open') && selectedNodeId())revealNode(selectedNodeId());
        else if(processBoard()&&readingNode)revealNode(readingNode,false,null,true);
        positionPanel();
      }
    },120);});
    let panelFrame;
    const schedulePanel = () => {
      cancelAnimationFrame(panelFrame);
      panelFrame = requestAnimationFrame(positionPanel);
    };
    addEventListener('scroll',schedulePanel,{passive:true});
    document.addEventListener('toggle',schedulePanel,true);
    addEventListener('wheel',()=>{if(cameraMotion || isPlaying())stop();},{passive:true});
    reducedMotion.addEventListener('change',()=>{if(reducedMotion.matches)finishCamera(true);paint();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&!$('copy-fallback').hidden){$('close-copy').click();return;}
      if(event.key==='Escape'&&$('panel').classList.contains('open'))closePanel();
      else keyboardNavigation(event);
    });
    initializeProcessContext();
    initializeCanvas();
    initializeCanvasResize();
    initializePanelDrag();
    initializeAtlas();
    // Do not serialize intermediate initialization states over a supplied link.
    navigationReady=true;
    if(location.hash.startsWith('#s2s='))restoreLocation(location.hash);
    else if(isAtlas) {
      if(location.hash&&location.hash!=='#'){view='overview';applyAtlasView();}
      else restoreLocation('');
    }
    addEventListener('hashchange',()=>restoreLocation(location.hash));
    const notice=$('navigation-notice');$('workspace').before(notice);
    document.documentElement.dataset.ready='true';
  }
  initialize();
})();
