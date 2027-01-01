/** Builds a CSV file and hands it to the browser to save. */
export function downloadCsv(filename: string, head: string[], rows: (string | number)[][]) {
  const cell = (value: string | number) => {
    let text = String(value);
    // Stop spreadsheet programs from running text as a formula.
    if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const csv = [head, ...rows].map((row) => row.map(cell).join(",")).join("\r\n");
  // The byte order mark makes Excel read the file as UTF-8.
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
