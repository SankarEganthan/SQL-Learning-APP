// Tamil dictionary: hash(English text) -> Tamil. Each part file is generated/written per batch.
const files = import.meta.glob('./part-*.ts', { eager: true }) as Record<string, { default: Record<string, string> }>
export const ta: Record<string, string> = Object.assign({}, ...Object.values(files).map((f) => f.default))
