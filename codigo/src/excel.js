/* Un .xlsx de verdad, sin librerías: varios XML dentro de un zip sin comprimir. */
const TABLA = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = ~0; for (const x of b) c = TABLA[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
function zip(archivos) {
  const cod = new TextEncoder(), partes = [], indice = []; let pos = 0;
  const cab = (n, campos) => { const v = new DataView(new ArrayBuffer(n)); let i = 0; for (const [t, x] of campos) { t === 4 ? v.setUint32(i, x, true) : v.setUint16(i, x, true); i += t; } return new Uint8Array(v.buffer); };
  for (const [nombre, texto] of archivos) {
    const n = cod.encode(nombre), d = cod.encode(texto), c = crc(d), comun = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x21], [4, c], [4, d.length], [4, d.length], [2, n.length], [2, 0]];
    partes.push(cab(30, [[4, 0x04034b50], ...comun]), n, d);
    indice.push(cab(46, [[4, 0x02014b50], [2, 20], ...comun, [2, 0], [2, 0], [2, 0], [4, 0], [4, pos]]), n);
    pos += 30 + n.length + d.length;
  }
  const largo = indice.reduce((s, x) => s + x.length, 0);
  const todo = [...partes, ...indice, cab(22, [[4, 0x06054b50], [2, 0], [2, 0], [2, archivos.length], [2, archivos.length], [4, largo], [4, pos], [2, 0]])];
  const r = new Uint8Array(todo.reduce((s, x) => s + x.length, 0)); let i = 0; for (const x of todo) { r.set(x, i); i += x.length; } return r;
}
const limpio = t => String(t).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '').slice(0, 32000).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const letra = i => String.fromCharCode(65 + i);
/* hojas: [{ nombre, columnas: [[título, ancho, 'fecha'|'']], filas: [[…]] }]. Todo texto va como texto: nunca se ejecuta como fórmula. */
export function libro(hojas) {
  const celda = (v, r, c, tipo) => {
    const ref = letra(c) + r;
    if (v === '' || v == null) return `<c r="${ref}" s="${tipo === 'fecha' ? 2 : 3}"/>`;
    if (tipo === 'fecha') return `<c r="${ref}" s="2"><v>${Date.parse(v + 'T00:00:00Z') / 864e5 + 25569}</v></c>`;
    if (typeof v === 'number') return `<c r="${ref}" s="3"><v>${v}</v></c>`;
    return `<c r="${ref}" s="3" t="inlineStr"><is><t xml:space="preserve">${limpio(v)}</t></is></c>`;
  };
  const x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', paq = 'http://schemas.openxmlformats.org/package/2006/';
  const hoja = h => `${x}<worksheet xmlns="${main}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${h.columnas.map(([, a], i) => `<col min="${i + 1}" max="${i + 1}" width="${a}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1">${h.columnas.map(([t], i) => `<c r="${letra(i)}1" s="1" t="inlineStr"><is><t>${limpio(t)}</t></is></c>`).join('')}</row>${h.filas.map((f, j) => `<row r="${j + 2}">${f.map((v, i) => celda(v, j + 2, i, h.columnas[i][2])).join('')}</row>`).join('')}</sheetData><autoFilter ref="A1:${letra(h.columnas.length - 1)}${h.filas.length + 1}"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>`;
  return zip([
    ['[Content_Types].xml', `${x}<Types xmlns="${paq}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${x}<Relationships xmlns="${paq}relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${x}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>${hojas.map((h, i) => `<sheet name="${limpio(h.nombre)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${x}<Relationships xmlns="${paq}relationships">${hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${hojas.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${x}<styleSheet xmlns="${main}"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF14594A"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...hojas.map((h, i) => [`xl/worksheets/sheet${i + 1}.xml`, hoja(h)]),
  ]);
}
