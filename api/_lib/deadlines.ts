import { DEFAULT_DEADLINE_SHEET_URL } from './store.js';
import type {
  AttendanceAllowedMember,
  AttendanceDeadlineItem,
  AttendanceDeadlineStatus,
  AttendanceDepartment,
} from './types.js';

export interface DeadlinesSyncResult {
  ok: boolean;
  sheetUrl: string;
  spreadsheetId: string;
  fetchedAt: string;
  cached: boolean;
  kpiNote?: string;
  sourceTabs: Array<{ name: string; gid: string; count: number }>;
  items: AttendanceDeadlineItem[];
  summary: {
    total: number;
    overdue: number;
    today: number;
    dueSoon: number;
    upcoming: number;
    completed: number;
    taskCount: number;
    photoDutyCount: number;
  };
  errorCode?: 'INVALID_URL' | 'SHEET_PRIVATE' | 'FETCH_FAILED' | 'EMPTY_SHEET';
  error?: string;
  adminHint?: string;
}

const CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes
const FETCH_TIMEOUT_MS = 12_000;
const DEFAULT_SPREADSHEET_ID = '1Fla3kmnN6Q5BVxns6B1K5XwOTaYV-oqIEXx9AonEPB8';
export const FEEDBACK_WEB_FORM_URL =
  'https://docs.google.com/forms/d/1ZIQxk-XdUgD0RLunAlmb5Kc6YPWnbGu_UFJ1hgSHu_E/viewform';

export function resolveAutoDocUrl(
  existingDocUrl: string | undefined,
  title: string,
  code?: string
): string | undefined {
  if (existingDocUrl && existingDocUrl.trim()) return existingDocUrl.trim();
  const normCode = (code || '').trim().toUpperCase();
  const normTitle = normalizeViText(title);
  if (normCode === 'FTC-001' || normTitle.includes('feedback web')) {
    return FEEDBACK_WEB_FORM_URL;
  }
  return undefined;
}

interface CacheEntry {
  expiresAt: number;
  result: DeadlinesSyncResult;
}

const deadlinesCache = new Map<string, CacheEntry>();

export function normalizeViText(input: string): string {
  return (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseGoogleSheetUrl(rawUrl: string): {
  valid: boolean;
  spreadsheetId: string;
  gid: string;
  canonicalUrl: string;
} {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return parseGoogleSheetUrl(DEFAULT_DEADLINE_SHEET_URL);
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, spreadsheetId: '', gid: '0', canonicalUrl: trimmed };
  }
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'docs.google.com') {
    return { valid: false, spreadsheetId: '', gid: '0', canonicalUrl: trimmed };
  }
  const m = parsed.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9-_]{15,120})(?:\/|$)/);
  if (!m) {
    return { valid: false, spreadsheetId: '', gid: '0', canonicalUrl: trimmed };
  }
  const spreadsheetId = m[1];
  const gidFromQuery = parsed.searchParams.get('gid');
  const gidFromHash = parsed.hash.match(/gid=(\d+)/)?.[1];
  const gid = /^\d+$/.test(gidFromQuery || '')
    ? (gidFromQuery as string)
    : /^\d+$/.test(gidFromHash || '')
      ? (gidFromHash as string)
      : '0';

  return {
    valid: true,
    spreadsheetId,
    gid,
    canonicalUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit?gid=${gid}#gid=${gid}`,
  };
}

/** RFC-4180 compliant CSV parser */
export function parseCsvMatrix(csvText: string): string[][] {
  const clean = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i += 1;
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    rows.push(row);
  }
  return rows;
}

/** Returns current date in Vietnam timezone (UTC+7) as YYYY-MM-DD */
function getTodayVnDateStr(nowMs = Date.now()): string {
  const vnMs = nowMs + 7 * 60 * 60 * 1000;
  return new Date(vnMs).toISOString().slice(0, 10);
}

