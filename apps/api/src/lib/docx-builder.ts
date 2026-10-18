// Сборка простого, но настоящего .docx (Times New Roman 12, поля 2/1,5 см, таблица реквизитов).
// Нужна для демо-шаблонов и примера в справочнике; Word открывает без предупреждений.
import PizZip from 'pizzip';

export type Run = string | { text: string; bold?: boolean };
export type Block =
  | { type: 'title'; text: string }
  | { type: 'subtitle'; text: string }
  | { type: 'cityDate'; city: string; date: string }
  | { type: 'heading'; text: string }
  | { type: 'p'; runs: Run[] }
  | { type: 'item'; runs: Run[] }
  | { type: 'plain'; runs: Run[]; align?: 'left' | 'center' | 'right' }
  | { type: 'parties'; left: string[]; right: string[]; leftTitle: string; rightTitle: string };

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function run(r: Run, extraProps = ''): string {
  const { text, bold } = typeof r === 'string' ? { text: r, bold: false } : r;
  const props = `${bold ? '<w:b/>' : ''}${extraProps}`;
  return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
}

function para(runs: string, pPr = ''): string {
  return `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${runs}</w:p>`;
}

function cell(lines: string[], title: string, width: number): string {
  const body = [para(run({ text: title, bold: true }), '<w:spacing w:after="120"/>'), ...lines.map((l) => para(run(l), '<w:spacing w:after="0"/>'))];
  return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/></w:tcPr>${body.join('')}</w:tc>`;
}

function block(b: Block): string {
  switch (b.type) {
    case 'title':
      return para(run({ text: b.text, bold: true }, '<w:sz w:val="28"/>'), '<w:jc w:val="center"/><w:spacing w:after="0"/>');
    case 'subtitle':
      return para(run(b.text), '<w:jc w:val="center"/><w:spacing w:after="240"/>');
    case 'cityDate':
      return para(
        `${run(b.city)}<w:r><w:tab/></w:r>${run(b.date)}`,
        '<w:tabs><w:tab w:val="right" w:pos="9638"/></w:tabs><w:spacing w:after="240"/>',
      );
    case 'heading':
      return para(run({ text: b.text, bold: true }), '<w:jc w:val="center"/><w:spacing w:before="240" w:after="120"/>');
    case 'p':
      return para(b.runs.map((r) => run(r)).join(''), '<w:jc w:val="both"/><w:ind w:firstLine="567"/>');
    case 'item':
      return para(
        [run('– '), ...b.runs.map((r) => run(r))].join(''),
        '<w:jc w:val="both"/><w:ind w:left="567" w:hanging="284"/><w:spacing w:after="20"/>',
      );
    case 'plain':
      return para(b.runs.map((r) => run(r)).join(''), `<w:jc w:val="${b.align ?? 'left'}"/><w:spacing w:after="0"/>`);
    case 'parties': {
      const w = 4819;
      return (
        `<w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr>` +
        `<w:tblGrid><w:gridCol w:w="${w}"/><w:gridCol w:w="${w}"/></w:tblGrid>` +
        `<w:tr>${cell(b.left, b.leftTitle, w)}${cell(b.right, b.rightTitle, w)}</w:tr></w:tbl>` +
        para('')
      );
    }
  }
}

const CONTENT_TYPES =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="xml" ContentType="application/xml"/>' +
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
  '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
  '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
  '</Types>';

const ROOT_RELS =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
  '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
  '</Relationships>';

const DOC_RELS =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
  '</Relationships>';

const STYLES =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
  '<w:docDefaults><w:rPrDefault><w:rPr>' +
  '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/>' +
  '<w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="ru-RU"/></w:rPr></w:rPrDefault>' +
  '<w:pPrDefault><w:pPr><w:spacing w:after="60" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
  '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
  '</w:styles>';

const core = (title: string) =>
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
  'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ' +
  'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
  `<dc:title>${esc(title)}</dc:title><dc:creator>Doxgener</dc:creator></cp:coreProperties>`;

export function buildDocx(title: string, blocks: Block[]): Buffer {
  const zip = new PizZip();
  zip.file('[Content_Types].xml', CONTENT_TYPES);
  zip.file('_rels/.rels', ROOT_RELS);
  zip.file('word/_rels/document.xml.rels', DOC_RELS);
  zip.file('word/styles.xml', STYLES);
  zip.file('docProps/core.xml', core(title));
  zip.file(
    'word/document.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
      blocks.map(block).join('') +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>' +
      '<w:pgMar w:top="1134" w:right="850" w:bottom="1134" w:left="1418" w:header="708" w:footer="708" w:gutter="0"/>' +
      '</w:sectPr></w:body></w:document>',
  );
  return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }) as Buffer;
}
