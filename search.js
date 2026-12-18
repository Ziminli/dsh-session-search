import {createHash} from 'node:crypto';
import {Script} from 'node:vm';
import {catalog, finalDocuments, conversationDocuments, processDocuments, LIMIT} from './session-catalog.js';
export {catalog, workspaceCatalog, finalDocuments, conversationDocuments, processDocuments, workspaceSnapshot, LIMIT, UNGROUPED_WORKSPACE_ID} from './session-catalog.js';

export const MATCH_TIMEOUT_MS = 100;
export const MAX_SNIPPET = 640;
export const MAX_RANGES = 64;
export const MAX_HIGHLIGHT_TEXTS = 500;
export const MAX_HIGHLIGHT_TEXT = 200000;
export const MAX_HIGHLIGHT_RANGES = 256;
export const MAX_HIGHLIGHT_TOTAL_RANGES = 2048;
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
function string(value, name, max = 1024) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error(`${name} must be nonempty text of at most ${max} characters`);
  return value;
}
function selection(input, singular, plural, max) {
  let values = input[plural];
  if (typeof values === 'string') {
    try {values = JSON.parse(values);} catch {throw new Error(`${plural} must be an array or JSON array string`);}
  }
  if (values === undefined) values = [];
  if (!Array.isArray(values) || values.length > max) throw new Error(`${plural} must be an array of at most ${max} IDs`);
  values = Array.from(values, value => string(value, plural, 512));
  if (input[singular] !== undefined) {
    const legacy = string(input[singular], singular, 512);
    if (values.length) throw new Error(`${singular} cannot be combined with nonempty ${plural}`);
    values = [legacy];
  }
  return [...new Set(values)].sort();
}
const MAX_DATE_MS = 8640000000000000;
function timestamp(value, name) {
  if (value === undefined) return undefined;
  if (typeof value === 'string' && /^[+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/iu.test(value)) value = Number(value);
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || Math.abs(value) > MAX_DATE_MS) {
    throw new Error(`${name} must be a finite safe integer Unix epoch millisecond timestamp within the JavaScript Date range`);
  }
  return value;
}
function flag(value, name) {
  if (value === undefined || value === false || value === 'false') return false;
  if (value === true || value === 'true') return true;
  throw new Error(`${name} must be a boolean`);
}
function choice(value, fallback, values, name) {
  const result = value ?? fallback;
  if (!values.includes(result)) throw new Error(`Invalid ${name}`);
  return result;
}
export class SearchMatchError extends Error {
  constructor(message, code) {super(message); this.name = 'SearchMatchError'; this.code = code;}
}

