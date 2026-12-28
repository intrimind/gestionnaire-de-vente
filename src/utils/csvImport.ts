export interface ParsedInvoiceCsvLine {
  sku: string;
  barcode: string;
  name: string;
  category: string;
  unit: string;
  qty: number;
  unitCost: number;
  salePrice: number;
}

export interface CsvParseResult {
  lines: ParsedInvoiceCsvLine[];
  skipped: number;
  error?: string;
}

function normalizeHeader(value: string): string {
  return value
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s\-/.]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function detectDelimiter(headerLine: string): string {
  const candidates = [';', '\t', ','];
  let best = ',';
  let bestCount = -1;
  for (const delim of candidates) {
    let inQuotes = false;
    let count = 0;
    for (let i = 0; i < headerLine.length; i++) {
      const ch = headerLine[i];
      if (ch === '"') {
        if (inQuotes && headerLine[i + 1] === '"') {
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (!inQuotes && ch === delim) {
        count += 1;
      }
    }
    if (count > bestCount) {
      bestCount = count;
      best = delim;
    }
  }
  return best;
}

function parseCsvRow(row: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < row.length; i++) {
    const ch = row[i];
    if (ch === '"') {
      if (inQuotes && row[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes && ch === delimiter) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseNumber(raw: string): number {
  const cleaned = raw
    .replace(/\u202f|\u00a0|\s/g, '')
    .replace(/dzd|da/gi, '')
    .trim();
  if (!cleaned) return 0;

  // Handle both "3500,50" and "3,500.50" / "3500.0"
  let normalized = cleaned;
  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');
  if (lastComma > -1 && lastDot > -1) {
    normalized =
      lastComma > lastDot
        ? cleaned.replace(/\./g, '').replace(',', '.')
        : cleaned.replace(/,/g, '');
  } else if (lastComma > -1) {
    normalized = cleaned.replace(',', '.');
  }

  const num = Number(normalized);
  return Number.isFinite(num) ? num : 0;
}

type FieldKey = keyof ParsedInvoiceCsvLine;

const HEADER_ALIASES: Record<FieldKey, string[]> = {
  sku: ['ref', 'reference', 'sku', 'ref_article', 'code_ref', 'art_ref'],
  barcode: ['code', 'code_barres', 'codebarre', 'codebarres', 'barcode', 'ean', 'ean13', 'ean_13'],
  name: ['designation', 'nom', 'article', 'libelle', 'produit', 'description', 'item', 'title'],
  category: ['categorie', 'category', 'famille', 'rayon'],
  unit: ['unite', 'unit', 'uom'],
  qty: ['quantite', 'qte', 'qtx', 'qty', 'quantity', 'nombre', 'nb'],
  unitCost: [
    'prix_u',
    'prix_unitaire',
    'prix_achat',
    'prix_achat_u',
    'pu',
    'pa',
    'cost',
    'unit_cost',
    'prix',
    'prix_ht',
  ],
  salePrice: ['prix_vente', 'prix_vente_u', 'pv', 'sale_price', 'prix_vente_note', 'pvp'],
};

function resolveField(header: string): FieldKey | null {
  const norm = normalizeHeader(header);
  if (!norm) return null;
  for (const field of Object.keys(HEADER_ALIASES) as FieldKey[]) {
    if (HEADER_ALIASES[field].includes(norm)) return field;
  }
  return null;
}

export function parseSupplierInvoiceCsv(text: string): CsvParseResult {
  const cleanedText = text.replace(/^\uFEFF/, '').trim();
  if (!cleanedText) {
    return { lines: [], skipped: 0, error: 'Le contenu CSV est vide.' };
  }

  const rawRows = cleanedText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('```'));

  if (rawRows.length === 0) {
    return { lines: [], skipped: 0, error: 'Aucune ligne valide détectée.' };
  }

  const delimiter = detectDelimiter(rawRows[0]);
  const firstCells = parseCsvRow(rawRows[0], delimiter);
  const columnMap = new Map<FieldKey, number>();

  firstCells.forEach((cell, idx) => {
    const field = resolveField(cell);
    if (field && !columnMap.has(field)) {
      columnMap.set(field, idx);
    }
  });

  const hasHeader = columnMap.has('name') || columnMap.has('sku') || columnMap.has('unitCost');
  const startRow = hasHeader ? 1 : 0;

  if (!hasHeader) {
    // Fallback positional order matching common supplier CSV: REF, CODE, DESIGNATION, QUANTITE, UNITE, PRIX_U
    if (firstCells.length >= 6) {
      columnMap.set('sku', 0);
      columnMap.set('barcode', 1);
      columnMap.set('name', 2);
      columnMap.set('qty', 3);
      columnMap.set('unit', 4);
      columnMap.set('unitCost', 5);
    } else if (firstCells.length >= 4) {
      columnMap.set('sku', 0);
      columnMap.set('name', 1);
      columnMap.set('qty', 2);
      columnMap.set('unitCost', 3);
    } else {
      return {
        lines: [],
        skipped: 0,
        error:
          'En-têtes non reconnus. Utilisez des colonnes comme REF, CODE, DESIGNATION, QUANTITE, UNITE, PRIX_U.',
      };
    }
  }

  const getCell = (cells: string[], field: FieldKey): string => {
    const idx = columnMap.get(field);
    return idx !== undefined ? (cells[idx] ?? '').trim() : '';
  };

  const lines: ParsedInvoiceCsvLine[] = [];
  let skipped = 0;

  for (let i = startRow; i < rawRows.length; i++) {
    const cells = parseCsvRow(rawRows[i], delimiter);
    const name = getCell(cells, 'name');
    const sku = getCell(cells, 'sku');
    const barcode = getCell(cells, 'barcode');
    const upperName = name.toUpperCase();

    if (
      (!name && !sku && !barcode) ||
      upperName === 'TOTAL' ||
      upperName.startsWith('TOTAL ') ||
      upperName === 'SOUS-TOTAL'
    ) {
      skipped += 1;
      continue;
    }

    const qtyRaw = parseNumber(getCell(cells, 'qty'));
    const qty = qtyRaw > 0 ? Math.round(qtyRaw) : 1;
    const unitCost = Math.max(0, parseNumber(getCell(cells, 'unitCost')));
    const salePrice = Math.max(0, parseNumber(getCell(cells, 'salePrice')));
    const unit = getCell(cells, 'unit').toUpperCase() || 'PCS';
    const category = getCell(cells, 'category');

    lines.push({
      sku,
      barcode,
      name: name || sku || barcode,
      category,
      unit,
      qty,
      unitCost,
      salePrice,
    });
  }

  if (lines.length === 0) {
    return {
      lines: [],
      skipped,
      error: 'Aucun article valide trouvé dans ce fichier.',
    };
  }

  return { lines, skipped };
}
