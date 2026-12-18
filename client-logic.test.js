import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Test actual date/identity/loading and navigation logic without loading or emulating React/the DOM.
const source = readFileSync(new URL('./client.js', import.meta.url), 'utf8');
const begin = source.indexOf('    function localDay(');
const end = source.indexOf('    return {\n      inject:', begin);
assert.ok(begin > 0 && end > begin);
const {localDay, timeBounds, selectedChatNodeKeys, loadSelectedMessage, stepFindOccurrence, occurrencePosition, findRequest, escalateFind} = Function(`${source.slice(begin, end)}; return {localDay, timeBounds, selectedChatNodeKeys, loadSelectedMessage, stepFindOccurrence, occurrencePosition, findRequest, escalateFind};`)();
const settingsStart = source.indexOf('    function openPluginSettings(');
assert.ok(settingsStart > 0 && settingsStart < begin);
const openPluginSettings = Function(`${source.slice(settingsStart, begin)}; return openPluginSettings;`)();

test('settings shortcut opens this exact bundle without changing session or configuration', () => {
  const calls = [];
  assert.equal(openPluginSettings({get: name => {
    assert.equal(name, 'pluginNavigation');
    return {openBundle: name => calls.push(name)};
  }}), true);
  assert.deepEqual(calls, ['@lizimin/dsh-session-search']);
});

test('missing settings navigation fails explicitly and navigation exceptions remain observable', () => {
  for (const navigation of [undefined, {}, {openBundle: true}]) {
    assert.equal(openPluginSettings({get: () => navigation}), false);
  }
  assert.throws(() => openPluginSettings({get: () => ({openBundle: () => {throw new Error('unavailable');}})}), /unavailable/);
  assert.match(source, /catch \{setNavigationError\(true\);\}/);
  assert.match(source, /navigationError && h\('p', \{className: 'dss-error', role: 'alert'\}, t\('settingsUnavailable'\)\)/);
});

test('settings shortcut is a localized accessible header button, not a form submission', () => {
  const header = source.slice(source.indexOf("h('header', {className: 'dss-head'}"), source.indexOf("h('div', {className: 'dss-body'}"));
  assert.match(header, /type: 'button', title: t\('openSettings'\), 'aria-label': t\('openSettings'\), onClick: openSettings/);
  assert.match(header, /t\('settings'\)/);
  assert.match(source, /settings: 'Settings', openSettings: 'Open Session Search settings'/);
  assert.match(source, /settings: '设置', openSettings: '打开会话搜索设置'/);
});

// Exercise the actual navigation operations with service spies, not a rendered UI.
const navigationStart = source.indexOf('        function openHighlightedConversation(');
const navigationEnd = source.indexOf('        // Keep pages mounted', navigationStart);
assert.ok(navigationStart > 0 && navigationEnd > navigationStart);
const makeNavigation = Function('ctx', 'setHighlightIntent', 'getIntent', `${source.slice(navigationStart, navigationEnd).replace('const previous = highlightIntent;', 'const previous = getIntent();')}; return openHighlightedConversation;`);

// Exercise the actual focus-dismiss handler, without React/DOM emulation.
const pickerBlurStart = source.indexOf('onBlur: event => {', source.indexOf('        function MultiPicker('));
const pickerBlurEnd = source.indexOf('}, onKeyDown:', pickerBlurStart);
assert.ok(pickerBlurStart > 0 && pickerBlurEnd > pickerBlurStart);
const pickerBlur = Function('event', 'setOpen', source.slice(pickerBlurStart + 'onBlur: event => {'.length, pickerBlurEnd));

test('multiselect blur without a focus target leaves native label activation intact', () => {
  const closed = [];
  pickerBlur({relatedTarget: null, currentTarget: {contains: () => assert.fail('No destination to inspect')}}, value => closed.push(value));
  assert.deepEqual(closed, [], 'Clicking nonfocusable row text/padding must not unmount the checkbox before label activation');
});