/** Parses DD/MM/YYYY, D/M/YYYY, YYYY-MM-DD, or YYYY/MM/DD into YYYY-MM-DD */
export function parseFlexibleDate(raw: string): { iso: string; display: string } | null {
  const s = (raw || '').trim();
  if (!s) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (y >= 2020 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const mm = String(m).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      return { iso: `${y}-${mm}-${dd}`, display: `${dd}/${mm}/${y}` };
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    if (y >= 2020 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const mm = String(m).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      return { iso: `${y}-${mm}-${dd}`, display: `${dd}/${mm}/${y}` };
    }
  }

  return null;
}

function diffDaysIso(dueIso: string, todayIso: string): number | null {
  const dueMs = Date.parse(`${dueIso}T00:00:00Z`);
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
  if (!Number.isFinite(dueMs) || !Number.isFinite(todayMs)) return null;
  return Math.round((dueMs - todayMs) / 86_400_000);
}

function isCompletedStatus(rawStatus: string, progress?: number): boolean {
  if (typeof progress === 'number' && progress >= 100) return true;
  const norm = normalizeViText(rawStatus);
  if (!norm) return false;
  if (norm.includes('chua') || norm.includes('dang') || norm.includes('not ') || norm.includes('pending')) {
    return false;
  }
  return (
    norm.includes('hoan thanh') ||
    norm.includes('da xong') ||
    norm === 'xong' ||
    norm.includes('done') ||
    norm.includes('completed') ||
    norm.includes('finished')
  );
}

function computeDeadlineStatus(
  dueIso: string,
  rawStatus: string,
  todayIso: string,
  progress?: number
): { status: AttendanceDeadlineStatus; daysLeft: number | null; isDueSoon: boolean } {
  const daysLeft = diffDaysIso(dueIso, todayIso);
  if (isCompletedStatus(rawStatus, progress)) {
    return { status: 'completed', daysLeft, isDueSoon: false };
  }
  if (daysLeft === null) {
    return { status: 'upcoming', daysLeft: null, isDueSoon: false };
  }
  if (daysLeft < 0) {
    return { status: 'overdue', daysLeft, isDueSoon: false };
  }
  if (daysLeft === 0) {
    return { status: 'today', daysLeft: 0, isDueSoon: true };
  }
  return { status: 'upcoming', daysLeft, isDueSoon: daysLeft <= 7 };
}

function resolveDepartment(
  rawDept: string,
  assignee: string,
  deptByMemberName: Map<string, AttendanceDepartment>
): 'all' | AttendanceDepartment {
  const normDept = normalizeViText(rawDept);
  if (normDept.includes('non-tech') || normDept.includes('nontech') || normDept.includes('non tech')) {
    return 'non-tech';
  }
  if (normDept === 'tech' || normDept.includes('ban tech') || normDept.includes('ky thuat')) {
    return 'tech';
  }
  if (normDept.includes('toan doi') || normDept === 'all' || normDept.includes('ca doi')) {
    return 'all';
  }
  const normAssignee = normalizeViText(assignee);
  if (!normAssignee || normAssignee.includes('toan doi') || normAssignee === 'all') {
    return 'all';
  }
  const direct = deptByMemberName.get(normAssignee);
  if (direct) return direct;
  const parts = normAssignee
    .split(/[,;/&]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  for (const part of parts) {
    const exact = deptByMemberName.get(part);
    if (exact) return exact;
    for (const [name, dept] of deptByMemberName.entries()) {
      const paddedName = ` ${name} `;
      const paddedPart = ` ${part} `;
      if (part.length >= 2 && (paddedName.includes(paddedPart) || paddedPart.includes(paddedName))) {
        return dept;
      }
    }
  }
  return 'all';
}

function sanitizeDocUrl(raw: string): string | undefined {
  const trimmed = (raw || '').trim();
  if (!trimmed) return undefined;
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
  } catch {
    // ignore invalid url
  }
  return undefined;
}

