import PizZip from 'pizzip';

const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Минимальный валидный .docx: каждая строка — абзац. Можно передать runs, чтобы разрезать тег на части, как это делает Word.
export function makeDocx(paragraphs: (string | string[])[]): Buffer {
  const zip = new PizZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '</Types>',
  );
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '</Relationships>',
  );
  const body = paragraphs
    .map((p) => {
      const runs = (Array.isArray(p) ? p : [p]).map((r) => `<w:r><w:t xml:space="preserve">${escapeXml(r)}</w:t></w:r>`);
      return `<w:p>${runs.join('')}</w:p>`;
    })
    .join('');
  zip.file(
    'word/document.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`,
  );
  return zip.generate({ type: 'nodebuffer' }) as Buffer;
}

export const CONTRACT = [
  'Договор № {doc_number}',
  'г. {doc_city}, {doc_date_text}',
  '{client_full_name}, в лице {client_signer_position_gen} {client_signer_name_gen}, ИНН {client_inn}',
  '{^is_ip}КПП {client_kpp}{/is_ip}{#is_ip}ОГРНИП {client_ogrn}{/is_ip}',
  'Сумма: {doc_amount_words}. Тариф: {custom_tariff}',
  'Исполнитель: {exec_short_name}',
];
