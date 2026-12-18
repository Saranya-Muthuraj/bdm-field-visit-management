import fs from "node:fs";

/**
 * Parse RFC-4180 CSV content into headers and row objects.
 * Handles UTF-8 BOM, CRLF/LF newlines, quoted fields, and escaped quotes.
 */
export function parseCsv(content) {
  const text = content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;
  const records = [];
  let currentField = "";
  let currentRow = [];
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      currentRow.push(currentField);
      currentField = "";
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") {
        i += 1;
      }
      currentRow.push(currentField);
      records.push(currentRow);
      currentRow = [];
      currentField = "";
    } else if (ch === "\n") {
      currentRow.push(currentField);
      records.push(currentRow);
      currentRow = [];
      currentField = "";
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    records.push(currentRow);
  }

  while (
    records.length > 0 &&
    records[records.length - 1].length === 1 &&
    records[records.length - 1][0] === ""
  ) {
    records.pop();
  }

  if (records.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = records[0].map((h) => h.trim());
  const rows = [];

  for (let r = 1; r < records.length; r += 1) {
    const values = records[r];
    if (values.length !== headers.length) {
      throw new Error(
        `CSV row ${r + 1} column count mismatch: expected ${headers.length}, got ${values.length}`
      );
    }
    const obj = {};
    for (let c = 0; c < headers.length; c += 1) {
      obj[headers[c]] = values[c];
    }
    rows.push(obj);
  }

  return { headers, rows };
}

/**
 * Read and parse a CSV file synchronously from disk without altering it.
 */
export function readCsvFile(filePath) {
  const content = fs.readFileSync(filePath, "utf8");
  return parseCsv(content);
}
