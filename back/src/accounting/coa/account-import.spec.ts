import {
  ImportContext,
  ImportRow,
  KnownAccount,
  prepareImport,
} from './account-import';

const assets: KnownAccount = {
  id: '11111111-1111-4111-8111-111111111111',
  code: '01',
  nature: 'debit',
  childTypeId: 'type-fixed',
};
const cash: KnownAccount = {
  id: '22222222-2222-4222-8222-222222222222',
  code: '01.02.01',
  nature: 'debit',
  childTypeId: 'type-cash',
};

let counter = 0;
const context = (overrides: Partial<ImportContext> = {}): ImportContext => ({
  rootCodes: ['01', '02'],
  byCode: (code) => [assets, cash].find((a) => a.code === code),
  byId: (id) => [assets, cash].find((a) => a.id === id),
  childCodes: (id) => (id === cash.id ? ['01.02.01.01'] : []),
  assetsTypeId: 'type-assets',
  parentNames: ['Cash_and_cash_equivalents_010201'],
  newId: () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`,
  ...overrides,
});

const row = (
  parent: string,
  nameEn: string | null = 'Name',
  nameAr = 'اسم',
): ImportRow => ({
  parent,
  nameAr: nameEn && nameAr,
  nameEn,
  descriptionAr: null,
  descriptionEn: null,
});

describe('prepareImport', () => {
  beforeEach(() => (counter = 0));

  it('puts a main account at the first free root code, typed Assets', () => {
    const [account] = prepareImport([row('Main_Account_0')], context());
    expect(account).toMatchObject({
      code: '03',
      parentId: null,
      typeId: 'type-assets',
      position: 1,
      nature: 'debit',
    });
  });

  it('numbers a sub account after the existing children of the chosen parent', () => {
    const [account] = prepareImport(
      [row('Cash_and_cash_equivalents_010201')],
      context(),
    );
    expect(account).toMatchObject({
      code: '01.02.01.02',
      parentId: cash.id,
      typeId: 'type-cash',
      position: 4,
    });
  });

  it('shifts rows that got the same code, the first keeps it', () => {
    const accounts = prepareImport(
      [
        row('Cash_and_cash_equivalents_010201', 'A'),
        row('Cash_and_cash_equivalents_010201', 'B'),
        row('Cash_and_cash_equivalents_010201', 'C'),
      ],
      context(),
    );
    expect(accounts.map((a) => a.code)).toEqual([
      '01.02.01.02',
      '01.02.01.03',
      '01.02.01.04',
    ]);
  });

  it('lets a row use an earlier row of the sheet as its parent', () => {
    const accounts = prepareImport(
      [row('Main_Account_0', 'Parent'), row('Parent', 'Child')],
      context(),
    );
    expect(accounts.map((a) => a.code)).toEqual(['03', '03.01']);
    expect(accounts[1]).toMatchObject({
      parentId: accounts[0].id,
      position: 2,
    });
  });

  it('drops rows without a name or with an unknown parent', () => {
    const accounts = prepareImport(
      [
        row('Main_Account_0', null),
        row('Nobody', 'Orphan'),
        row('Main_Account_0', 'Ok'),
      ],
      context(),
    );
    expect(accounts.map((a) => a.nameEn)).toEqual(['Ok']);
  });
});
