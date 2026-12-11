export interface ParsedLyricWord {
  timeSeconds: number;
  endTimeSeconds: number | null;
  text: string;
}

export interface ParsedLyricLine {
  timeSeconds: number | null;
  endTimeSeconds: number | null;
  text: string;
  words?: ParsedLyricWord[];
}

export interface ParsedLyricsResult {
  kind: 'synced' | 'plain';
  hasWordTimestamps: boolean;
  lines: ParsedLyricLine[];
}

const TIMESTAMP_REGEX = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const WORD_TIMESTAMP_REGEX = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>/g;
const METADATA_TAG_REGEX = /^\[[a-zA-Z]+:[^\]]*\]$/;

function parseTimestampMatch(minutesStr: string, secondsStr: string, fractionStr?: string): number | null {
  const minutes = Number(minutesStr);
  const seconds = Number(secondsStr);
  if (!Number.isFinite(minutes) || !Number.isFinite(seconds) || seconds >= 60) {
    return null;
  }
  let fraction = 0;
  if (fractionStr) {
    if (fractionStr.length === 1) fraction = Number(fractionStr) / 10;
    else if (fractionStr.length === 2) fraction = Number(fractionStr) / 100;
    else fraction = Number(fractionStr) / 1000;
  }
  return minutes * 60 + seconds + (Number.isFinite(fraction) ? fraction : 0);
}

function parseEnhancedWords(rawLineText: string, lineStartSeconds: number): ParsedLyricWord[] | undefined {
  WORD_TIMESTAMP_REGEX.lastIndex = 0;
  const matches: Array<{ index: number; length: number; time: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = WORD_TIMESTAMP_REGEX.exec(rawLineText)) !== null) {
    const ts = parseTimestampMatch(m[1], m[2], m[3]);
    if (ts !== null) {
      matches.push({ index: m.index, length: m[0].length, time: ts });
    }
  }
  if (matches.length === 0) return undefined;

  const words: ParsedLyricWord[] = [];
  const leading = rawLineText.slice(0, matches[0].index);
  if (leading.trim()) {
    words.push({
      timeSeconds: lineStartSeconds,
      endTimeSeconds: matches[0].time,
      text: leading,
    });
  }

  for (let i = 0; i < matches.length; i++) {
    const curr = matches[i];
    const next = matches[i + 1];
    const segStart = curr.index + curr.length;
    const segEnd = next ? next.index : rawLineText.length;
    const chunk = rawLineText.slice(segStart, segEnd);
    if (!chunk.trim() && chunk.length === 0) continue;
    words.push({
      timeSeconds: curr.time,
      endTimeSeconds: next ? next.time : null,
      text: chunk,
    });
  }

  return words.length > 0 ? words : undefined;
}

const OFFSET_TAG_REGEX = /^\[offset:\s*([+-]?\d+)\s*\]$/i;
const INSTRUMENTAL_MARKER_REGEX =
  /^(?:[\[(]?\s*(?:instrumental(?:\s+(?:break|intro|outro|solo|interlude))?|music(?:\s+break)?|guitar\s+solo|piano\s+solo|sax\s+solo|drum\s+solo|synth\s+solo|solo|interlude|break)\s*[\])]?|[♪♫🎵🎶•.\-–—~\s]+)$/i;

function isInstrumentalMarkerLine(text: string): boolean {
  const clean = text.trim();
  if (!clean) return true;
  return INSTRUMENTAL_MARKER_REGEX.test(clean);
}

