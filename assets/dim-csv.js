/* DIM 무기·방어구 공용. 쉼표, 따옴표, 줄바꿈이 든 칸과 긴 장비 번호를 글자 그대로 읽는다. */
(() => {
  "use strict";
  const parseCsv = (text) => {
    if (text.includes("\0")) throw new FileError("DIM에서 내보낸 원본 CSV 파일을 넣어 주세요.");
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;
    let closed = false;
    const s = text.replace(/^\uFEFF/, "");
    for (let i = 0; i < s.length; i++) {
      if (row.length > 2048 || rows.length > 20000) throw new FileError("열이나 행이 너무 많습니다. DIM 원본 파일 하나만 넣어 주세요.");
      const c = s[i];
      if (quoted) {
        if (c !== '"') cell += c;
        else if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else if (c === '"') {
        if (closed || cell) throw new FileError("따옴표가 잘못된 파일입니다. DIM에서 다시 받아 주세요.");
        quoted = true;
      } else if (c === ",") {
        closed = false;
        row.push(cell);
        cell = "";
      } else if (c === "\n" || c === "\r") {
        if (c === "\r" && s[i + 1] === "\n") i++;
        row.push(cell);
        rows.push(row);
        closed = false;
        row = [];
        cell = "";
      } else if (closed) {
        throw new FileError("열 구분이 깨졌습니다. DIM에서 다시 받아 주세요.");
      } else cell += c;
    }
    if (quoted) throw new FileError("파일이 중간에 끊겼습니다. DIM에서 다시 받아 주세요.");
    if (cell || row.length) rows.push([...row, cell]);
    return rows.filter((r) => r.some((x) => x !== ""));
  };
  const csvCell = (s) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  class FileError extends Error {}

  /** 파일 → 글자. 엑셀에서 한글(CP949)로 다시 저장한 파일은 메모가 깨진 채 DIM 으로 되돌아가므로 받지 않는다 */
  const decode = (buffer) => {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    } catch {
      throw new FileError("글자가 깨진 파일입니다. 엑셀에서 다시 저장한 파일은 쓸 수 없습니다. DIM에서 받은 파일을 그대로 넣어 주세요.");
    }
  };

  const api = { parseCsv, csvCell, decode, FileError };
  if (typeof module !== "undefined") module.exports = api;
  else window.D2Csv = api;
})();
