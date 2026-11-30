import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildXlsx, columnName, crc32, sheetName } from "./index.ts";

/** Lee las entradas de un ZIP sin compresión a partir de su directorio central. */
function unzip(bytes: Uint8Array): Map<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - 22;
  assert.equal(view.getUint32(end, true), 0x06054b50);
  const count = view.getUint16(end + 10, true);
  let pointer = view.getUint32(end + 16, true);
  const files = new Map<string, string>();
  const decoder = new TextDecoder();
  for (let i = 0; i < count; i++) {
    assert.equal(view.getUint32(pointer, true), 0x02014b50);
    const size = view.getUint32(pointer + 20, true);
    const nameLength = view.getUint16(pointer + 28, true);
    const local = view.getUint32(pointer + 42, true);
    const name = decoder.decode(bytes.subarray(pointer + 46, pointer + 46 + nameLength));
    const localNameLength = view.getUint16(local + 26, true);
    const data = bytes.subarray(local + 30 + localNameLength, local + 30 + localNameLength + size);
    assert.equal(view.getUint32(pointer + 16, true), crc32(data));
    files.set(name, decoder.decode(data));
    pointer += 46 + nameLength;
  }
  return files;
}

describe("xlsx", () => {
  it("nombra columnas como Excel", () => {
    assert.deepEqual([0, 25, 26, 27, 51, 52, 701, 702].map(columnName), ["A", "Z", "AA", "AB", "AZ", "BA", "ZZ", "AAA"]);
  });

  it("calcula el CRC-32 estándar", () => {
    assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  });

  it("limpia el nombre de la hoja", () => {
    assert.equal(sheetName("Pagos 01/11–30/11 [BOB]"), "Pagos 01 11–30 11  BOB ");
    assert.equal(sheetName("x".repeat(40)).length, 31);
  });

  it("arma un libro con texto, números con formato y encabezado en negrita", () => {
    const files = unzip(
      buildXlsx([
        {
          name: "Compras",
          widths: [12, 30],
          rows: [[{ text: "Boleta", bold: true }, { text: "Proveedor & Cía <S.A.>", bold: true }], ["BL-1", "Ñandú"], [{ value: 1234.5, format: "money" }, 7, null]],
        },
        { name: "Pagos", rows: [["vacía"]] },
      ]),
    );
    assert.deepEqual([...files.keys()], ["[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/worksheets/sheet1.xml", "xl/worksheets/sheet2.xml"]);
    const sheet = files.get("xl/worksheets/sheet1.xml")!;
    assert.ok(sheet.includes('<c r="B1" s="1" t="inlineStr"><is><t xml:space="preserve">Proveedor &amp; Cía &lt;S.A.&gt;</t></is></c>'));
    assert.ok(sheet.includes('<c r="B2" t="inlineStr"><is><t xml:space="preserve">Ñandú</t></is></c>'));
    assert.ok(sheet.includes('<c r="A3" s="2"><v>1234.5</v></c><c r="B3"><v>7</v></c></row>'));
    assert.ok(sheet.includes('<col min="2" max="2" width="30" customWidth="1"/>'));
    assert.ok(files.get("xl/workbook.xml")!.includes('<sheet name="Pagos" sheetId="2" r:id="rId2"/>'));
  });
});