export function parseLyrics(raw: string | null | undefined): ParsedLyricsResult | null {
  if (!raw) return null;
  const trimmed = raw.replace(/\r\n/g, '\n').trim();
  if (!trimmed) return null;

  const rawLines = trimmed.split('\n');
  let offsetSeconds = 0;
  for (const rawLine of rawLines) {
    const m = OFFSET_TAG_REGEX.exec(rawLine.trim());
    if (m) {
      const ms = Number(m[1]);
      if (Number.isFinite(ms)) {
        // Standard LRC [offset:ms]: positive advances lyrics (timestamps happen earlier)
        offsetSeconds = ms / 1000;
      }
      break;
    }
  }

  const syncedEvents: Array<{
    timeSeconds: number;
    text: string | null;
    words?: ParsedLyricWord[];
  }> = [];
  const plainLines: ParsedLyricLine[] = [];
  let hasWordTimestamps = false;

  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (!line) continue;

    TIMESTAMP_REGEX.lastIndex = 0;
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    while ((match = TIMESTAMP_REGEX.exec(line)) !== null) {
      const ts = parseTimestampMatch(match[1], match[2], match[3]);
      if (ts !== null) timestamps.push(Math.max(0, ts - offsetSeconds));
    }

    if (timestamps.length > 0) {
      const bodyRaw = line.replace(TIMESTAMP_REGEX, '').trim();
      const text = bodyRaw.replace(WORD_TIMESTAMP_REGEX, '').replace(/\s+/g, ' ').trim();

      for (const ts of timestamps) {
        if (!text || isInstrumentalMarkerLine(text)) {
          syncedEvents.push({ timeSeconds: ts, text: null });
          continue;
        }
        const words = parseEnhancedWords(bodyRaw, ts);
        if (words) {
          hasWordTimestamps = true;
          if (offsetSeconds !== 0) {
            for (const w of words) {
              w.timeSeconds = Math.max(0, w.timeSeconds - offsetSeconds);
              if (w.endTimeSeconds !== null) {
                w.endTimeSeconds = Math.max(w.timeSeconds, w.endTimeSeconds - offsetSeconds);
              }
            }
          }
        }
        syncedEvents.push({
          timeSeconds: ts,
          text,
          ...(words ? { words } : {}),
        });
      }
      continue;
    }

    if (METADATA_TAG_REGEX.test(line)) {
      continue;
    }

    const cleanPlain = line.replace(WORD_TIMESTAMP_REGEX, '').trim();
    if (cleanPlain) {
      plainLines.push({ timeSeconds: null, endTimeSeconds: null, text: cleanPlain });
    }
  }

  const hasTextSynced = syncedEvents.some((ev) => ev.text !== null);
  if (hasTextSynced) {
    syncedEvents.sort((a, b) => a.timeSeconds - b.timeSeconds);
    const syncedLines: ParsedLyricLine[] = [];
    for (let i = 0; i < syncedEvents.length; i++) {
      const ev = syncedEvents[i];
      if (ev.text === null) continue;
      // Stop line highlight/sweep at the next timestamp (whether another line or an empty instrumental break)
      let nextStart: number | null = null;
      for (let j = i + 1; j < syncedEvents.length; j++) {
        if (syncedEvents[j].timeSeconds > ev.timeSeconds) {
          nextStart = syncedEvents[j].timeSeconds;
          break;
        }
      }
      const line: ParsedLyricLine = {
        timeSeconds: ev.timeSeconds,
        endTimeSeconds: nextStart,
        text: ev.text,
        ...(ev.words ? { words: ev.words } : {}),
      };
      if (line.words && line.words.length > 0) {
        const lastWord = line.words[line.words.length - 1];
        const maxWordTail = Math.max(0.75, Math.min(2.4, lastWord.text.trim().length * 0.22));
        if (lastWord.endTimeSeconds === null) {
          lastWord.endTimeSeconds =
            nextStart !== null
              ? Math.min(nextStart, lastWord.timeSeconds + maxWordTail)
              : lastWord.timeSeconds + maxWordTail;
        } else if (lastWord.endTimeSeconds - lastWord.timeSeconds > maxWordTail * 1.6) {
          lastWord.endTimeSeconds = lastWord.timeSeconds + maxWordTail;
        }
      }
      syncedLines.push(line);
    }
    return {
      kind: 'synced',
      hasWordTimestamps,
      lines: syncedLines,
    };
  }

  if (plainLines.length > 0) {
    return {
      kind: 'plain',
      hasWordTimestamps: false,
      lines: plainLines,
    };
  }

  return null;
}

