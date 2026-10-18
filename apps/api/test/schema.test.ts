import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/db';
import { resetDb } from './helpers/db';

async function twoOrgs() {
  const a = await prisma.organization.create({ data: { name: 'Фирма А' } });
  const b = await prisma.organization.create({ data: { name: 'Фирма Б' } });
  return { a, b };
}

const client = (organizationId: string, inn = '7701234560') => ({
  organizationId,
  type: 'ooo' as const,
  inn,
  name: 'ООО «Ромашка»',
});

describe('схема БД', () => {
  beforeEach(resetDb);

  it('ИНН уникален внутри организации', async () => {
    const { a } = await twoOrgs();
    await prisma.client.create({ data: client(a.id) });
    await expect(prisma.client.create({ data: client(a.id) })).rejects.toMatchObject({ code: 'P2002' });
  });

  it('один и тот же ИНН может быть у клиентов разных организаций', async () => {
    const { a, b } = await twoOrgs();
    await prisma.client.create({ data: client(a.id) });
    await expect(prisma.client.create({ data: client(b.id) })).resolves.toBeTruthy();
  });

  it('удаление клиента обнуляет client_id в документах, документ остаётся', async () => {
    const { a } = await twoOrgs();
    const c = await prisma.client.create({ data: client(a.id) });
    const t = await prisma.template.create({ data: { organizationId: a.id, name: 'Договор', docKind: 'contract' } });
    const v = await prisma.templateVersion.create({
      data: { templateId: t.id, organizationId: a.id, filePath: 'x.docx' },
    });
    const doc = await prisma.document.create({
      data: {
        organizationId: a.id,
        templateVersionId: v.id,
        clientId: c.id,
        number: '2026/1',
        docDate: new Date('2026-10-18'),
        data: {},
        filePath: 'd.docx',
      },
    });
    await prisma.client.delete({ where: { id: c.id } });
    const after = await prisma.document.findUniqueOrThrow({ where: { id: doc.id } });
    expect(after.clientId).toBeNull();
  });

  it('номер документа может повторяться (только предупреждение)', async () => {
    const { a } = await twoOrgs();
    const t = await prisma.template.create({ data: { organizationId: a.id, name: 'Договор', docKind: 'contract' } });
    const v = await prisma.templateVersion.create({
      data: { templateId: t.id, organizationId: a.id, filePath: 'x.docx' },
    });
    const base = {
      organizationId: a.id,
      templateVersionId: v.id,
      number: '2026/1',
      docDate: new Date('2026-10-18'),
      data: {},
      filePath: 'd.docx',
    };
    await prisma.document.create({ data: base });
    await expect(prisma.document.create({ data: base })).resolves.toBeTruthy();
  });

  it('у суперадмина нет организации', async () => {
    const u = await prisma.user.create({
      data: { email: 'root@x.ru', name: 'Root', role: 'superadmin', passwordHash: 'x' },
    });
    expect(u.organizationId).toBeNull();
  });
});