// Pattern compilation and both matchers run INSIDE the timed VM, including
// iteration, snippet construction and serialization. User input is data only;
// it is never interpolated into JavaScript source or evaluated as JavaScript.
function compileMatchPattern(spec) {
  const source = spec.useRegex ? spec.query : spec.query.trim().split(/\s+/u)
    .map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
  // Noncapturing wrapping preserves numbered backreferences. Putting boundaries
  // in the pattern permits alternatives/backtracking to find a whole match.
  const flags = spec.matchCase ? 'gu' : 'giu';
  // Validate the source in its own right: an unmatched parenthesis must not
  // become valid by accidentally closing our whole-word wrapper.
  const rawPattern = new RegExp(source, flags);
  const bounded = spec.wholeWord ? `(?<![\\p{L}\\p{N}_])(?:${source})(?![\\p{L}\\p{N}_])` : source;
  return spec.wholeWord ? new RegExp(bounded, flags) : rawPattern;
}
function matchDocumentList(documents, spec, maxSnippet, maxRanges, fullDocument, pattern) {
  const hits = [];
  let totalRanges = 0, truncated = false;
  // Occurrence counting scans the WHOLE document, not just the snippet
  // window, so a reply's hit can report "4 occurrences" while only the
  // in-window ranges paint as highlights. It runs after the snippet loop and
  // resets lastIndex itself, so it cannot disturb that loop's position.
  const countAll = spec.countOccurrences ? text => {
    pattern.lastIndex = 0;
    let count = 0;
    for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
      count++;
      if (!match[0].length) {
        if (pattern.lastIndex >= text.length) break;
        pattern.lastIndex += text.codePointAt(pattern.lastIndex) > 0xffff ? 2 : 1;
      }
    }
    return count;
  } : undefined;
  for (const doc of documents) {
    if (fullDocument && totalRanges >= fullDocument.maxTotalRanges) {truncated = true; break;}
    const text = doc.text;
    pattern.lastIndex = 0;
    let match = pattern.exec(text);
    if (!match) continue;
    let start = fullDocument ? 0 : Math.max(0, match.index - 100);
    // Keep snippet edges between code points, while offsets remain UTF-16.
    if (start > 0 && /[\uDC00-\uDFFF]/u.test(text[start]) && /[\uD800-\uDBFF]/u.test(text[start - 1])) start--;
    let end = fullDocument ? text.length : Math.min(text.length, start + Math.min(maxSnippet - 2, Math.max(360, match[0].length + 140)));
    if (end < text.length && /[\uDC00-\uDFFF]/u.test(text[end]) && /[\uD800-\uDBFF]/u.test(text[end - 1])) end--;
    const prefix = start ? '…' : '';
    const ranges = [];
    const rangeLimit = fullDocument ? Math.min(maxRanges, fullDocument.maxTotalRanges - totalRanges) : maxRanges;
    let rangesTruncated = false;
    do {
      const from = match.index;
      const to = from + match[0].length;
      if (from > end || (from === end && to !== from)) break;
      if (to >= start) {
        if (fullDocument && ranges.length >= rangeLimit) {rangesTruncated = true; break;}
        ranges.push({start: Math.max(start, from) - start + prefix.length, end: Math.min(end, to) - start + prefix.length});
        if (to > end) rangesTruncated = true;
      }
      // Only the highlight list is capped; the document itself is still a hit.
      if (!fullDocument && ranges.length >= rangeLimit) {rangesTruncated = true; break;}
      if (!match[0].length) {
        if (pattern.lastIndex >= text.length) break;
        pattern.lastIndex += text.codePointAt(pattern.lastIndex) > 0xffff ? 2 : 1;
      }
      if (pattern.lastIndex > end) break;
      // Always match against the original full text, never a sliced snippet:
      // anchors, lookbehind/lookahead and whole-word context must stay intact.
      match = pattern.exec(text);
    } while (match);
    if (fullDocument) {
      totalRanges += ranges.length;
      if (rangesTruncated) truncated = true;
      hits.push({index: doc.index, ranges, ...(rangesTruncated ? {rangesTruncated: true} : {})});
    } else hits.push({seq: doc.seq, time: doc.time, type: doc.type,
      snippet: prefix + text.slice(start, end) + (end < text.length ? '…' : ''), ranges,
      ...(rangesTruncated ? {rangesTruncated: true} : {}),
      ...(countAll ? {occurrences: countAll(text)} : {})});
  }
  return JSON.stringify(fullDocument ? {items: hits, ...(truncated ? {truncated: true} : {})} : hits);
}
// All helpers, the full-document literal presence scan, candidate scans, DP,
// and snippet work run within the SAME per-session VM deadline; none run in the
// service/catalog loop. Literal presence is independent of fuzzy candidates:
// exact substrings can exist even when a whole candidate word is not a fuzzy hit.
// The per-QUERY compilation (exact pattern, token stream, case-folding table)
// is hoisted to compileFuzzyTable and built once per search, not once per
// session; only per-session matching work runs under the VM deadline.
function matchFuzzyDocumentList(documents, spec, maxSnippet, maxRanges, fullDocument, fuzzy) {
  const exactPattern = fuzzy.exactPattern;
  let hasExactMatches = false;
  if (!fullDocument) for (const doc of documents) {
    exactPattern.lastIndex = 0;
    if (exactPattern.test(doc.text)) {hasExactMatches = true; break;}
  }
  const wordCharacter = fuzzy.wordCharacter, wordAt = fuzzy.wordAt, spaceAt = fuzzy.spaceAt;
  const characters = fuzzy.characters, comparable = fuzzy.comparable, tokens = fuzzy.tokens;
  function wordMatch(token, value, offset) {
    const limit = spec.fuzzy === 'typo' ? token.length + token.edits : 4 * token.length + 8;
    // Reject enormous candidate words before allocating a code-point array.
    if (value.length > 2 * limit) return null;
    const points = Array.from(value);
    if (points.length > limit) return null;
    if (spec.fuzzy === 'subsequence') {
      // Latest starts for each query prefix find the tightest window in O(n*m).
      // Descending updates ensure repeated query letters consume distinct points.
      const starts = new Array(token.length).fill(-1);
      let bestStart = -1, bestEnd = -1;
      for (let i = 0; i < points.length; i++) {
        for (let k = Math.min(i, token.length - 1); k >= 0; k--) {
          if (!token.equal[k](points[i]) || (k > 0 && starts[k - 1] < 0)) continue;
          starts[k] = k === 0 ? i : starts[k - 1];
          if (k === token.length - 1 && (bestStart < 0 || i - starts[k] < bestEnd - bestStart)) {
            bestStart = starts[k]; bestEnd = i;
          }
        }
      }
      if (bestStart < 0) return null;
      const positions = [];
      let position = offset;
      for (const point of points) {positions.push(position); position += point.length;}
      const ranges = [];
      for (let i = bestEnd, k = token.length - 1; k >= 0; i--) {
        if (token.equal[k](points[i])) {
          ranges.push({start: positions[i], end: positions[i] + points[i].length}); k--;
        }
      }
      return ranges.reverse();
    }
    const m = token.length, n = points.length, bound = token.edits;
    if (Math.abs(m - n) > bound) return null;
    if (m === n && points.every((point, index) => token.equal[index](point))) return [{start: offset, end: offset + value.length}];
    if (!bound) return null;
    // Banded optimal-string-alignment DP, not unrestricted Damerau distance.
    // Each row needs its predecessor and the row before it for one adjacent
    // transposition; the length bound and band keep work bounded per word.
    const infinity = bound + 1;
    let older, previous = Array.from({length: n + 1}, (_, j) => j <= bound ? j : infinity);
    for (let i = 1; i <= m; i++) {
      const current = new Array(n + 1).fill(infinity);
      if (i <= bound) current[0] = i;
      for (let j = Math.max(1, i - bound); j <= Math.min(n, i + bound); j++) {
        current[j] = Math.min(previous[j] + 1, current[j - 1] + 1,
          previous[j - 1] + (token.equal[i - 1](points[j - 1]) ? 0 : 1));
        if (i > 1 && j > 1 && token.equal[i - 1](points[j - 2]) && token.equal[i - 2](points[j - 1])) {
          current[j] = Math.min(current[j], older[j - 2] + 1);
        }
      }
      older = previous;
      previous = current;
    }
    return previous[n] <= bound ? [{start: offset, end: offset + value.length}] : null;
  }
  function before(text, offset) {
    if (!offset) return '';
    const last = text.charCodeAt(offset - 1);
    return text.slice(offset - (last >= 0xdc00 && last <= 0xdfff && offset > 1 &&
      text.charCodeAt(offset - 2) >= 0xd800 && text.charCodeAt(offset - 2) <= 0xdbff ? 2 : 1), offset);
  }
  function matchAt(text, start) {
    if (spec.wholeWord && wordCharacter.test(before(text, start))) return null;
    let offset = start;
    const ranges = [];
    for (const token of tokens) {
      if (token.kind === 'word') {
        wordAt.lastIndex = offset;
        const candidate = wordAt.exec(text);
        if (!candidate) return null;
        const selected = wordMatch(token, candidate[0], offset);
        if (!selected) return null;
        ranges.push(...selected);
        offset = wordAt.lastIndex;
      } else if (token.kind === 'space') {
        spaceAt.lastIndex = offset;
        const candidate = spaceAt.exec(text);
        if (!candidate) return null;
        ranges.push({start: offset, end: spaceAt.lastIndex});
        offset = spaceAt.lastIndex;
      } else {
        if (!text.startsWith(token.value, offset)) return null;
        ranges.push({start: offset, end: offset + token.value.length});
        offset += token.value.length;
      }
    }
    if (spec.wholeWord && offset < text.length && wordCharacter.test(String.fromCodePoint(text.codePointAt(offset)))) return null;
    return {start, end: offset, ranges};
  }
  const hits = [];
  let totalRanges = 0, truncated = false;
  for (const doc of documents) {
    if (fullDocument && totalRanges >= fullDocument.maxTotalRanges) {truncated = true; break;}
    const text = doc.text;
    // Streaming tokens avoid storing the entire document or searching arbitrary
    // substrings of a candidate word. Punctuation can start at any code point.
    const candidates = /[\p{L}\p{N}_]+|[^\p{L}\p{N}_]/gu;
    let candidate, first, start, end, prefix;
    const ranges = [];
    const rangeLimit = fullDocument ? Math.min(maxRanges, fullDocument.maxTotalRanges - totalRanges) : maxRanges;
    let rangesTruncated = false;
    while ((candidate = candidates.exec(text))) {
      if (first && candidate.index >= end) break;
      const match = matchAt(text, candidate.index);
      if (!match) continue;
      if (!first) {
        first = match;
        start = fullDocument ? 0 : Math.max(0, match.start - 100);
        if (start > 0 && /[\uDC00-\uDFFF]/u.test(text[start]) && /[\uD800-\uDBFF]/u.test(text[start - 1])) start--;
        end = fullDocument ? text.length : Math.min(text.length, start + Math.min(maxSnippet - 2, Math.max(360, match.end - match.start + 140)));
        if (end < text.length && /[\uDC00-\uDFFF]/u.test(text[end]) && /[\uD800-\uDBFF]/u.test(text[end - 1])) end--;
        prefix = start ? '…' : '';
      }
      // Merge touching highlights: typo highlights complete words, subsequence
      // highlights selected code points only; literal separators stay visible.
      for (const range of match.ranges) {
        if (range.start >= end) {rangesTruncated = true; break;}
        if (range.end > end) rangesTruncated = true;
        const from = Math.max(start, range.start) - start + prefix.length;
        const to = Math.min(end, range.end) - start + prefix.length;
        const last = ranges[ranges.length - 1];
        if (last && last.end === from) last.end = to;
        else if (ranges.length < rangeLimit) ranges.push({start: from, end: to});
        else {rangesTruncated = true; break;}
      }
      // Highlight caps do not affect whether the document is counted as a hit.
      if (rangesTruncated || (!fullDocument && ranges.length >= rangeLimit)) {rangesTruncated = true; break;}
      candidates.lastIndex = match.end;
    }
    if (first) {
      if (fullDocument) {
        totalRanges += ranges.length;
        if (rangesTruncated) truncated = true;
        hits.push({index: doc.index, ranges, ...(rangesTruncated ? {rangesTruncated: true} : {})});
      } else hits.push({seq: doc.seq, time: doc.time, type: doc.type,
        snippet: prefix + text.slice(start, end) + (end < text.length ? '…' : ''), ranges,
        ...(rangesTruncated ? {rangesTruncated: true} : {})});
    }
  }
  return JSON.stringify(fullDocument ? {items: hits, ...(truncated ? {truncated: true} : {})} : {hits, hasExactMatches});
}
// Per-QUERY fuzzy compilation: exact pattern, token stream, and the Unicode
// case-folding table depend only on `spec`, never on a session's documents, so
// they are built once per search in the host context instead of once per
// session inside the VM. The closures are shared read-only; sticky regexes are
// always re-anchored before use, and VM runs are synchronous, so interleaved
// concurrent searches cannot observe torn state.
function compileFuzzyTable(spec, exactPattern) {
  const wordCharacter = /[\p{L}\p{N}_]/u;
  const wordAt = /[\p{L}\p{N}_]+/uy;
  const spaceAt = /\s+/uy;
  const characters = new Map();
  function comparable(character) {
    if (spec.matchCase) return candidate => candidate === character;
    // Unicode simple case folding, like the exact /iu branch. Folding a whole
    // string with toLowerCase() can expand İ and corrupt both matching/offsets.
    if (!characters.has(character)) {
      const escaped = character.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = new RegExp(`^(?:${escaped})$`, 'iu');
      characters.set(character, candidate => pattern.test(candidate));
    }
    return characters.get(character);
  }
  const tokens = Array.from(spec.query.trim().matchAll(/[\p{L}\p{N}_]+|\s+|[^\p{L}\p{N}_\s]/gu), match => {
    const value = match[0];
    if (/^\s/u.test(value)) return {kind: 'space'};
    if (!wordCharacter.test(value)) return {kind: 'literal', value};
    const points = Array.from(value);
    return {kind: 'word', length: points.length, equal: points.map(comparable),
      edits: points.length <= 3 ? 0 : points.length <= 7 ? 1 : 2};
  });
  return {exactPattern, wordCharacter, wordAt, spaceAt, characters, comparable, tokens};
}
// Compile everything a query needs before any service read, so an invalid
// expression fails fast with the same error either path would have produced,
// and per-session VM work never recompiles query-wide state.
function compileMatchers(spec) {
  try {
    const pattern = compileMatchPattern(spec);
    return {pattern, fuzzy: spec.fuzzy === 'off' ? undefined : compileFuzzyTable(spec, pattern)};
  } catch (error) {
    if (error instanceof SyntaxError) throw new SearchMatchError(`Invalid regular expression: ${error.message}`, 'INVALID_REGEX');
    throw error;
  }
}
const matchingScript = new Script(`(${matchDocumentList.toString()})(documents, spec, maxSnippet, maxRanges, fullDocument, pattern)`, {filename: 'session-search-matcher-v1.9.vm.js'});
const fuzzyMatchingScript = new Script(`(${matchFuzzyDocumentList.toString()})(documents, spec, maxSnippet, maxRanges, fullDocument, fuzzy)`, {filename: 'session-search-fuzzy-v1.8.vm.js'});
function matchDocuments(documents, spec, fullDocument, pattern, fuzzy) {
  try {
    // One deadline covers the complete per-session document list, NOT one
    // budget per candidate or exec call. No regex executes outside this VM.
    const script = spec.fuzzy === 'off' ? matchingScript : fuzzyMatchingScript;
    return JSON.parse(script.runInNewContext({documents, spec, fullDocument,
      ...(spec.fuzzy === 'off' ? {pattern} : {fuzzy}),
      maxSnippet: MAX_SNIPPET,
      maxRanges: fullDocument ? MAX_HIGHLIGHT_RANGES : MAX_RANGES},
      {timeout: MATCH_TIMEOUT_MS, contextCodeGeneration: {strings: false, wasm: false}}));
  } catch (error) {
    if (error?.code === 'ERR_SCRIPT_EXECUTION_TIMEOUT') {
      throw new SearchMatchError(`Search matching timed out after ${MATCH_TIMEOUT_MS}ms for ${fullDocument ? 'the highlight batch' : 'one session'}. Simplify the expression or narrow the scope. No partial results returned.`, 'SEARCH_MATCH_TIMEOUT');
    }
    if (error?.name === 'SyntaxError') throw new SearchMatchError(`Invalid regular expression: ${error.message}`, 'INVALID_REGEX');
    throw new SearchMatchError(`Search matching failed: ${error instanceof Error ? error.message : String(error)}`, 'SEARCH_MATCH_FAILED');
  }
}

