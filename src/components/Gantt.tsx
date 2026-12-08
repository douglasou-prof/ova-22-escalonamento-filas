export type GanttBlock = {
  id: string
  nome: string
  hex: string
  inicio: number
  duracao: number
}

type GanttProps = {
  blocks: GanttBlock[]
  total: number
  revealed: number
  compact?: boolean
  label: string
}

export function Gantt({ blocks, total, revealed, compact = false, label }: GanttProps) {
  const safeTotal = Math.max(total, 1)
  const clampedReveal = Math.max(0, Math.min(revealed, total))

  return (
    <div className="overflow-x-auto pb-1">
      <div
        style={{ minWidth: `${Math.max(total * (compact ? 22 : 30), compact ? 220 : 280)}px` }}
        role="img"
        aria-label={`${label}: ${blocks.map((block) => `${block.nome} de ${block.inicio} a ${block.inicio + block.duracao}`).join(', ')}`}
      >
        <div className="relative">
          <div className={`flex ${compact ? 'h-9' : 'h-14'}`}>
            {blocks.map((block) => {
              const visible = Math.max(0, Math.min(block.duracao, clampedReveal - block.inicio))
              const fillPct = (visible / block.duracao) * 100
              const widthPct = (block.duracao / safeTotal) * 100
              const showTime = visible >= block.duracao * 0.5
              return (
                <div
                  key={block.id}
                  title={`${block.nome}: início ${block.inicio}, fim ${block.inicio + block.duracao}`}
                  className="relative overflow-hidden border-r-2 border-white bg-slate-100 ring-1 ring-inset ring-slate-200 last:border-r-0"
                  style={{ width: `${widthPct}%` }}
                >
                  <div
                    className="absolute inset-y-0 left-0 transition-[width] duration-100 ease-linear"
                    style={{ width: `${fillPct}%`, backgroundColor: block.hex }}
                  />
                  {showTime ? (
                    <span
                      className={`absolute inset-0 grid place-items-center px-1 font-mono font-black text-white ${
                        compact ? 'text-[9px]' : 'text-[11px]'
                      }`}
                    >
                      {block.duracao}u
                    </span>
                  ) : null}
                </div>
              )
            })}
          </div>

          <div
            className="pointer-events-none absolute inset-y-0 w-0.5 bg-slate-900/70"
            style={{ left: `${(clampedReveal / safeTotal) * 100}%` }}
            aria-hidden="true"
          />
        </div>

        <div className="mt-1 flex">
          {blocks.map((block) => (
            <div
              key={`label-${block.id}`}
              className="min-w-0 truncate text-center text-[10px] font-bold text-slate-600"
              style={{ width: `${(block.duracao / safeTotal) * 100}%` }}
              title={block.nome}
            >
              {block.nome}
            </div>
          ))}
        </div>

        <div className="relative mt-0.5 h-4 font-mono text-[10px] text-slate-500">
          {blocks.map((block) => (
            <span
              key={`tick-${block.id}`}
              className="absolute -translate-x-1/2"
              style={{ left: `${(block.inicio / safeTotal) * 100}%` }}
            >
              {block.inicio}
            </span>
          ))}
          <span className="absolute right-0 font-black text-slate-700">{total}</span>
        </div>
      </div>
    </div>
  )
}
