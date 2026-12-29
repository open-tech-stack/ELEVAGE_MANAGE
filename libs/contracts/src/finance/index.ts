/** Finances de la ferme : visibles par le propriétaire seulement. Montants en francs CFA (XOF), entiers. */
export const ExpenseCategory = {
  Feed: 'FEED', Stock: 'STOCK', Health: 'HEALTH', Labor: 'LABOR', Utilities: 'UTILITIES', Equipment: 'EQUIPMENT', Transport: 'TRANSPORT', Other: 'OTHER',
} as const;
export type ExpenseCategory = (typeof ExpenseCategory)[keyof typeof ExpenseCategory];

export const SaleKind = { Animals: 'ANIMALS', Byproduct: 'BYPRODUCT', Other: 'OTHER' } as const;
export type SaleKind = (typeof SaleKind)[keyof typeof SaleKind];

export const ExpenseStatus = { Validated: 'VALIDATED', Pending: 'PENDING', Rejected: 'REJECTED' } as const;
export type ExpenseStatus = (typeof ExpenseStatus)[keyof typeof ExpenseStatus];

export const PayrollStatus = { Pending: 'PENDING', Paid: 'PAID' } as const;
export type PayrollStatus = (typeof PayrollStatus)[keyof typeof PayrollStatus];

/** Les événements ne portent jamais de montant : ni ventes, ni dépenses, ni salaires. */
export const FinanceEvents = {
  ExpenseRecorded: 'finance.expense.recorded',
  ExpenseDeleted: 'finance.expense.deleted',
  /** Dépense proposée par un superviseur, à valider par le propriétaire. */
  ExpenseSubmitted: 'finance.expense.submitted',
  ExpenseReviewed: 'finance.expense.reviewed',
  SaleRecorded: 'finance.sale.recorded',
  SaleDeleted: 'finance.sale.deleted',
  PayrollPaid: 'finance.payroll.paid',
} as const;