// Cross-query cache of PROJECTED documents, never of raw events. The DSH Host
// retains only a handful of cold prepared observations (SESSION_QUERY_DEFAULT_
// PREPARED_SESSION_CACHE_SIZE = 5), so sequential content scans over hundreds
// of sessions re-read and re-parse nearly every log on EVERY query — with the
// 300ms live-search debounce this multiplies transient heap until the Host
// process dies. Caching the projection (text documents, one entry per session
// and content mode) keyed by the catalog's cheap row stamp keeps repeat scans
// off the engine entirely.
//
// Freshness contract, verified against dsh-session-query@0.2.2-rc.3:
// - `SessionObservation.revision` (the durable persistence revision) exists
//   ONLY on cold prepared observations, and no cheap per-session probe exposes
//   it without paying for the read, so it cannot validate entries between
//   queries. It is recorded for drift detection whenever an observation
//   happens anyway.
// - Rows currently live in the Host (`running`/`agentAvailable`) are never
//   served from cache and always observed; a live observation drops the
//   session's entry. DSH appends (replies, compaction, pruning) happen on live
//   sessions, so a COLD session's log cannot change underneath the stamp.
// - The stamp pairs the catalog row's `updatedAt` (latest prompt time) with
//   `formatStatus`; any new prompt or persistence migration changes it.
// - Residual gap: hand-edited session files on disk while cold. DSH's own FTS
//   catches that via stat revisions; we accept and document it.
export const CACHE_MAX_CHARS = 32 * 1024 * 1024;
export const SCAN_MAX_CHARS = 256 * 1024 * 1024;
const CACHE_ENTRY_MAX_CHARS = CACHE_MAX_CHARS >> 2;
const yieldToEventLoop = () => new Promise(resolve => setImmediate(resolve));
const documentsChars = documents => {let chars = 0; for (const document of documents) chars += document.text.length; return chars;};
export function createSessionCache(maxChars = CACHE_MAX_CHARS) {
  const entries = new Map(); // `${sessionId}\u0000${content}` → entry, LRU-ordered
  let total = 0;
  const stamp = row => `${row.updatedAt ?? 0}|${row.formatStatus ?? ''}`;
  const forget = key => {const entry = entries.get(key); if (entry) {total -= entry.chars; entries.delete(key);}};
  return {
    get(row, content) {
      const key = `${row.sessionId}\u0000${content}`;
      const entry = entries.get(key);
      // Reuse only while the cheap catalog stamp is unchanged; any mismatch
      // falls through to a fresh observation, which repairs or drops the entry.
      if (!entry || entry.stamp !== stamp(row)) return undefined;
      entries.delete(key); entries.set(key, entry); // most-recently-used last
      return entry.documents;
    },
    record(row, content, observation, documents) {
      const key = `${row.sessionId}\u0000${content}`;
      if (observation.source !== 'prepared' || observation.revision === undefined) {forget(key); return;}
      forget(key); // replace on drift; the stamp below revalidates future reuse
      const chars = documentsChars(documents);
      // One oversized session must not flush the whole working set.
      if (chars > Math.min(CACHE_ENTRY_MAX_CHARS, maxChars)) return;
      entries.set(key, {documents, chars, stamp: stamp(row), revision: observation.revision,
        cursor: observation.cursor, inheritedEventCount: observation.inheritedEventCount});
      total += chars;
      while (total > maxChars && entries.size > 1) {
        const oldest = entries.keys().next().value;
        forget(oldest);
      }
    },
    clear() {entries.clear(); total = 0;},
    stats() {return {entries: entries.size, chars: total};},
  };
}

