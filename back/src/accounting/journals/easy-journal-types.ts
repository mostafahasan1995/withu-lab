/** Old `JournalsConst`: the easy-journal types and the account types usable for each. */
export const EASY_JOURNAL_TYPES = [
  'Transfer_Money',
  'Add_Capital',
  'Add_Depreciation',
  'Owners_Drawing',
  'Cash_Dividends',
  'Salary_Accounting',
] as const;

export type EasyJournalType = (typeof EASY_JOURNAL_TYPES)[number];

/** Account type ids (account_type_trees) allowed for a type. */
export const EASY_JOURNAL_ACCOUNT_TYPES: Record<EasyJournalType, string[]> = {
  Transfer_Money: [
    '480aa20c-72c5-4340-bb8e-a3a712e26495', // Cash and Cash Equivalents
    'bfcc2b0b-16fc-4d4a-aee9-9c3c5e70549a', // Bank Account
    'fc3a1d5f-65a1-4810-9339-1b1f321bd9a7', // Short-Term Loans
    '4b768dbe-f50b-4bfd-8da7-76ac167151fb', // Direct Cost
    '4bc6023c-7179-4913-8ae4-20d06a9b8294', // Other Direct Costs
    'c0ea4d9c-a1f3-43db-ba7c-c97e28b71a5b', // Foreign Currency Translation
  ],
  Add_Capital: [
    '1f9b5b0f-28e8-464e-b4dd-4d5336ca57f2', // Issued Capital
    '47f49844-d72c-446d-b294-891038f9ed0a', // Paid-in Additional Capital
    '7dae30ee-7612-454c-a42c-87588bc03081', // Capital
    '57411b7b-3b3c-4166-ad09-97fa159247f0', // Allotments
  ],
  Add_Depreciation: [
    'd014c2ba-b44f-48f9-a0bd-9d1fb8ea7cc6', // Accumulated Depreciation
    '43a2db71-7f13-432c-8175-a6eb6c8419d6', // Depreciation Expenses
    'd014c2ba-b44f-48f9-a0bd-9d1fb8ea7cd6', // Accumulated Off
  ],
  Owners_Drawing: [
    '99e904e6-6409-4a06-a914-76cac0df9b60', // Owner's Equity
    'e7fc59b5-6eb2-417c-995b-ba8f19a2eff8', // Other Owner's Equity
    '70029437-5328-4a36-9df8-08ff40fc48fa', // Profits distribution
  ],
  Cash_Dividends: [
    '70029437-5328-4a36-9df8-08ff40fc48fa', // Profits distribution
  ],
  Salary_Accounting: [
    '10762d19-c6a4-4176-bfd6-2c1fa4832c32', // Salaries
    '13ec6637-754a-4796-bb6a-d27e45902b14', // Salaries and Wages Payable
    '47f49844-d72c-446d-b294-891038f9ed4a', // Employee rights
    'ef9268a5-f77a-466c-9606-3819470a2504', // Bonuses and Incentives
    'f5a6e02d-0f29-4216-876b-de0f3f51c913', // End-of-Service Benefit Provision
    '5a53c2d9-1fd0-4212-9387-a10c09b654f5', // Employee Advances
  ],
};
