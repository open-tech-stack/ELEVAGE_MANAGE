/** Production : journal du lot (alimentation, pesées, eau…), stock d'intrants et protocoles. Aucune vente ni achat dans la plateforme. */
export const BatchEventType = { Feeding: 'FEEDING', Weighing: 'WEIGHING', Water: 'WATER', Note: 'NOTE', Add: 'ADD', Loss: 'LOSS' } as const;
export type BatchEventType = (typeof BatchEventType)[keyof typeof BatchEventType];

/** Mouvements de stock : entrée (réception notée), consommation (distribution) ou ajustement (inventaire). */
export const StockMoveKind = { Receipt: 'RECEIPT', Use: 'USE', Adjust: 'ADJUST' } as const;
export type StockMoveKind = (typeof StockMoveKind)[keyof typeof StockMoveKind];

export const ProductionEvents = {
  BatchEventRecorded: 'production.batch_event.recorded',
  BatchEventDeleted: 'production.batch_event.deleted',
  StockLow: 'production.stock.low',
  ProtocolApplied: 'production.protocol.applied',
} as const;