export function getActiveLyricIndex(
  lines: ParsedLyricLine[],
  currentTimeSeconds: number,
  offsetSeconds = 0
): number {
  if (lines.length === 0) return -1;
  const effectiveTime = currentTimeSeconds + offsetSeconds + 0.18;
  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    const ts = lines[i].timeSeconds;
    if (ts === null) continue;
    if (ts <= effectiveTime) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

export interface WordRevealSegment {
  wordText: string;
  trailingSpace: string;
  progress: number;
}

function splitWordAndSpace(raw: string): { wordText: string; trailingSpace: string } {
  const match = /^(\S*)([\s\S]*)$/.exec(raw);
  if (!match) return { wordText: raw, trailingSpace: '' };
  return { wordText: match[1] || raw, trailingSpace: match[1] ? match[2] : '' };
}

export function getWordRevealProgress(
  word: ParsedLyricWord,
  lineEndTimeSeconds: number | null,
  effectiveTimeSeconds: number
): number {
  if (effectiveTimeSeconds < word.timeSeconds) return 0;
  const fallbackEnd = lineEndTimeSeconds !== null && lineEndTimeSeconds > word.timeSeconds
    ? lineEndTimeSeconds
    : word.timeSeconds + 0.45;
  const end = word.endTimeSeconds !== null && word.endTimeSeconds > word.timeSeconds
    ? word.endTimeSeconds
    : fallbackEnd;
  if (effectiveTimeSeconds >= end) return 1;
  const span = Math.max(0.08, end - word.timeSeconds);
  return Math.max(0, Math.min(1, (effectiveTimeSeconds - word.timeSeconds) / span));
}

export interface WordTimingSegment {
  wordText: string;
  trailingSpace: string;
  startSec: number;
  endSec: number;
}

function getPunctuationPauseWeight(wordText: string): number {
  if (/[.?!…]["')]*$/.test(wordText)) return 1.15;
  if (/[,;:—–\-]["')]*$/.test(wordText)) return 0.75;
  if (/\)$/.test(wordText)) return 0.55;
  return 0;
}

export function getLineWordTimings(line: ParsedLyricLine): WordTimingSegment[] {
  if (line.words && line.words.length > 0) {
    return line.words.map((word, idx) => {
      const { wordText, trailingSpace } = splitWordAndSpace(word.text);
      const isLastWord = idx === line.words!.length - 1;
      const maxWordTail = Math.max(0.75, Math.min(2.4, wordText.length * 0.22));
      const fallbackEnd =
        line.endTimeSeconds !== null && line.endTimeSeconds > word.timeSeconds
          ? isLastWord
            ? Math.min(line.endTimeSeconds, word.timeSeconds + maxWordTail)
            : line.endTimeSeconds
          : word.timeSeconds + Math.min(1.2, Math.max(0.45, wordText.length * 0.14));
      let endSec =
        word.endTimeSeconds !== null && word.endTimeSeconds > word.timeSeconds
          ? word.endTimeSeconds
          : fallbackEnd;
      if (isLastWord && endSec - word.timeSeconds > maxWordTail * 1.6) {
        endSec = word.timeSeconds + maxWordTail;
      }
      return {
        wordText,
        trailingSpace,
        startSec: word.timeSeconds,
        endSec: Math.max(word.timeSeconds + 0.08, endSec),
      };
    });
  }

  const matches = line.text.match(/\S+\s*/g) ?? [line.text];
  const tokens = matches.map(splitWordAndSpace).filter((t) => t.wordText.length > 0);
  if (tokens.length === 0) return [];

  if (line.timeSeconds === null) {
    return tokens.map((t) => ({
      wordText: t.wordText,
      trailingSpace: t.trailingSpace,
      startSec: 0,
      endSec: 0,
    }));
  }

  const lineStart = line.timeSeconds;
  const rawGap =
    line.endTimeSeconds !== null && line.endTimeSeconds > lineStart
      ? line.endTimeSeconds - lineStart
      : 3.4;

  // Estimate natural human singing duration from syllables/characters so long
  // instrumental turns never stretch the lyric highlight in slow motion.
  const totalChars = tokens.reduce((acc, t) => acc + Math.max(1, t.wordText.length), 0);
  const naturalVocalSpan = Math.min(5.2, Math.max(0.95, totalChars * 0.088 + tokens.length * 0.17));
  const singingSpan =
    rawGap > naturalVocalSpan + 1.25
      ? naturalVocalSpan
      : Math.max(0.4, rawGap * 0.92);

  const weights = tokens.map(
    (t) => Math.max(1, t.wordText.length) + 1.15 + getPunctuationPauseWeight(t.wordText)
  );
  const weightSum = weights.reduce((acc, w) => acc + w, 0);

  let cursor = lineStart;
  return tokens.map((t, idx) => {
    const dur = Math.max(0.06, (weights[idx] / weightSum) * singingSpan);
    const segStart = cursor;
    const segEnd = segStart + dur;
    cursor = segEnd;
    return {
      wordText: t.wordText,
      trailingSpace: t.trailingSpace,
      startSec: segStart,
      endSec: segEnd,
    };
  });
}

export function getLineWordRevealSegments(
  line: ParsedLyricLine,
  effectiveTimeSeconds: number
): WordRevealSegment[] {
  if (line.words && line.words.length > 0) {
    return line.words.map((word) => {
      const { wordText, trailingSpace } = splitWordAndSpace(word.text);
      return {
        wordText,
        trailingSpace,
        progress: getWordRevealProgress(word, line.endTimeSeconds, effectiveTimeSeconds),
      };
    });
  }

  const timings = getLineWordTimings(line);
  if (timings.length === 0) return [];

  if (line.timeSeconds === null) {
    return timings.map((t) => ({
      wordText: t.wordText,
      trailingSpace: t.trailingSpace,
      progress: 1,
    }));
  }

  return timings.map((t) => {
    let progress = 0;
    if (effectiveTimeSeconds >= t.endSec) {
      progress = 1;
    } else if (effectiveTimeSeconds > t.startSec) {
      progress = Math.max(
        0,
        Math.min(1, (effectiveTimeSeconds - t.startSec) / Math.max(0.06, t.endSec - t.startSec))
      );
    }
    return {
      wordText: t.wordText,
      trailingSpace: t.trailingSpace,
      progress,
    };
  });
}

export function isInstrumentalGap(
  lines: ParsedLyricLine[],
  activeIdx: number,
  effectiveTimeSeconds: number,
  trackDurationSeconds?: number
): boolean {
  if (lines.length === 0) return false;
  if (activeIdx < 0) {
    const firstStart = lines[0]?.timeSeconds;
    return firstStart !== null && firstStart > 2.0 && effectiveTimeSeconds < firstStart - 0.35;
  }

  const activeLine = lines[activeIdx];
  if (!activeLine || activeLine.timeSeconds === null) {
    return false;
  }

  const timings = getLineWordTimings(activeLine);
  const estimatedPhraseEnd =
    timings.length > 0 ? timings[timings.length - 1].endSec : activeLine.timeSeconds + 3.0;
  const phraseEnd =
    activeLine.endTimeSeconds !== null
      ? Math.min(estimatedPhraseEnd, activeLine.endTimeSeconds)
      : estimatedPhraseEnd;

  const nextLine = lines[activeIdx + 1];
  if (!nextLine || nextLine.timeSeconds === null) {
    const hasLongOutro =
      typeof trackDurationSeconds === 'number' &&
      Number.isFinite(trackDurationSeconds) &&
      trackDurationSeconds > 0
        ? trackDurationSeconds - phraseEnd >= 3.5
        : true;
    return hasLongOutro && effectiveTimeSeconds > phraseEnd + 1.4;
  }

  const silentTailBeforeNextVocal = nextLine.timeSeconds - phraseEnd;
  if (silentTailBeforeNextVocal < 3.0) return false;

  return effectiveTimeSeconds > phraseEnd + 0.55 && effectiveTimeSeconds < nextLine.timeSeconds - 0.45;
}

export function formatSyncTextToLrc(entries: Array<{ timestamp?: number; text: string }>): string {
  const rows: string[] = [];
  for (const entry of entries) {
    const text = entry.text.trim();
    if (!text) continue;
    if (typeof entry.timestamp === 'number' && Number.isFinite(entry.timestamp) && entry.timestamp >= 0) {
      const totalSec = entry.timestamp / 1000;
      const mins = Math.floor(totalSec / 60);
      const secs = Math.floor(totalSec % 60);
      const centis = Math.floor((totalSec - Math.floor(totalSec)) * 100);
      const mm = String(mins).padStart(2, '0');
      const ss = String(secs).padStart(2, '0');
      const cc = String(centis).padStart(2, '0');
      rows.push(`[${mm}:${ss}.${cc}]${text}`);
    } else {
      rows.push(text);
    }
  }
  return rows.join('\n');
}
