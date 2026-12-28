import { app } from 'electron'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { MarketPurchase, MarketPurchaseDraft, MarketSaleDraft, MarketSnapshot } from '../shared/types'

interface CycleRow { id: number; limit_cents: number; opened_at: string }
interface PurchaseRow { id: number; sale_id: number | null; cycle_id: number; product: string; unit_value_cents: number; quantity: number; occurred_at: string }

export class MarketStore {
  readonly filePath: string
  private readonly db: DatabaseSync

  constructor(directory = app.getPath('userData')) {
    mkdirSync(directory, { recursive: true })
    this.filePath = join(directory, 'mercadinho.sqlite3')
    this.db = new DatabaseSync(this.filePath)
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS market_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        default_limit_cents INTEGER NOT NULL CHECK (default_limit_cents >= 0)
      );
      INSERT OR IGNORE INTO market_settings (id, default_limit_cents) VALUES (1, 10000);
      CREATE TABLE IF NOT EXISTS market_cycles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        limit_cents INTEGER NOT NULL CHECK (limit_cents >= 0),
        opened_at TEXT NOT NULL,
        closed_at TEXT
      );
      CREATE TABLE IF NOT EXISTS market_purchases (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        cycle_id INTEGER NOT NULL REFERENCES market_cycles(id) ON DELETE CASCADE,
        product TEXT NOT NULL,
        unit_value_cents INTEGER NOT NULL CHECK (unit_value_cents > 0),
        quantity INTEGER NOT NULL CHECK (quantity > 0),
        occurred_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS market_products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL COLLATE NOCASE UNIQUE,
        unit_value_cents INTEGER NOT NULL CHECK (unit_value_cents > 0),
        active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
      );
      CREATE TABLE IF NOT EXISTS market_sales (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        cycle_id INTEGER NOT NULL REFERENCES market_cycles(id) ON DELETE CASCADE,
        occurred_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_market_purchases_cycle ON market_purchases(cycle_id);
      CREATE INDEX IF NOT EXISTS idx_market_purchases_date ON market_purchases(occurred_at);
    `)
    const purchaseColumns = this.db.prepare('PRAGMA table_info(market_purchases)').all() as unknown as Array<{ name: string }>
    if (!purchaseColumns.some(column => column.name === 'sale_id')) this.db.exec('ALTER TABLE market_purchases ADD COLUMN sale_id INTEGER REFERENCES market_sales(id) ON DELETE CASCADE')
    this.ensureCurrentCycle()
  }

  snapshot(): MarketSnapshot {
    const defaultLimitCents = Number((this.db.prepare('SELECT default_limit_cents FROM market_settings WHERE id = 1').get() as { default_limit_cents: number }).default_limit_cents)
    const cycle = this.ensureCurrentCycle()
    const spentCents = Number((this.db.prepare('SELECT COALESCE(SUM(unit_value_cents * quantity), 0) AS total FROM market_purchases WHERE cycle_id = ?').get(cycle.id) as { total: number }).total)
    const rows = this.db.prepare('SELECT id, sale_id, cycle_id, product, unit_value_cents, quantity, occurred_at FROM market_purchases ORDER BY occurred_at DESC, id DESC').all() as unknown as PurchaseRow[]
    const products = this.db.prepare('SELECT id, name, unit_value_cents, active FROM market_products ORDER BY active DESC, name COLLATE NOCASE').all() as unknown as Array<{ id: number; name: string; unit_value_cents: number; active: number }>
    return {
      defaultLimitCents,
      currentCycle: { id: cycle.id, limitCents: cycle.limit_cents, spentCents, balanceCents: cycle.limit_cents - spentCents, openedAt: cycle.opened_at },
      purchases: rows.map(row => this.toPurchase(row)),
      products: products.map(row => ({ id: row.id, name: row.name, unitValueCents: row.unit_value_cents, active: Boolean(row.active) }))
    }
  }

  setLimit(limitCents: number): MarketSnapshot {
    this.transaction(() => {
      this.db.prepare('UPDATE market_settings SET default_limit_cents = ? WHERE id = 1').run(limitCents)
      this.db.prepare('UPDATE market_cycles SET limit_cents = ? WHERE closed_at IS NULL').run(limitCents)
    })
    return this.snapshot()
  }

  renew(): MarketSnapshot {
    const now = new Date().toISOString()
    this.transaction(() => {
      this.db.prepare('UPDATE market_cycles SET closed_at = ? WHERE closed_at IS NULL').run(now)
      const limit = Number((this.db.prepare('SELECT default_limit_cents FROM market_settings WHERE id = 1').get() as { default_limit_cents: number }).default_limit_cents)
      this.db.prepare('INSERT INTO market_cycles (limit_cents, opened_at) VALUES (?, ?)').run(limit, now)
    })
    return this.snapshot()
  }

  add(draft: MarketPurchaseDraft): MarketSnapshot {
    const cycle = this.ensureCurrentCycle()
    this.db.prepare('INSERT INTO market_purchases (cycle_id, product, unit_value_cents, quantity, occurred_at) VALUES (?, ?, ?, ?, ?)')
      .run(cycle.id, draft.product, draft.unitValueCents, draft.quantity, draft.occurredAt)
    return this.snapshot()
  }

  update(id: number, draft: MarketPurchaseDraft): MarketSnapshot {
    const result = this.db.prepare('UPDATE market_purchases SET product = ?, unit_value_cents = ?, quantity = ?, occurred_at = ? WHERE id = ?')
      .run(draft.product, draft.unitValueCents, draft.quantity, draft.occurredAt, id)
    if (!result.changes) throw new Error('Compra não encontrada.')
    return this.snapshot()
  }

  remove(id: number): MarketSnapshot {
    const result = this.db.prepare('DELETE FROM market_purchases WHERE id = ?').run(id)
    if (!result.changes) throw new Error('Compra não encontrada.')
    return this.snapshot()
  }

  saveProduct(draft: { id?: number; name: string; unitValueCents: number }): MarketSnapshot {
    if (draft.id) {
      const result = this.db.prepare('UPDATE market_products SET name = ?, unit_value_cents = ?, active = 1 WHERE id = ?').run(draft.name, draft.unitValueCents, draft.id)
      if (!result.changes) throw new Error('Item não encontrado.')
    } else {
      this.db.prepare('INSERT INTO market_products (name, unit_value_cents) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET unit_value_cents = excluded.unit_value_cents, active = 1').run(draft.name, draft.unitValueCents)
    }
    return this.snapshot()
  }

  removeProduct(id: number): MarketSnapshot {
    const result = this.db.prepare('UPDATE market_products SET active = 0 WHERE id = ?').run(id)
    if (!result.changes) throw new Error('Item não encontrado.')
    return this.snapshot()
  }

  addSale(draft: MarketSaleDraft): MarketSnapshot {
    const cycle = this.ensureCurrentCycle()
    this.transaction(() => {
      const sale = this.db.prepare('INSERT INTO market_sales (cycle_id, occurred_at) VALUES (?, ?)').run(cycle.id, draft.occurredAt)
      const saleId = Number(sale.lastInsertRowid)
      const productQuery = this.db.prepare('SELECT name, unit_value_cents FROM market_products WHERE id = ? AND active = 1')
      const insert = this.db.prepare('INSERT INTO market_purchases (sale_id, cycle_id, product, unit_value_cents, quantity, occurred_at) VALUES (?, ?, ?, ?, ?, ?)')
      for (const item of draft.items) {
        const product = productQuery.get(item.productId) as { name: string; unit_value_cents: number } | undefined
        if (!product) throw new Error('Um item do carrinho não está mais disponível.')
        insert.run(saleId, cycle.id, product.name, product.unit_value_cents, item.quantity, draft.occurredAt)
      }
    })
    return this.snapshot()
  }

  close(): void { this.db.close() }

  private ensureCurrentCycle(): CycleRow {
    const existing = this.db.prepare('SELECT id, limit_cents, opened_at FROM market_cycles WHERE closed_at IS NULL ORDER BY id DESC LIMIT 1').get() as CycleRow | undefined
    if (existing) return existing
    const limit = Number((this.db.prepare('SELECT default_limit_cents FROM market_settings WHERE id = 1').get() as { default_limit_cents: number }).default_limit_cents)
    const openedAt = new Date().toISOString()
    const result = this.db.prepare('INSERT INTO market_cycles (limit_cents, opened_at) VALUES (?, ?)').run(limit, openedAt)
    return { id: Number(result.lastInsertRowid), limit_cents: limit, opened_at: openedAt }
  }

  private toPurchase(row: PurchaseRow): MarketPurchase {
    return { id: row.id, saleId: row.sale_id, cycleId: row.cycle_id, product: row.product, unitValueCents: row.unit_value_cents, quantity: row.quantity, totalCents: row.unit_value_cents * row.quantity, occurredAt: row.occurred_at }
  }

  private transaction(operation: () => void): void {
    this.db.exec('BEGIN IMMEDIATE')
    try { operation(); this.db.exec('COMMIT') }
    catch (error) { this.db.exec('ROLLBACK'); throw error }
  }
}
