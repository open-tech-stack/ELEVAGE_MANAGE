export interface PageMeta { page: number; pageSize: number; total: number; totalPages: number }
export interface Page<T> { items: T[]; meta: PageMeta }