test('multiselect keeps internal focus open and closes on definite outside focus', () => {
  for (const inside of [true, false]) {
    const target = {};
    const closed = [];
    pickerBlur({relatedTarget: target, currentTarget: {contains: value => {assert.equal(value, target); return inside;}}}, value => closed.push(value));
    assert.deepEqual(closed, inside ? [] : [false]);
  }
});

test('both scope pickers retain native whole-row labels and one checkbox change handler', () => {
  const picker = source.slice(source.indexOf('        function MultiPicker('), source.indexOf('        // Opaque warn fill'));
  assert.match(picker, /visible\.map\(option => h\('label', \{key: option\.id, className: 'dss-picker-option'/);
  assert.match(picker, /h\('input', \{type: 'checkbox', checked: selected\.has\(option\.id\), onChange:/);
  const rows = picker.slice(picker.indexOf("h('div', {className: 'dss-picker-list'"));
  assert.doesNotMatch(rows, /onClick:|preventDefault\(/, 'Native label activation must not be cancelled or double-toggled');
  assert.match(picker, /document\.addEventListener\('pointerdown', outside\)/);
  assert.match(picker, /event\.key === 'Escape' && open/);
  assert.equal((source.match(/h\(MultiPicker, \{label: t\('(workspace|session)'\)/g) || []).length, 2);
});

test('opening a highlighted result preserves native Conversation mode and matching options', () => {
  const calls = [];
  let intent = null;
  const navigate = makeNavigation({uiWorkspace: {openSession: id => calls.push(['open', id])}, layout: {selectPanel: id => calls.push(['panel', id])}}, value => {intent = value;}, () => intent);
  navigate({sessionId: 'selected-session', seq: 152}, {query: 'market', fuzzy: 'typo', matchCase: true, wholeWord: false, useRegex: false});
  assert.deepEqual(calls, [['open', 'selected-session'], ['panel', null]]);
  assert.deepEqual(intent, {sessionId: 'selected-session', seq: 152, spec: {query: 'market', fuzzy: 'typo', matchCase: true, wholeWord: false, useRegex: false}});
});

test('synchronous native-navigation failure restores the previous highlight intent', () => {
  const previous = {sessionId: 'previous'};
  let intent = previous;
  const navigate = makeNavigation({uiWorkspace: {openSession: () => {throw new Error('navigation unavailable');}}, layout: {selectPanel: () => assert.fail('No panel change after failure')}}, value => {intent = value;}, () => intent);
  assert.throws(() => navigate({sessionId: 'next', seq: 9}, {query: 'market'}), /navigation unavailable/);
  assert.equal(intent, previous);
});

test('clearing highlights restores null native mode, never the conversation string panel', () => {
  const start = source.indexOf('        const clearHighlights = () => {');
  const end = source.indexOf('        ctx.effect(', start);
  const clearCode = source.slice(start, end);
  for (const mounted of [false, true]) {
    const calls = [];
    const clear = Function('ctx', 'setHighlightIntent', 'highlightPanelMounted', `${clearCode}; return clearHighlights;`)({layout: {selectPanel: id => calls.push(['panel', id])}}, value => calls.push(['intent', value]), mounted);
    clear();
    assert.deepEqual(calls, mounted ? [['intent', null], ['panel', null]] : [['intent', null]]);
  }
});

test('custom calendar dates validate, allow open bounds and include the entire end day', () => {
  assert.equal(localDay('2026-02-30'), NaN);
  assert.equal(localDay('2026-13-01'), NaN);
  assert.equal(localDay('bad'), NaN);
  assert.equal(timeBounds('custom', '2026-10-29', '2026-10-28', 0), null);
  assert.equal(timeBounds('custom', '2026-02-30', '', 0), null);
  assert.deepEqual(timeBounds('custom', '', '', 0), {after: undefined, before: undefined});
  const bounds = timeBounds('custom', '2026-10-28', '2026-10-28', 0);
  assert.equal(bounds.after, new Date(2026, 9, 28).getTime());
  assert.equal(bounds.before, new Date(2026, 9, 29).getTime());
  assert.deepEqual(timeBounds('custom', '', '2026-10-28', 0), {after: undefined, before: bounds.before});
  assert.equal(new Date(localDay('0099-01-01')).getFullYear(), 99);
});

test('relative and calendar presets resolve from the provided clock, not render-time reads', () => {
  const now = new Date(2026, 9, 28, 12, 34, 56).getTime();
  assert.deepEqual(timeBounds('all', '', '', now), {});
  assert.deepEqual(timeBounds('24h', '', '', now), {after: now - 86400000, before: now});
  assert.deepEqual(timeBounds('7d', '', '', now), {after: now - 7 * 86400000, before: now});
  assert.deepEqual(timeBounds('today', '', '', now), {after: new Date(2026, 9, 28).getTime(), before: now});
  assert.deepEqual(timeBounds('month', '', '', now), {after: new Date(2026, 9, 1).getTime(), before: now});
});

test('selected events use exact Chat identities, including settled replies and tool results', () => {
  const nodes = new Map([
    ['user', {anchorSeq: 5, data: {seq: 5}}],
    ['assistant', {anchorSeq: 8, data: {finalNode: {seq: 12}}}],
    ['tool', {anchorSeq: 14, data: {root: {seq: 17}}}],
    ['next', {anchorSeq: 21, data: {seq: 21}}]
  ]);
  const chat = {order: [...nodes.keys()], nodes};
  assert.deepEqual(selectedChatNodeKeys(chat, 12), ['assistant']);
  assert.deepEqual(selectedChatNodeKeys(chat, 17), ['tool']);
  assert.deepEqual(selectedChatNodeKeys(chat, 5), ['user']);
  assert.deepEqual(selectedChatNodeKeys(chat, 10), [], 'Never choose a numerically nearby unrelated message');
  assert.deepEqual(selectedChatNodeKeys(chat, undefined), []);
  assert.deepEqual(selectedChatNodeKeys(null, 5), []);
});

test('history loads through the selected event only after binding is ready', async () => {
  let ready, finishLoad;
  const calls = [];
  const reference = {ready: new Promise(resolve => {ready = resolve;}), binding: {session: {loadThrough: seq => {
    calls.push(seq); return new Promise(resolve => {finishLoad = resolve;});
  }}}};
  const opened = loadSelectedMessage(reference, {seq: 152}, () => true);
  assert.deepEqual(calls, []);
  ready(); await Promise.resolve();
  assert.deepEqual(calls, [152]);
  finishLoad(); assert.equal(await opened, true);
});

test('stale or cleared navigation never opens or loads a different result', async () => {
  let current = false;
  const calls = [];
  const reference = {ready: Promise.resolve(), binding: {session: {loadThrough: async seq => {calls.push(seq); current = false;}}}};
  assert.equal(await loadSelectedMessage(reference, {seq: 2}, () => current), false);
  assert.deepEqual(calls, []);
  current = true;
  assert.equal(await loadSelectedMessage(reference, {seq: 2}, () => current), false);
  assert.deepEqual(calls, [2]);
  current = true;
  assert.equal(await loadSelectedMessage(reference, {}, () => current), true);
  assert.deepEqual(calls, [2]);
});

test('history load failures surface instead of silently opening the latest page', async () => {
  const reference = {ready: Promise.resolve(), binding: {session: {loadThrough: async () => {throw new Error('history unavailable');}}}};
  await assert.rejects(loadSelectedMessage(reference, {seq: 3}, () => true), /history unavailable/);
});

test('custom inclusive end date advances a calendar day across daylight-saving transitions', () => {
  const original = process.env.TZ;
  try {
    process.env.TZ = 'America/New_York';
    const spring = timeBounds('custom', '2026-03-08', '2026-03-08', 0);
    const fall = timeBounds('custom', '2026-11-01', '2026-11-01', 0);
    assert.equal(spring.before - spring.after, 23 * 3600000);
    assert.equal(fall.before - fall.after, 25 * 3600000);
    assert.equal(new Date(spring.before).getHours(), 0);
    assert.equal(new Date(fall.before).getHours(), 0);
  } finally {
    if (original === undefined) delete process.env.TZ; else process.env.TZ = original;
  }
});

test('occurrence stepping walks within messages, across messages, loads older pages and wraps both ways', () => {
  // counts are per newest-first item: the oldest message (item 2) holds the
  // occurrences at document positions 1-2, item 1 at 3, the newest (item 0)
  // at 4-7. Up = older (position decreases), down = newer (increases).
  const counts = [4, 1, 2];
  assert.equal(stepFindOccurrence(0, 0, [], 1, false), null);
  assert.deepEqual(stepFindOccurrence(0, 1, counts, 1, false), {index: 0, occurrence: 0}, 'Up steps to the earlier occurrence in the same message');
  assert.deepEqual(stepFindOccurrence(0, 0, counts, 1, false), {index: 1, occurrence: 0}, "Up from a message's first occurrence lands on the older message's last");
  assert.deepEqual(stepFindOccurrence(1, 0, counts, 1, false), {index: 2, occurrence: 1});
  assert.deepEqual(stepFindOccurrence(2, 1, counts, 1, false), {index: 2, occurrence: 0});
  assert.deepEqual(stepFindOccurrence(2, 0, counts, 1, true), {more: true}, 'Only stepping older past the loaded pages triggers loading more');
  assert.deepEqual(stepFindOccurrence(2, 0, counts, 1, false), {index: 0, occurrence: 3}, "Up from the oldest wraps to the newest message's last occurrence");
  assert.deepEqual(stepFindOccurrence(2, 0, counts, -1, false), {index: 2, occurrence: 1}, 'Down steps to the later occurrence in the same message');
  assert.deepEqual(stepFindOccurrence(2, 1, counts, -1, false), {index: 1, occurrence: 0}, "Down from a message's last occurrence lands on the newer message's first");
  assert.deepEqual(stepFindOccurrence(1, 0, counts, -1, false), {index: 0, occurrence: 0});
  assert.deepEqual(stepFindOccurrence(0, 0, counts, -1, false), {index: 0, occurrence: 1});
  assert.deepEqual(stepFindOccurrence(0, 3, counts, -1, false), {index: 2, occurrence: 0}, 'Down from the newest wraps to the oldest occurrence');
  // Stale or out-of-range positions clamp to the first occurrence.
  assert.deepEqual(stepFindOccurrence(9, 9, counts, 1, false), {index: 1, occurrence: 0}, 'An out-of-range position clamps to the first occurrence before stepping');
  assert.deepEqual(stepFindOccurrence(-1, -3, counts, -1, false), {index: 0, occurrence: 1});
});

test('occurrence positions count every matching word in conversation order', () => {
  // Newest message holds 4 occurrences, the older message 1, total 5.
  const counts = [4, 1];
  assert.equal(occurrencePosition(1, 0, counts, 5), 1, "The older message's only occurrence is document position 1");
  assert.equal(occurrencePosition(0, 0, counts, 5), 2);
  assert.equal(occurrencePosition(0, 3, counts, 5), 5);
  // Unloaded older pages fill the gap between the loaded occurrences and the total.
  assert.equal(occurrencePosition(1, 0, [2, 1], 8), 6);
  assert.equal(occurrencePosition(0, 0, [2, 1], 8), 7);
  assert.equal(occurrencePosition(0, 1, [2, 1], 8), 8);
  // Pre-counting fallback (counts all 1, total = event total) reproduces the
  // message-level position exactly: Math.max(1, total - index).
  for (const index of [0, 1, 2]) assert.equal(occurrencePosition(index, 0, [1, 1, 1], 5), 5 - index);
  assert.equal(occurrencePosition(0, 0, [], 0), 0);
  assert.equal(occurrencePosition(9, 9, [2], 2), 1, 'Out-of-range input clamps to the first occurrence');
});

test('the find bar searches exactly one conversation, newest first, final replies plus the user\'s inputs', () => {
  assert.deepEqual(findRequest('conversation-7', {query: 'market', matchCase: true, wholeWord: false, useRegex: true}), {
    action: 'search',
    sessionIds: ['conversation-7'],
    query: 'market',
    matchCase: true,
    wholeWord: false,
    useRegex: true,
    fuzzy: 'off',
    countOccurrences: true,
    includeSubagents: false,
    content: 'conversation',
    order: 'newest'
  }, 'Newest first: the first jump lands in the rendered tail and matches model final replies plus the user\'s own inputs, not tool/process or subagent text');
  assert.equal(findRequest('conversation-7', {query: 'market', fuzzy: 'typo'}).fuzzy, 'typo', 'An explicit fuzzy mode travels with the bar query');
  assert.equal(findRequest('conversation-7', {query: 'market', fuzzy: 'typo'}).countOccurrences, undefined, 'Occurrence counting is exact-mode only: fuzzy word edits have no well-defined count');
});

test('escalating the find bar hands the panel the same query and options, not the single-session scope', () => {
  const stored = {query: 'previous', matchCase: false, wholeWord: true, useRegex: false, fuzzy: 'subsequence', sessionIds: ['one', 'two'], finalOnly: true, view: 'session', order: 'newest'};
  const returned = escalateFind(stored, {query: 'market', matchCase: true, wholeWord: false, useRegex: true});
  assert.equal(returned, stored, 'The stored state object itself is updated so the panel adopts the query');
  assert.deepEqual(stored, {query: 'market', matchCase: true, wholeWord: false, useRegex: true, fuzzy: 'off', sessionIds: [], finalOnly: false, view: 'timeline', order: 'newest'}, 'Scope widens to all sessions in timeline view while the bar options (fuzzy has no bar toggle) replace the old ones and unrelated filters survive');
});

test('Ctrl+Shift+F always opens the panel while Ctrl+F opens the find bar', () => {
  const shortcut = source.slice(source.indexOf('          const keydown = event => {'), source.indexOf('          window.addEventListener(\'keydown\', keydown);'));
  assert.doesNotMatch(shortcut, /!event\.shiftKey/, 'Shift must not be filtered out before the F-key branch');
  assert.match(shortcut, /if \(event\.shiftKey\) \{ctx\.layout\.selectPanel\(PANEL\); focus\(\);\}/);
  assert.match(shortcut, /else openFind\(\);/);
});

test('the find bar is adopted by the mounted conversation shell, never a guessed session', () => {
  const adoption = source.slice(source.indexOf('        function HighlightedConversation('), source.indexOf('        function FindBar('));
  assert.match(adoption, /if \(intent\.mode === 'find' && intent\.sessionId == null\) \{/);
  assert.match(adoption, /const sessionKey = intent\?\.sessionId \?\? null;/);
  assert.match(adoption, /ctx\.sessions\.retain\(sessionKey, \{source: 'gateway'\}\)/, 'Retaining and releasing the session is keyed by the session, not by the find intent');
  assert.match(source, /if \(adopted \|\| highlightIntent !== pending\) return;\s*setHighlightIntent\(null\);/, 'An unadopted find intent falls back to opening the panel');
  assert.match(source, /\}, 600\);/);
});

test('opening the find bar wins the focus race against the remounted Chat composer', () => {
  const bar = source.slice(source.indexOf('        function FindBar('), source.indexOf('        function ConversationHighlights('));
  assert.match(bar, /findFocusListeners\.add\(refocus\);\s*refocus\(\);/);
  assert.match(bar, /const timer = setTimeout\(refocus, 0\);/, 'A post-commit re-assert beats the composer autofocus that runs after the mount effect');
  assert.match(bar, /const frame = requestAnimationFrame\(refocus\);/);
  assert.match(bar, /clearTimeout\(timer\); cancelAnimationFrame\(frame\);/);
});

test('the find bar commits only fresh jumps, skips IME composition and never remounts on stepping', () => {
  const bar = source.slice(source.indexOf('        function FindBar('), source.indexOf('        function ConversationHighlights('));
  assert.match(bar, /committed\.current === draftKey && active\.seq === seq/);
  assert.match(bar, /const seq = stepped \? hit\.seq : null;/, 'While only typing the committed intent has no seq, so the scan paints without jumping');
  assert.match(bar, /if \(!stepped\) \{setIndex\(0\); setOccurrence\(0\); setStepped\(true\);\}/, 'The first Enter jumps to the newest match instead of stepping past it');
  assert.match(bar, /React\.useEffect\(\(\) => \{setIndex\(0\); setStepped\(false\); setOccurrence\(0\); pending\.current = null; paintRef\.current = null;\}, \[draftKey\]\)/, 'A new draft resets stepping and forgets queued presses or paint info so typing never auto-jumps');
  assert.match(bar, /\.\.\.\(seq != null \? \{occurrence: place\} : \{\}\)/, 'Only a committed jump carries an occurrence; a typing intent stays occurrence-free');
  assert.match(bar, /event\.nativeEvent\.isComposing \|\| event\.nativeEvent\.keyCode === 229/);
  assert.match(source, /const find = intent\?\.mode === 'find' && intent\.sessionId === sessionId;/);
});

test('Enter and the arrow buttons follow the common find-bar direction convention', () => {
  const bar = source.slice(source.indexOf('        function FindBar('), source.indexOf('        function ConversationHighlights('));
  assert.match(bar, /step\(event\.shiftKey \? 1 : -1\)/, 'Enter steps down the conversation to the next (newer) match; Shift+Enter steps up to earlier ones');
  assert.match(bar, /findPrevious'\), 'aria-label': t\('findPrevious'\), disabled: !matches\.length, onClick: \(\) => step\(1\)\}, '↑'\)/, 'The up arrow steps up to earlier matches');
  assert.match(bar, /findNext'\), 'aria-label': t\('findNext'\), disabled: !matches\.length, onClick: \(\) => step\(-1\)\}, '↓'\)/, 'The down arrow steps down to newer matches');
  assert.match(bar, /occurrencePosition\(index, occurrence, occurrenceCounts, occurrenceAll\)/, 'The counter reports the occurrence position in conversation order, like a browser find bar');
  assert.match(bar, /if \(next\.more\) \{more\(\); pending\.current = direction; return;\}/, 'Only stepping older (up) past the loaded occurrences triggers loading more, and the press replays once the page lands');
});

test('the paint scan spends the budget on the matched rows, in view while typing', () => {
  const highlights = source.slice(source.indexOf('        function ConversationHighlights('), source.indexOf('        function openHighlightedConversation('));
  assert.match(highlights, /const matched = matchRows\(\);/);
  assert.match(highlights, /Number\.isSafeInteger\(active\.seq\) \? \[\.\.\.visibleRows, \.\.\.\(matched \|\| \[container\]\)\] :/);
  assert.match(highlights, /matched \? matched\.filter\(row => \{const rect = row\.getBoundingClientRect\(\); return rect\.bottom > 0 && rect\.top < window\.innerHeight;\}\) :/, 'While only typing the bar paints the matched rows in view, never look-alike text in tool bodies');
  assert.match(highlights, /rect\.bottom > 0 && rect\.top < window\.innerHeight/);
  assert.match(highlights, /if \(!matchSeqs\) return null;/, 'Panel jumps pass no match list and keep the whole-transcript scope');
  assert.match(highlights, /\}, \[active, root, sessionId, matchSeqs\]\);/, 'A newly arrived result page re-runs the scan so matches paint once they load');
  assert.match(source, /paint !== t\('highlightEmpty'\)/, 'The count line already covers the no-match case; no contradictory paint note');
  const bar = source.slice(source.indexOf('        function FindBar('), source.indexOf('        function ConversationHighlights('));
  assert.match(bar, /const matchSeqs = React\.useMemo\(\(\) => matchSeqKey \? matchSeqKey\.split\(','\)\.map\(Number\) : \[\], \[matchSeqKey\]\);/, 'The result page seqs flow into the highlight scope, memoized on a stable key');
  assert.match(bar, /h\(ConversationHighlights, \{sessionId, useChat, onStatus: setPaint, onPaint: handlePaint, matchSeqs\}\)/);
  assert.match(highlights, /const targets = \[\];/, 'Ranges inside the target rows are collected in document order');
  assert.match(highlights, /registry\.set\('dss-conversation-match-current', current\)/, 'The committed occurrence paints as the current match over the shared yellow background');
  assert.match(highlights, /Number\.isSafeInteger\(active\.occurrence\) \? active\.occurrence : 0/, 'Panel jump intents without an occurrence treat the first range as current');
  assert.match(highlights, /const clearPaint = \(\) => \{registry\.delete\('dss-conversation-match'\); registry\.delete\('dss-conversation-match-current'\);\};/);
  assert.match(source, /highlights\?\.delete\('dss-conversation-match'\); window\.CSS\?\.highlights\?\.delete\('dss-conversation-match-current'\);/, 'The escape cleanup clears both highlight layers');
});

test('Enter while the page is still loading is replayed when it lands', () => {
  const bar = source.slice(source.indexOf('        function FindBar('), source.indexOf('        function ConversationHighlights('));
  assert.match(bar, /if \(!query\.trim\(\)\) return;/, 'A blank query never queues a step');
  assert.match(bar, /if \(!matches\.length\) \{\s*if \(busy \|\| !page\) pending\.current = direction;\s*return;\s*\}/, 'A press during loading or debounce is remembered, not dropped');
  assert.match(bar, /React\.useEffect\(\(\) => \{\s*if \(pending\.current == null \|\| busy \|\| !page\) return;\s*const direction = pending\.current;\s*pending\.current = null;\s*stepRef\.current\(direction\);\s*\}, \[page, busy\]\)/, 'The remembered press replays exactly once when the awaited page lands');
});

test('a stalled counter skips its message\'s unpaintable occurrences in one press', () => {
  const bar = source.slice(source.indexOf('        function FindBar('), source.indexOf('        function ConversationHighlights('));
  assert.match(bar, /const handlePaint = React\.useCallback\(info => \{paintRef\.current = info;\}, \[\]\)/, 'Paint reports land in a ref without re-rendering the bar');
  assert.match(bar, /const stalled = painted && current && painted\.seq === Number\(current\.seq\) &&\s*painted\.count >= 0 && occurrence >= painted\.count && painted\.count < \(occurrenceCounts\[index\] \|\| 1\)/);
  assert.match(bar, /stalled \? \(direction > 0 \? Math\.max\(0, \(occurrenceCounts\[index\] \|\| 1\) - 1\) : 0\) : occurrence/);
  const highlights = source.slice(source.indexOf('        function ConversationHighlights('), source.indexOf('        function openHighlightedConversation('));
  assert.match(highlights, /if \(onPaint && Number\.isSafeInteger\(active\.seq\)\) onPaint\(\{seq: active\.seq, count: limited \? -1 : targets\.length\}\)/, 'The scan reports the painted-occurrence count so the bar can skip what the rendered text cannot show');
});