function parseProgress(raw: string): number | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace('%', '').replace(',', '.').trim();
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return undefined;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function isPiiTabName(name: string): boolean {
  const norm = normalizeViText(name);
  return (
    norm.includes('danh sach thanh vien') ||
    norm.includes('thong tin thanh vien') ||
    norm.includes('members') ||
    norm.includes('contacts') ||
    norm.includes('dashboard')
  );
}

function hasPiiHeaders(headerRow: string[]): boolean {
  const joined = headerRow.map(normalizeViText).join('|');
  return joined.includes('email') && (joined.includes('so dien thoai') || joined.includes('phone'));
}

function extractDeadlinesFromMatrix(
  rows: string[][],
  sourceTab: string,
  gid: string,
  deptByMemberName: Map<string, AttendanceDepartment>,
  todayIso: string
): { items: AttendanceDeadlineItem[]; kpiNote?: string } {
  const items: AttendanceDeadlineItem[] = [];
  let kpiNote: string | undefined;

  // Scan top rows for KPI note
  for (let r = 0; r < Math.min(6, rows.length); r += 1) {
    for (const cell of rows[r]) {
      if (/kpi\s*:/i.test(cell)) {
        kpiNote = cell.trim();
        break;
      }
    }
    if (kpiNote) break;
  }

  // Locate header row (within first 15 rows)
  let headerIdx = -1;
  let schema: 'task' | 'photo-duty' | null = null;
  let colMap: Record<string, number> = {};

  for (let r = 0; r < Math.min(15, rows.length); r += 1) {
    const row = rows[r];
    if (hasPiiHeaders(row)) {
      // Never parse member contact tables
      return { items: [], kpiNote };
    }
    const normCells = row.map(normalizeViText);

    // Check Task / Deadline schema
    const titleIdx = normCells.findIndex(
      (c) => c.includes('ten cong viec') || c === 'cong viec' || c === 'task' || c === 'tieu de' || c === 'nhiem vu'
    );
    const dueIdx = normCells.findIndex(
      (c) => c.includes('han hoan thanh') || c.includes('deadline') || c.includes('han chot') || c.includes('ngay het han')
    );
    if (titleIdx !== -1 && dueIdx !== -1) {
      headerIdx = r;
      schema = 'task';
      colMap = {
        code: normCells.findIndex((c) => c.includes('ma cong viec') || c === 'ma' || c === 'code' || c === 'id'),
        title: titleIdx,
        dept: normCells.findIndex((c) => c.includes('phan ban') || c === 'ban' || c === 'department'),
        priority: normCells.findIndex((c) => c.includes('uu tien') || c === 'priority'),
        assignee: normCells.findIndex(
          (c) => c.includes('phu trach') || c.includes('nguoi lam') || c.includes('assignee') || c.includes('thanh vien')
        ),
        assignedDate: normCells.findIndex((c) => c.includes('ngay giao') || c.includes('start')),
        dueDate: dueIdx,
        status: normCells.findIndex((c) => c.includes('trang thai') || c === 'status'),
        progress: normCells.findIndex((c) => c.includes('tien do') || c.includes('progress')),
        notes: normCells.findIndex((c) => c.includes('ghi chu') || c.includes('note')),
        docUrl: normCells.findIndex((c) => c.includes('link') || c.includes('tai lieu') || c.includes('url')),
      };
      break;
    }

    // Check Photo Duty Schedule schema (e.g. Lịch Chụp Ảnh)
    const photoDateIdx = normCells.findIndex((c) => c.includes('ngay chup') || c === 'ngay');
    const photoAssigneeIdx = normCells.findIndex(
      (c) => c.includes('thanh vien phu trach') || c.includes('nguoi phu trach') || c.includes('thanh vien')
    );
    if (photoDateIdx !== -1 && photoAssigneeIdx !== -1) {
      headerIdx = r;
      schema = 'photo-duty';
      colMap = {
        stt: normCells.findIndex((c) => c === 'stt' || c === '#'),
        dueDate: photoDateIdx,
        dayOfWeek: normCells.findIndex((c) => c === 'thu' || c.includes('day')),
        assignee: photoAssigneeIdx,
        status: normCells.findIndex((c) => c.includes('trang thai') || c === 'status'),
        notes: normCells.findIndex((c) => c.includes('ghi chu') || c.includes('note')),
      };
      break;
    }
  }

  if (headerIdx === -1 || !schema) {
    return { items: [], kpiNote };
  }

  const getCell = (row: string[], key: string): string => {
    const idx = colMap[key];
    if (idx === undefined || idx < 0 || idx >= row.length) return '';
    return (row[idx] || '').trim();
  };

  for (let r = headerIdx + 1; r < rows.length; r += 1) {
    const row = rows[r];
    if (!row || row.every((c) => !c)) continue;

    if (schema === 'task') {
      const title = getCell(row, 'title');
      const rawDue = getCell(row, 'dueDate');
      if (!title || !rawDue) continue;
      const parsedDue = parseFlexibleDate(rawDue);
      if (!parsedDue) continue;

      const code = getCell(row, 'code') || undefined;
      const assignee = getCell(row, 'assignee') || 'Toàn đội';
      const rawDept = getCell(row, 'dept');
      const rawStatus = getCell(row, 'status') || 'Chưa thực hiện';
      const progress = parseProgress(getCell(row, 'progress'));
      const assignedParsed = parseFlexibleDate(getCell(row, 'assignedDate'));
      const { status, daysLeft, isDueSoon } = computeDeadlineStatus(parsedDue.iso, rawStatus, todayIso, progress);

      items.push({
        id: `dl_task_${gid}_${code || r}`,
        code,
        title,
        category: 'task',
        assignee,
        department: resolveDepartment(rawDept, assignee, deptByMemberName),
        priority: getCell(row, 'priority') || undefined,
        assignedDate: assignedParsed?.display,
        dueDate: parsedDue.iso,
        dueDateDisplay: parsedDue.display,
        rawStatus,
        status,
        daysLeft,
        isDueSoon,
        progress,
        notes: getCell(row, 'notes') || undefined,
        docUrl: resolveAutoDocUrl(sanitizeDocUrl(getCell(row, 'docUrl')), title, code),
        sourceTab,
      });
    } else if (schema === 'photo-duty') {
      const rawDue = getCell(row, 'dueDate');
      const assignee = getCell(row, 'assignee');
      if (!rawDue || !assignee) continue;
      const parsedDue = parseFlexibleDate(rawDue);
      if (!parsedDue) continue;

      const stt = getCell(row, 'stt');
      const dayOfWeek = getCell(row, 'dayOfWeek') || undefined;
      const rawStatus = getCell(row, 'status') || 'Chưa thực hiện';
      const rawNotes = getCell(row, 'notes');
      const { status, daysLeft, isDueSoon } = computeDeadlineStatus(parsedDue.iso, rawStatus, todayIso);

      items.push({
        id: `dl_photo_${gid}_${stt || r}`,
        code: stt ? `PHOTO-${stt.padStart(2, '0')}` : undefined,
        title: `Trực chụp ảnh luân phiên (${dayOfWeek ? `${dayOfWeek}, ` : ''}${parsedDue.display})`,
        category: 'photo-duty',
        assignee,
        department: resolveDepartment('', assignee, deptByMemberName),
        dueDate: parsedDue.iso,
        dueDateDisplay: parsedDue.display,
        dayOfWeek,
        rawStatus,
        status,
        daysLeft,
        isDueSoon,
        notes: rawNotes || kpiNote || undefined,
        sourceTab,
      });
    }
  }

  return { items, kpiNote };
}

