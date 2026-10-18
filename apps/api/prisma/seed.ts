// Демо-данные для локальной разработки. Пересоздаёт всё с нуля — только для dev-базы.
// Пароль всех демо-пользователей: demo12345
import { clientSearchText } from '@doxgener/core';
import { PrismaClient, type Prisma } from '@prisma/client';
import argon2 from 'argon2';
import { demoTemplates } from '../src/modules/templates/demo';
import { createTemplate } from '../src/modules/templates/service';

const prisma = new PrismaClient();
const DEMO_PASSWORD = 'demo12345';

type ClientSeed = {
  type: 'ooo' | 'ip';
  data: Record<string, string>;
  source: 'dadata' | 'manual';
};

const demoClients: ClientSeed[] = [
  {
    type: 'ooo',
    source: 'dadata',
    data: {
      client_full_name: 'Общество с ограниченной ответственностью «Ромашка»',
      client_short_name: 'ООО «Ромашка»',
      client_inn: '7701234560',
      client_kpp: '770101001',
      client_ogrn: '1027700123450',
      client_legal_address: '101000, г. Москва, ул. Мясницкая, д. 10, офис 5',
      client_email: 'info@romashka.example',
      client_phone: '+7 495 111-22-33',
      client_signer_name: 'Иванов Иван Иванович',
      client_signer_position: 'Генеральный директор',
      client_signer_basis: 'Устава',
      client_bik: '044525225',
      client_bank_name: 'ПАО Сбербанк',
      client_account: '40702810200000012345',
      client_corr_account: '30101810400000000225',
    },
  },
  {
    type: 'ooo',
    source: 'dadata',
    data: {
      client_full_name: 'Общество с ограниченной ответственностью «Вектор»',
      client_short_name: 'ООО «Вектор»',
      client_inn: '7729876543',
      client_kpp: '772901001',
      client_ogrn: '1157746123457',
      client_legal_address: '119415, г. Москва, пр-т Вернадского, д. 37, к. 2',
      client_signer_name: 'Петрова Анна Сергеевна',
      client_signer_position: 'Директор',
      client_signer_basis: 'Устава',
      client_bik: '044525974',
      client_bank_name: 'АО «ТБанк»',
      client_account: '40702810500000012345',
      client_corr_account: '30101810145250000974',
    },
  },
  {
    type: 'ooo',
    source: 'manual',
    data: {
      client_full_name: 'Общество с ограниченной ответственностью «СтройМонтаж»',
      client_short_name: 'ООО «СтройМонтаж»',
      client_inn: '5003123458',
      client_kpp: '500301001',
      client_ogrn: '1165003123450',
      client_legal_address: '142700, Московская обл., г. Видное, ул. Школьная, д. 1',
      client_signer_name: 'Сидоров Пётр Алексеевич',
      client_signer_position: 'Генеральный директор',
      client_signer_basis: 'Устава',
    },
  },
  {
    type: 'ip',
    source: 'manual',
    data: {
      client_full_name: 'Индивидуальный предприниматель Кузнецова Мария Викторовна',
      client_short_name: 'ИП Кузнецова М.В.',
      client_inn: '770123456703',
      client_ogrn: '318774600123452',
      client_registration_address: '125009, г. Москва, ул. Тверская, д. 7, кв. 12',
      client_signer_name: 'Кузнецова Мария Викторовна',
      client_signer_position: 'Индивидуальный предприниматель',
      client_bik: '044525593',
      client_bank_name: 'АО «Альфа-Банк»',
      client_account: '40802810300000054321',
      client_corr_account: '30101810200000000593',
    },
  },
  {
    type: 'ip',
    source: 'manual',
    data: {
      client_full_name: 'Индивидуальный предприниматель Смирнов Алексей Олегович',
      client_short_name: 'ИП Смирнов А.О.',
      client_inn: '500398765463',
      client_ogrn: '320500300987653',
      client_registration_address: '141400, Московская обл., г. Химки, ул. Ленина, д. 3',
      client_signer_name: 'Смирнов Алексей Олегович',
      client_signer_position: 'Индивидуальный предприниматель',
    },
  },
];

function clientRow(organizationId: string, c: ClientSeed): Prisma.ClientCreateManyInput {
  const sources = Object.fromEntries(Object.keys(c.data).map((k) => [k, c.source]));
  return {
    organizationId,
    type: c.type,
    inn: c.data.client_inn!,
    name: c.data.client_short_name!,
    search: clientSearchText(c.data),
    data: c.data,
    sources,
  };
}

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('seed запрещён в production');

  await prisma.$executeRawUnsafe(
    'TRUNCATE audit_log, documents, template_versions, templates, custom_fields, clients, invites, sessions, users, organizations CASCADE',
  );
  const passwordHash = await argon2.hash(DEMO_PASSWORD);

  await prisma.user.create({
    data: { email: 'admin@doxgener.local', name: 'Суперадмин', role: 'superadmin', passwordHash },
  });

  const demo = await prisma.organization.create({
    data: {
      name: 'Демо-Бухгалтерия',
      plan: 'start',
      limits: { users: 3, templates: 5 },
      execDetails: {
        exec_full_name: 'Общество с ограниченной ответственностью «Демо-Бухгалтерия»',
        exec_short_name: 'ООО «Демо-Бухгалтерия»',
        exec_inn: '7715551111',
        exec_kpp: '771501001',
        exec_ogrn: '1177746555117',
        exec_address: '127018, г. Москва, ул. Сущёвский Вал, д. 5, стр. 1',
        exec_bik: '044525225',
        exec_bank_name: 'ПАО Сбербанк',
        exec_account: '40702810200000012345',
        exec_corr_account: '30101810400000000225',
        exec_signer_name: 'Орлова Елена Николаевна',
        exec_signer_position: 'Генеральный директор',
        exec_signer_basis: 'Устава',
        exec_ogrn_date: '14.03.2017',
        exec_okpo: '12345678',
        exec_okopf: '12300',
        exec_okfs: '16',
        exec_okved: '69.20 «Деятельность по оказанию услуг в области бухгалтерского учета»',
        exec_phone: '+7 495 123-45-67',
        exec_email: 'info@demo-buh.example',
      },
      users: {
        create: [
          { email: 'owner@demo.local', name: 'Орлова Елена', role: 'owner', passwordHash },
          { email: 'staff@demo.local', name: 'Белов Сергей', role: 'staff', passwordHash },
        ],
      },
    },
  });
  await prisma.client.createMany({ data: demoClients.map((c) => clientRow(demo.id, c)) });

  // Демо-шаблоны загружаются той же логикой, что и через интерфейс.
  const owner = await prisma.user.findUniqueOrThrow({ where: { email: 'owner@demo.local' } });
  for (const t of demoTemplates()) {
    await createTemplate({
      organizationId: demo.id,
      userId: owner.id,
      buffer: t.buffer,
      name: t.name,
      docKind: t.docKind,
      clientType: t.clientType,
      newFields: t.newFields,
      optional: t.optional,
    });
  }

  const firmB = await prisma.organization.create({
    data: {
      name: 'Фирма Б',
      plan: 'start',
      users: { create: [{ email: 'owner@firma-b.local', name: 'Владелец Фирмы Б', role: 'owner', passwordHash }] },
    },
  });
  await prisma.client.create({ data: clientRow(firmB.id, demoClients[0]!) });

  console.log('Seed готов: Демо-Бухгалтерия (5 клиентов, 3 шаблона), Фирма Б (1 клиент), суперадмин.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
