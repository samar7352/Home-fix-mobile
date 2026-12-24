const columns = [
  'brand',
  'model',
  'modelImage',
  'modelDetails',
  'issue',
  'qualityOptions',
  'warrantyDetails',
  'price',
  'discountPercent',
  'previewImage',
  'inStock',
  'specialOffer'
];

function csvInputError(message) {
  const error = new Error(message);
  error.name = 'CsvInputError';
  return error;
}

// Parse standard comma-separated values, including quoted commas and newlines.
function parseCsv(input) {
  const text = input.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index++;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field === '') {
      quoted = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
    } else if (character === '\n' || character === '\r') {
      row.push(field);
      if (row.some(value => value.trim())) rows.push(row);
      row = [];
      field = '';
      if (character === '\r' && text[index + 1] === '\n') index++;
    } else {
      field += character;
    }
  }
  if (quoted) throw csvInputError('The CSV file contains an unclosed quoted field.');
  row.push(field);
  if (row.some(value => value.trim())) rows.push(row);
  if (!rows.length) throw csvInputError('The CSV file is empty.');

  const headers = rows.shift().map(header => header.trim());
  const previousColumns = columns.filter(column => !['qualityOptions', 'warrantyDetails'].includes(column));
  const olderColumns = previousColumns.filter(column => !['modelImage', 'modelDetails'].includes(column));
  const legacyColumns = olderColumns.filter(column => !['inStock', 'specialOffer'].includes(column));
  const rowColumns = [columns, previousColumns, olderColumns, legacyColumns].find(candidate =>
    headers.length === candidate.length && candidate.every((column, index) => headers[index] === column));
  if (!rowColumns) {
    throw csvInputError(`CSV headers must be: ${columns.join(', ')} (previous catalog formats are also supported).`);
  }
  return rows.map((values, index) => {
    if (values.length !== rowColumns.length) {
      throw csvInputError(`CSV row ${index + 2} must contain ${rowColumns.length} columns.`);
    }
    return Object.fromEntries(rowColumns.map((column, columnIndex) => [column, values[columnIndex]]));
  });
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function stringifyCsv(records) {
  return [
    columns.join(','),
    ...records.map(record => columns.map(column => csvCell(
      column === 'qualityOptions'
        ? Array.isArray(record[column]) ? record[column].join('|') : record[column]
        : record[column]
    )).join(','))
  ].join('\r\n');
}

module.exports = { columns, parseCsv, stringifyCsv };