async function fetchTextWithTimeout(url: string): Promise<{ status: number; contentType: string; text: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const resp = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'F3DN-Attendance-Bot/1.0',
        Accept: 'text/csv,text/html;q=0.9,*/*;q=0.8',
      },
    });
    const text = await resp.text();
    return {
      status: resp.status,
      contentType: resp.headers.get('content-type') || '',
      text,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function discoverPublicTabs(spreadsheetId: string): Promise<Array<{ name: string; gid: string }>> {
  try {
    const htmlResp = await fetchTextWithTimeout(
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/htmlview`
    );
    if (htmlResp.status !== 200 || !htmlResp.text) return [];
    const tabs: Array<{ name: string; gid: string }> = [];
    const re = /items\.push\(\{name:\s*"([^"]+)"[^}]+gid:\s*"(\d+)"/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(htmlResp.text)) !== null) {
      const name = m[1].replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
      const gid = m[2];
      if (!tabs.some((t) => t.gid === gid)) {
        tabs.push({ name, gid });
      }
    }
    return tabs;
  } catch {
    return [];
  }
}

function buildSummary(items: AttendanceDeadlineItem[]): DeadlinesSyncResult['summary'] {
  let overdue = 0;
  let today = 0;
  let dueSoon = 0;
  let upcoming = 0;
  let completed = 0;
  let taskCount = 0;
  let photoDutyCount = 0;

  for (const item of items) {
    if (item.category === 'task') taskCount += 1;
    else photoDutyCount += 1;

    if (item.status === 'completed') completed += 1;
    else if (item.status === 'overdue') {
      overdue += 1;
    } else if (item.status === 'today') {
      today += 1;
      dueSoon += 1;
    } else {
      upcoming += 1;
      if (item.isDueSoon) dueSoon += 1;
    }
  }

  return {
    total: items.length,
    overdue,
    today,
    dueSoon,
    upcoming,
    completed,
    taskCount,
    photoDutyCount,
  };
}

export function clearDeadlinesCache(): void {
  deadlinesCache.clear();
}

export async function fetchAttendanceDeadlines(
  sheetUrlInput: string | undefined,
  allowedMembers: AttendanceAllowedMember[],
  opts?: { force?: boolean }
): Promise<DeadlinesSyncResult> {
  const parsed = parseGoogleSheetUrl(sheetUrlInput || DEFAULT_DEADLINE_SHEET_URL);
  const nowIso = new Date().toISOString();

  if (!parsed.valid) {
    return {
      ok: false,
      sheetUrl: sheetUrlInput || DEFAULT_DEADLINE_SHEET_URL,
      spreadsheetId: '',
      fetchedAt: nowIso,
      cached: false,
      sourceTabs: [],
      items: [],
      summary: buildSummary([]),
      errorCode: 'INVALID_URL',
      error: 'Link Google Sheet không hợp lệ. Vui lòng dùng đường dẫn https://docs.google.com/spreadsheets/d/...',
      adminHint: 'Admin có thể cập nhật link Google Sheet hợp lệ trong tab Quản trị → Cài đặt.',
    };
  }

  const cacheKey = parsed.canonicalUrl;
  const cachedEntry = deadlinesCache.get(cacheKey);
  if (!opts?.force && cachedEntry && Date.now() < cachedEntry.expiresAt) {
    return { ...cachedEntry.result, cached: true };
  }

  const deptByMemberName = new Map<string, AttendanceDepartment>();
  for (const m of allowedMembers) {
    if (m.displayName) {
      deptByMemberName.set(normalizeViText(m.displayName), m.department);
    }
  }

  // Discover tabs safely (skipping PII/member tabs)
  const discovered = await discoverPublicTabs(parsed.spreadsheetId);
  const tabsToFetch: Array<{ name: string; gid: string }> = [];

  if (discovered.length > 0) {
    for (const tab of discovered) {
      if (isPiiTabName(tab.name)) continue;
      tabsToFetch.push(tab);
    }
  }

  // Ensure configured gid is included
  if (!tabsToFetch.some((t) => t.gid === parsed.gid)) {
    tabsToFetch.unshift({ name: parsed.gid === '0' ? 'Lịch Chụp Ảnh' : `Sheet #${parsed.gid}`, gid: parsed.gid });
  }

  // For the default F3DN sheet, ensure task tab gid=1002 is also included even if htmlview failed
  if (parsed.spreadsheetId === DEFAULT_SPREADSHEET_ID && !tabsToFetch.some((t) => t.gid === '1002')) {
    tabsToFetch.unshift({ name: 'Bảng Quản Lý Công Việc', gid: '1002' });
  }

  const todayIso = getTodayVnDateStr();
  const allItems: AttendanceDeadlineItem[] = [];
  const sourceTabs: Array<{ name: string; gid: string; count: number }> = [];
  let kpiNote: string | undefined;
  let privateDetected = false;
  let fetchErrorMsg = '';

  for (const tab of tabsToFetch.slice(0, 6)) {
    const csvUrl = `https://docs.google.com/spreadsheets/d/${parsed.spreadsheetId}/export?format=csv&gid=${tab.gid}`;
    try {
      const resp = await fetchTextWithTimeout(csvUrl);
      const looksLikeLoginHtml =
        resp.contentType.includes('text/html') ||
        /accounts\.google\.com|Sign in|<!doctype html/i.test(resp.text.slice(0, 400));

      if (resp.status === 401 || resp.status === 403 || looksLikeLoginHtml) {
        privateDetected = true;
        continue;
      }
      if (resp.status !== 200) {
        fetchErrorMsg = `HTTP ${resp.status}`;
        continue;
      }

      const matrix = parseCsvMatrix(resp.text);
      const extracted = extractDeadlinesFromMatrix(matrix, tab.name, tab.gid, deptByMemberName, todayIso);
      if (extracted.kpiNote && !kpiNote) kpiNote = extracted.kpiNote;
      if (extracted.items.length > 0) {
        sourceTabs.push({ name: tab.name, gid: tab.gid, count: extracted.items.length });
        allItems.push(...extracted.items);
      }
    } catch (err) {
      fetchErrorMsg = err instanceof Error ? err.message : 'Network error';
    }
  }

  if (allItems.length === 0 && (privateDetected || fetchErrorMsg)) {
    const fallbackItems = cachedEntry?.result.items || [];
    return {
      ok: false,
      sheetUrl: parsed.canonicalUrl,
      spreadsheetId: parsed.spreadsheetId,
      fetchedAt: nowIso,
      cached: fallbackItems.length > 0,
      kpiNote: cachedEntry?.result.kpiNote,
      sourceTabs: cachedEntry?.result.sourceTabs || [],
      items: fallbackItems,
      summary: buildSummary(fallbackItems),
      errorCode: privateDetected ? 'SHEET_PRIVATE' : 'FETCH_FAILED',
      error: privateDetected
        ? 'Google Sheet đang ở chế độ riêng tư nên máy chủ chưa thể đọc CSV tự động.'
        : `Không thể đồng bộ Google Sheet lúc này (${fetchErrorMsg || 'lỗi mạng'}).`,
      adminHint: privateDetected
        ? 'Admin hãy mở Google Sheet → bấm "Chia sẻ (Share)" → chọn "Bất kỳ ai có đường liên kết (Anyone with the link) → Người xem (Viewer)", sau đó bấm Đồng bộ lại.'
        : 'Kiểm tra lại kết nối mạng hoặc đường dẫn Google Sheet trong mục Quản trị → Cài đặt.',
    };
  }

  // Sort: tasks first if overdue/today, then chronologically by dueDate (incomplete before completed)
  allItems.sort((a, b) => {
    const aDone = a.status === 'completed' ? 1 : 0;
    const bDone = b.status === 'completed' ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    if (a.category !== b.category) return a.category === 'task' ? -1 : 1;
    return a.title.localeCompare(b.title);
  });

  const result: DeadlinesSyncResult = {
    ok: true,
    sheetUrl: parsed.canonicalUrl,
    spreadsheetId: parsed.spreadsheetId,
    fetchedAt: nowIso,
    cached: false,
    kpiNote,
    sourceTabs,
    items: allItems,
    summary: buildSummary(allItems),
  };

  deadlinesCache.set(cacheKey, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    result,
  });

  return result;
}