function matchOptions(input) {
  const matchCase = flag(input.matchCase, 'matchCase');
  const wholeWord = flag(input.wholeWord, 'wholeWord');
  const useRegex = flag(input.useRegex, 'useRegex');
  if (input.fuzzy === null) throw new Error('Invalid fuzzy mode');
  const fuzzy = choice(input.fuzzy, 'off', ['off', 'typo', 'subsequence'], 'fuzzy mode');
  if (useRegex && fuzzy !== 'off') throw new Error('useRegex cannot be combined with fuzzy matching. Set fuzzy to off.');
  return {matchCase, wholeWord, useRegex, fuzzy};
}
function matchQuery(value, fuzzy) {
  const query = string(value, 'query');
  if (fuzzy !== 'off') {
    if (Array.from(query).length > 128) throw new Error('Fuzzy query must contain at most 128 Unicode code points.');
    if ((query.match(/[\p{L}\p{N}_]+/gu) || []).length > 16) throw new Error('Fuzzy query must contain at most 16 word terms (Unicode letters, numbers, or underscore).');
  }
  return query;
}
// Rendered text is transient request data: no catalog, storage or tool access.
// Full-document ranges reuse the search algorithms and one timed VM batch.
export function highlightText(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Expected a highlight request');
  const options = matchOptions(input);
  const query = matchQuery(input.query, options.fuzzy);
  if (!Array.isArray(input.texts) || input.texts.length > MAX_HIGHLIGHT_TEXTS) throw new Error(`texts must be an array of at most ${MAX_HIGHLIGHT_TEXTS} text blocks`);
  let size = 0;
  const documents = Array.from(input.texts, (text, index) => {
    if (typeof text !== 'string') throw new Error('Every text block must be a string');
    size += text.length;
    if (size > MAX_HIGHLIGHT_TEXT) throw new Error(`texts exceed ${MAX_HIGHLIGHT_TEXT} UTF-16 code units`);
    return {text, index};
  });
  const matchers = compileMatchers({query, ...options});
  return matchDocuments(documents, {query, ...options}, {maxTotalRanges: MAX_HIGHLIGHT_TOTAL_RANGES}, matchers.pattern, matchers.fuzzy);
}

