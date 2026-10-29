/**
 * Import — JSON and RFC 4180 CSV parser for bulk test-case imports.
 *
 * Pure TypeScript with zero external CSV/file dependencies.
 */

export type ImportFormat = 'json' | 'csv';

export type ImportedTestCase = {
  name: string;
  inputText: string;
  expectedCriteria: string;
};

function stripBom(raw: string): string {
  return raw.startsWith('\uFEFF') ? raw.slice(1) : raw;
}

function detectFormat(raw: string): ImportFormat {
  const trimmed = stripBom(raw).trimStart();
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    return 'json';
  }
  return 'csv';
}

function readFirstNonEmptyString(
  record: Record<string, unknown>,
  keys: readonly string[]
): string | null {
  for (const key of keys) {
    if (Object.hasOwn(record, key)) {
      const value = record[key];
      if (typeof value === 'string' && value.trim().length > 0) {
        return value;
      }
    }
  }
  return null;
}

function parseJsonTestCases(raw: string): ImportedTestCase[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripBom(raw));
  } catch (err) {
    throw new Error(
      `Invalid JSON test-case import: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  let items: unknown[];
  if (Array.isArray(parsed)) {
    items = parsed;
  } else if (parsed !== null && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.testCases)) {
      items = obj.testCases;
    } else if (Array.isArray(obj.cases)) {
      items = obj.cases;
    } else {
      throw new Error(
        'JSON import must be an array of test cases or an object with a "testCases" or "cases" array.'
      );
    }
  } else {
    throw new Error(
      'JSON import must be an array of test cases or an object with a "testCases" or "cases" array.'
    );
  }

  if (items.length === 0) {
    throw new Error('JSON import contains no test cases.');
  }

  return items.map((item, idx) => {
    const caseNumber = idx + 1;
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`Test case #${caseNumber} must be a JSON object.`);
    }

    const record = item as Record<string, unknown>;
    const rawName = Object.hasOwn(record, 'name') ? record.name : undefined;
    if (rawName !== undefined && rawName !== null && typeof rawName !== 'string') {
      throw new Error(`Test case #${caseNumber} has a non-string "name" field.`);
    }

    const name =
      typeof rawName === 'string' && rawName.trim().length > 0
        ? rawName.trim()
        : `Case ${caseNumber}`;

    const inputText = readFirstNonEmptyString(record, ['inputText', 'input_text', 'input']);
    if (inputText === null) {
      throw new Error(
        `Test case #${caseNumber} ("${name}") is missing a non-empty input (inputText / input_text / input).`
      );
    }

    const expectedCriteria = readFirstNonEmptyString(record, [
      'expectedCriteria',
      'expected_criteria',
      'expected',
      'criteria',
    ]);
    if (expectedCriteria === null) {
      throw new Error(
        `Test case #${caseNumber} ("${name}") is missing expected criteria (expectedCriteria / expected_criteria / expected / criteria).`
      );
    }

    return {
      name,
      inputText,
      expectedCriteria,
    };
  });
}

/**
 * Parse RFC 4180 CSV text into rows of string cells.
 * Handles BOM, quoted fields, escaped quotes (""), commas/newlines inside quotes, and CRLF/LF.
 */
function parseCsvRows(raw: string): string[][] {
  const text = stripBom(raw);
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;
  let fieldStarted = false;
  let quoteClosed = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
          quoteClosed = true;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (quoteClosed) {
      if (ch === ',') {
        currentRow.push(currentField);
        currentField = '';
        fieldStarted = false;
        quoteClosed = false;
      } else if (ch === '\r') {
        if (text[i + 1] === '\n') {
          i += 1;
        }
        currentRow.push(currentField);
        rows.push(currentRow);
        currentRow = [];
        currentField = '';
        fieldStarted = false;
        quoteClosed = false;
      } else if (ch === '\n') {
        currentRow.push(currentField);
        rows.push(currentRow);
        currentRow = [];
        currentField = '';
        fieldStarted = false;
        quoteClosed = false;
      } else {
        throw new Error(`Invalid CSV: unexpected character "${ch}" after closing quote.`);
      }
      continue;
    }

    if (ch === '"') {
      if (fieldStarted) {
        throw new Error('Invalid CSV: unexpected quote inside an unquoted field.');
      }
      inQuotes = true;
      fieldStarted = true;
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
      fieldStarted = false;
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') {
        i += 1;
      }
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
      fieldStarted = false;
    } else if (ch === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
      fieldStarted = false;
    } else {
      currentField += ch;
      fieldStarted = true;
    }
  }

  if (inQuotes) {
    throw new Error('Invalid CSV: unclosed quoted field.');
  }

  if (fieldStarted || quoteClosed || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  // Drop completely blank lines (e.g. trailing newlines or empty separator rows)
  return rows.filter((row) => !(row.length === 1 && row[0].trim() === ''));
}

function findColumnIndex(headers: string[], candidates: readonly string[]): number {
  for (const candidate of candidates) {
    const idx = headers.indexOf(candidate);
    if (idx !== -1) return idx;
  }
  return -1;
}

function parseCsvTestCases(raw: string): ImportedTestCase[] {
  const rows = parseCsvRows(raw);
  if (rows.length === 0) {
    throw new Error('CSV import is empty.');
  }

  const rawHeaders = rows[0];
  const headers = rawHeaders.map((h) => h.trim().toLowerCase());

  const nameIdx = findColumnIndex(headers, ['name']);
  const inputIdx = findColumnIndex(headers, ['input', 'input_text', 'inputtext']);
  const criteriaIdx = findColumnIndex(headers, [
    'criteria',
    'expected_criteria',
    'expectedcriteria',
    'expected',
  ]);

  const missing: string[] = [];
  if (inputIdx === -1) missing.push('input (input / input_text / inputText)');
  if (criteriaIdx === -1) {
    missing.push('criteria (criteria / expected_criteria / expectedCriteria / expected)');
  }
  if (missing.length > 0) {
    throw new Error(`CSV import is missing required column(s): ${missing.join(', ')}.`);
  }

  const dataRows = rows.slice(1);
  if (dataRows.length === 0) {
    throw new Error('CSV import contains a header row but no test cases.');
  }

  return dataRows.map((row, idx) => {
    const caseNumber = idx + 1;
    const csvLine = idx + 2; // 1-based including header row

    const rawName = nameIdx !== -1 ? (row[nameIdx] ?? '').trim() : '';
    const name = rawName.length > 0 ? rawName : `Case ${caseNumber}`;

    const inputText = row[inputIdx] ?? '';
    if (inputText.trim().length === 0) {
      throw new Error(`CSV row ${csvLine} ("${name}") is missing a non-empty input value.`);
    }

    const expectedCriteria = row[criteriaIdx] ?? '';
    if (expectedCriteria.trim().length === 0) {
      throw new Error(
        `CSV row ${csvLine} ("${name}") is missing a non-empty expected criteria value.`
      );
    }

    return {
      name,
      inputText,
      expectedCriteria,
    };
  });
}

/**
 * Parse bulk test cases from JSON or RFC 4180 CSV.
 * Auto-detects format when omitted.
 */
export function parseTestCasesImport(raw: string, format?: ImportFormat): ImportedTestCase[] {
  if (stripBom(raw).trim().length === 0) {
    throw new Error('Test-case import input is empty.');
  }

  const resolvedFormat = format ?? detectFormat(raw);
  return resolvedFormat === 'json' ? parseJsonTestCases(raw) : parseCsvTestCases(raw);
}