export async function search(services, input, signal = new AbortController().signal, cache = undefined, limits = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Expected a search request');
  signal.throwIfAborted();
  const action = choice(input.action, 'search', ['sessions', 'search', 'groups'], 'action');
  const includeSubagents = flag(input.includeSubagents, 'includeSubagents');
  const includeArchived = flag(input.includeArchived, 'includeArchived');
  const {matchCase, wholeWord, useRegex, fuzzy} = matchOptions(input);
  const content = choice(input.content, 'final', ['final', 'conversation', 'all'], 'content mode');
  const order = choice(input.order, 'newest', ['newest', 'oldest'], 'result order');
  // Occurrence counting powers the find bar's per-occurrence counter. It is
  // exact-matcher only: a fuzzy hit's word edits have no well-defined count.
  const countOccurrences = flag(input.countOccurrences, 'countOccurrences');
  if (countOccurrences && (action !== 'search' || fuzzy !== 'off')) throw new Error('countOccurrences is only valid for exact (non-fuzzy) search actions.');
  const options = {includeSubagents, includeArchived, content, order, matchCase, wholeWord, useRegex, fuzzy, countOccurrences};
  const query = action !== 'sessions' ? matchQuery(input.query, fuzzy) : undefined;
  const sessionIds = selection(input, 'sessionId', 'sessionIds', 1000);
  const workspaceIds = selection(input, 'workspaceId', 'workspaceIds', 200);
  const after = timestamp(input.after, 'after'), before = timestamp(input.before, 'before');
  if (after !== undefined && before !== undefined && after >= before) throw new Error('after must be less than before');
  const bounded = after !== undefined || before !== undefined;
  const key = digest(['v1.9', action, query, sessionIds, workspaceIds, after, before, options]);
  let cursor;
  if (input.cursor !== undefined) {
    try {
      cursor = JSON.parse(Buffer.from(string(input.cursor, 'cursor', 16384), 'base64url').toString());
      if (cursor.key !== key || !Number.isSafeInteger(cursor.offset) || cursor.offset < 0 || typeof cursor.version !== 'string') throw new Error();
    } catch {throw new Error('Invalid search cursor. Search again.');}
  }
  const spec = {query, matchCase, wholeWord, useRegex, fuzzy, countOccurrences};
  // Compile the whole query (exact pattern plus fuzzy tables) once per
  // search, before any service reads and before any per-session VM run.
  // Sessions actions never match documents, so they skip compilation.
  const matchers = action === 'sessions' ? undefined : compileMatchers(spec);
  if (matchers) matchDocuments([], spec, undefined, matchers.pattern, matchers.fuzzy);
  const {items: rows, workspaces} = await catalog(services, options, signal);
  const workspaceSelection = new Set(workspaceIds), sessionSelection = new Set(sessionIds);
  const byWorkspace = new Map(workspaces.map(item => [item.workspaceId, item]));
  const bySession = new Map(rows.map(row => [row.sessionId, row]));
  for (const id of workspaceIds) {
    if (!byWorkspace.has(id)) throw new Error('Workspace is unavailable. Refresh the workspace list and search again.');
  }
  for (const id of sessionIds) {
    const selected = bySession.get(id);
    if (!selected) throw new Error('Session is unavailable or excluded. Refresh the list or enable its archive/subagent scope.');
    if (workspaceIds.length && !workspaceSelection.has(selected.workspaceId)) throw new Error('Session does not belong to the selected workspace scope. Choose a session in a selected workspace or clear the session scope.');
  }
  const eligible = rows.filter(row => (!sessionIds.length || sessionSelection.has(row.sessionId)) && (!workspaceIds.length || workspaceSelection.has(row.workspaceId)));
  const workspaceId = workspaceIds.length === 1 ? workspaceIds[0] : undefined;
  const workspace = byWorkspace.get(workspaceId);
  const scope = {scope: sessionIds.length === 1 ? sessionIds[0] : 'all', workspaceId: workspaceId ?? null,
    workspaceTitle: workspace?.title || '', workspacePath: workspace?.path || '', workspaces,
    sessionIds, workspaceIds, after: after ?? null, before: before ?? null};
  if (action === 'sessions') return {...scope, ...options, items: eligible};
  const items = [], warnings = [];
  let hasExactMatches = false, scanned = 0, scanTruncated = false;
  // Fresh reads materialize and parse whole session logs before projection;
  // budget them per scan so a pathological profile truncates instead of
  // exhausting Host heap. Cached projections cost nothing against the budget.
  const {scanMaxChars = SCAN_MAX_CHARS} = limits;
  let scannedChars = 0;
  const applyProjection = (row, projected) => {
    // Project full turns first: cutting events can erase a turn's completion
    // or wrongly promote an earlier assistant message into its final reply.
    // Filter before BOTH fuzzy exact-presence scans and hit aggregation.
    const documents = bounded ? projected.filter(doc => Number.isSafeInteger(doc.time) && Math.abs(doc.time) <= MAX_DATE_MS &&
      (after === undefined || doc.time >= after) && (before === undefined || doc.time < before)) : projected;
    const matched = matchDocuments(documents, spec, undefined, matchers.pattern, matchers.fuzzy);
    const hits = fuzzy === 'off' ? matched : matched.hits;
    if (fuzzy !== 'off' && matched.hasExactMatches) hasExactMatches = true;
    for (const hit of hits) items.push({...row, ...hit});
  };
  for (const row of eligible) {
    signal.throwIfAborted();
    try {
      // Live sessions are never served from cache and always observed fresh:
      // DSH appends land on live sessions, so any cached projection of one is
      // stale by definition.
      const live = row.running === true || row.agentAvailable === true;
      const cachedDocuments = live || !cache ? undefined : cache.get(row, content);
      let projected = cachedDocuments;
      if (projected) {
        // Cache hit: the projection was validated against the catalog stamp.
      } else {
        if (scannedChars > scanMaxChars) {scanTruncated = true; break;}
        const observation = await services.sessionQuery.observeSession(row.sessionId, {signal, projectionMode: 'none'});
        try {
          projected = (content === 'final' ? finalDocuments : content === 'conversation' ? conversationDocuments : processDocuments)(observation.events, row.sessionId);
          // Cached documents are independent of the observation's lifetime.
          if (cache) cache.record(row, content, observation, projected);
        } finally {observation[Symbol.dispose]();}
        scannedChars += documentsChars(projected);
        // Breathing room between heavy reads keeps one long scan from
        // starving the Host's event loop and lets aborts land promptly.
        await yieldToEventLoop();
        signal.throwIfAborted();
      }
      applyProjection(row, projected);
      scanned++;
    } catch (error) {
      signal.throwIfAborted();
      // A pathological expression must stop ALL scopes, never silently hide
      // the affected session behind an ordinary read-failure warning.
      if (error instanceof SearchMatchError || sessionIds.length) throw error;
      warnings.push({sessionId: row.sessionId, error: error instanceof Error ? error.message : String(error)});
    }
  }
  // Search retains every matching reply/event. Groups aggregate this complete
  // set BEFORE presentation pagination, never counts from a page of hits.
  items.sort((a, b) => (order === 'newest' ? b.time - a.time : a.time - b.time) || a.sessionId.localeCompare(b.sessionId) || (order === 'newest' ? b.seq - a.seq : a.seq - b.seq));
  // The conversation-wide occurrence total, like `total`, covers the complete
  // hit set BEFORE presentation pagination — never a page of hits.
  const totalOccurrences = countOccurrences ? items.reduce((sum, item) => sum + Math.max(0, Number(item.occurrences) || 0), 0) : 0;
  // Bind group cursors to the full hits too: changing a non-extremal matching
  // reply must invalidate a page even when its group's count/time is unchanged.
  const exactMetadata = fuzzy === 'off' ? {} : {hasExactMatches};
  // The version digest hashes the complete hit set and only exists to bind
  // page cursors; compute it lazily so cursor-less result pages never pay.
  let versionDigest;
  const version = () => versionDigest ??= digest(fuzzy === 'off' ? [items, warnings] : [items, warnings, exactMetadata]);
  if (cursor && cursor.version !== version()) throw new Error('History changed. Search again to refresh results.');
  let results = items;
  if (action === 'groups') {
    const metadata = new Map(eligible.map(row => [row.sessionId, row]));
    const groups = new Map();
    for (const hit of items) {
      let group = groups.get(hit.sessionId);
      if (!group) {
        // First hit in chronological result order supplies the requested
        // newest/oldest matching time, NOT the catalog's latest activity.
        group = {...metadata.get(hit.sessionId), count: 0, time: hit.time};
        groups.set(hit.sessionId, group);
      }
      group.count++;
    }
    results = [...groups.values()];
  }
  const offset = cursor?.offset ?? 0;
  if (offset > results.length) throw new Error('Invalid search cursor. Search again.');
  const end = offset + LIMIT;
  return {...scope, query, ...options, ...exactMetadata, items: results.slice(offset, end), total: results.length, scanned,
    ...(countOccurrences ? {totalOccurrences} : {}),
    ...(scanTruncated ? {scanTruncated: true} : {}),
    ...(action === 'groups' ? {totalMatches: items.length} : {}),
    ...(warnings.length ? {warnings} : {}),
    ...(end < results.length ? {nextCursor: Buffer.from(JSON.stringify({key, version: version(), offset: end})).toString('base64url')} : {})};
}
