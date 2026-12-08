import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ChartBar,
  Clock,
  Cpu,
  Hourglass,
  ListOrdered,
  Play,
  Plus,
  Scale,
  Sparkles,
  Star,
  Timer,
  Trash2,
  TriangleAlert,
  Trophy,
  Users,
} from 'lucide-react'
import { Layout } from './components/Layout'
import { Gantt, type GanttBlock } from './components/Gantt'
import {
  Card,
  Feedback,
  GhostButton,
  Hint,
  PrimaryButton,
  Progress,
  RestartButton,
  ScorePill,
  SectionTitle,
  StatBox,
} from './components/ui'
import { ovaConfig } from './ova.config'

/* ------------------------------------------------------------------ */
/* Modelo de dados                                                    */
/* ------------------------------------------------------------------ */

type Proc = {
  id: string
  nome: string
  duracao: number
  prioridade: number
  cor: number
  ordem: number
}

type Policy = 'fifo' | 'prioridade' | 'sjf'

type Segment = { proc: Proc; inicio: number; fim: number }
type Stat = { proc: Proc; inicio: number; fim: number; espera: number; resposta: number }

type SimResult = {
  policy: Policy
  segments: Segment[]
  stats: Stat[]
  total: number
  esperaMedia: number
  respostaMedia: number
}

type FeedbackState = { status: 'correct' | 'wrong' | 'info'; text: string; title?: string }

const COLORS = [
  { hex: '#0369a1', ring: 'ring-sky-200', bg: 'bg-sky-700' },
  { hex: '#be123c', ring: 'ring-rose-200', bg: 'bg-rose-700' },
  { hex: '#b45309', ring: 'ring-amber-200', bg: 'bg-amber-700' },
  { hex: '#047857', ring: 'ring-emerald-200', bg: 'bg-emerald-700' },
  { hex: '#6d28d9', ring: 'ring-violet-200', bg: 'bg-violet-700' },
  { hex: '#c2410c', ring: 'ring-orange-200', bg: 'bg-orange-700' },
]

const PRIORITY_LABEL: Record<number, string> = {
  5: 'Muito alta',
  4: 'Alta',
  3: 'Média',
  2: 'Baixa',
  1: 'Muito baixa',
}

const PRIORITY_CHIP: Record<number, string> = {
  5: 'bg-rose-100 text-rose-800',
  4: 'bg-orange-100 text-orange-800',
  3: 'bg-amber-100 text-amber-800',
  2: 'bg-sky-100 text-sky-800',
  1: 'bg-slate-200 text-slate-700',
}

const PRESETS: Array<Omit<Proc, 'id' | 'cor' | 'ordem'>> = [
  { nome: 'Navegador', duracao: 3, prioridade: 2 },
  { nome: 'Música', duracao: 2, prioridade: 5 },
  { nome: 'Backup', duracao: 8, prioridade: 1 },
  { nome: 'Editor', duracao: 4, prioridade: 3 },
  { nome: 'Atualização', duracao: 6, prioridade: 2 },
  { nome: 'Vídeo', duracao: 5, prioridade: 4 },
  { nome: 'Chat', duracao: 1, prioridade: 4 },
]

const STARVATION_SCENARIO: Array<Omit<Proc, 'id' | 'cor' | 'ordem'>> = [
  { nome: 'Música', duracao: 8, prioridade: 5 },
  { nome: 'Vídeo', duracao: 7, prioridade: 4 },
  { nome: 'Chat', duracao: 6, prioridade: 4 },
  { nome: 'Navegador', duracao: 5, prioridade: 3 },
  { nome: 'Atualização', duracao: 4, prioridade: 2 },
  { nome: 'Backup', duracao: 8, prioridade: 1 },
]

const STARVATION_LIMIT = 15
const MAX_TASKS = 6

const POLICY_META: Array<{
  id: Policy
  nome: string
  sigla: string
  desc: string
  icon: typeof ListOrdered
  active: string
}> = [
  {
    id: 'fifo',
    nome: 'FIFO',
    sigla: 'First In, First Out',
    desc: 'Quem chega primeiro é atendido primeiro.',
    icon: ListOrdered,
    active: 'border-brand-500 bg-brand-50 text-brand-900',
  },
  {
    id: 'prioridade',
    nome: 'Prioridade',
    sigla: 'Maior valor primeiro',
    desc: 'Prioridade 5 passa na frente de todas.',
    icon: Star,
    active: 'border-rose-400 bg-rose-50 text-rose-900',
  },
  {
    id: 'sjf',
    nome: 'SJF',
    sigla: 'Shortest Job First',
    desc: 'A tarefa mais curta é atendida antes.',
    icon: Timer,
    active: 'border-emerald-400 bg-emerald-50 text-emerald-900',
  },
]

function fmt(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace('.', ',')
}

function policyLabel(policy: Policy): string {
  return POLICY_META.find((item) => item.id === policy)?.nome ?? policy
}

function orderFor(procs: Proc[], policy: Policy): Proc[] {
  const list = [...procs]
  if (policy === 'fifo') list.sort((a, b) => a.ordem - b.ordem)
  else if (policy === 'prioridade') list.sort((a, b) => b.prioridade - a.prioridade || a.ordem - b.ordem)
  else list.sort((a, b) => a.duracao - b.duracao || a.ordem - b.ordem)
  return list
}

function runPolicy(procs: Proc[], policy: Policy): SimResult {
  let clock = 0
  const segments: Segment[] = []
  const stats: Stat[] = []

  for (const proc of orderFor(procs, policy)) {
    const inicio = clock
    const fim = inicio + proc.duracao
    segments.push({ proc, inicio, fim })
    stats.push({ proc, inicio, fim, espera: inicio, resposta: inicio })
    clock = fim
  }

  const esperaMedia = stats.length ? stats.reduce((sum, item) => sum + item.espera, 0) / stats.length : 0
  const respostaMedia = stats.length ? stats.reduce((sum, item) => sum + item.resposta, 0) / stats.length : 0

  return { policy, segments, stats, total: clock, esperaMedia, respostaMedia }
}

function toBlocks(result: SimResult): GanttBlock[] {
  return result.segments.map((segment) => ({
    id: `${segment.proc.id}-${segment.inicio}`,
    nome: segment.proc.nome,
    hex: COLORS[segment.proc.cor % COLORS.length].hex,
    inicio: segment.inicio,
    duracao: segment.proc.duracao,
  }))
}

function interpret(result: SimResult): string {
  if (result.stats.length === 0) return ''
  const longest = [...result.stats].sort((a, b) => b.espera - a.espera)[0]
  const shortest = [...result.stats].sort((a, b) => a.proc.duracao - b.proc.duracao)[0]
  const first = result.stats[0]

  if (result.policy === 'fifo') {
    return `Com FIFO, ${longest.proc.nome} esperou ${fmt(longest.espera)} unidades antes de começar, porque entrou por último na fila. Já ${shortest.proc.nome}, que é a tarefa mais curta (${shortest.proc.duracao} un.), só foi atendida no tempo ${fmt(shortest.inicio)}.`
  }
  if (result.policy === 'prioridade') {
    return `Com Prioridade, ${first.proc.nome} (prioridade ${first.proc.prioridade}) abriu a fila. A tarefa ${longest.proc.nome}, de prioridade ${longest.proc.prioridade}, esperou ${fmt(longest.espera)} unidades — quanto mais baixa a prioridade, mais tarde ela é atendida.`
  }
  return `Com SJF, a tarefa mais curta (${shortest.proc.nome}, ${shortest.proc.duracao} un.) começou no tempo ${fmt(shortest.inicio)}. Em troca, a tarefa mais longa da fila, ${longest.proc.nome}, esperou ${fmt(longest.espera)} unidades — tarefas longas podem envelhecer na fila.`
}

/* ------------------------------------------------------------------ */
/* App                                                                */
/* ------------------------------------------------------------------ */

let procSeq = 0
const nextProcId = () => `p${++procSeq}`

export default function App() {
  const [procs, setProcs] = useState<Proc[]>([])
  const [policy, setPolicy] = useState<Policy>('fifo')
  const [result, setResult] = useState<SimResult | null>(null)
  const [revealed, setRevealed] = useState(0)
  const [running, setRunning] = useState(false)
  const [message, setMessage] = useState<FeedbackState | null>(null)
  const [score, setScore] = useState(0)
  const [awarded, setAwarded] = useState<string[]>([])
  const [answers, setAnswers] = useState<{ q1: string | null; q2: string | null }>({ q1: null, q2: null })
  const [qFeedback, setQFeedback] = useState<{ q1?: FeedbackState; q2?: FeedbackState }>({})

  const [nome, setNome] = useState('')
  const [duracao, setDuracao] = useState(3)
  const [prioridade, setPrioridade] = useState(3)

  const timer = useRef<number | null>(null)

  const clearTimer = () => {
    if (timer.current !== null) {
      window.clearInterval(timer.current)
      timer.current = null
    }
  }

  useEffect(() => () => clearTimer(), [])

  const commitProcs = (next: Proc[]) => {
    clearTimer()
    setRunning(false)
    setProcs(next)
    setResult(null)
    setRevealed(0)
    setMessage(null)
    setAnswers({ q1: null, q2: null })
    setQFeedback({})
  }

  const addTask = (task: Omit<Proc, 'id' | 'cor' | 'ordem'>) => {
    const cleanName = task.nome.trim().slice(0, 18)
    if (!cleanName) {
      setMessage({ status: 'info', text: 'Dê um nome para a tarefa antes de adicionar.' })
      return
    }
    if (procs.length >= MAX_TASKS) {
      setMessage({ status: 'info', text: `O balcão aceita no máximo ${MAX_TASKS} tarefas. Remova uma para adicionar outra.` })
      return
    }
    if (procs.some((proc) => proc.nome.toLowerCase() === cleanName.toLowerCase())) {
      setMessage({ status: 'info', text: `Já existe uma tarefa chamada ${cleanName}. Escolha outro nome.` })
      return
    }
    const next: Proc = {
      id: nextProcId(),
      nome: cleanName,
      duracao: Math.max(1, Math.min(8, Math.round(task.duracao))),
      prioridade: Math.max(1, Math.min(5, Math.round(task.prioridade))),
      cor: procs.length % COLORS.length,
      ordem: procs.length === 0 ? 1 : Math.max(...procs.map((proc) => proc.ordem)) + 1,
    }
    commitProcs([...procs, next])
  }

  const removeTask = (id: string) => {
    commitProcs(procs.filter((proc) => proc.id !== id))
  }

  const loadExample = () => {
    const base = PRESETS.slice(0, 4)
    commitProcs(
      base.map((task, index) => ({
        ...task,
        id: nextProcId(),
        cor: index % COLORS.length,
        ordem: index + 1,
      })),
    )
    setMessage({
      status: 'info',
      text: 'Cenário de exemplo carregado: 4 tarefas com durações e prioridades diferentes. Escolha uma política e execute a simulação.',
    })
  }

  const loadStarvation = () => {
    commitProcs(
      STARVATION_SCENARIO.map((task, index) => ({
        ...task,
        id: nextProcId(),
        cor: index % COLORS.length,
        ordem: index + 1,
      })),
    )
    setPolicy('prioridade')
    setMessage({
      status: 'info',
      title: 'Cenário de starvation carregado',
      text: 'Seis tarefas: as mais prioritárias são longas e chegam antes. Execute a simulação com Prioridade e observe quanto tempo o Backup (prioridade 1) espera.',
    })
  }

  const run = () => {
    if (running) return
    if (procs.length < 2) {
      setMessage({ status: 'info', text: 'Adicione pelo menos 2 tarefas para comparar o atendimento.' })
      return
    }

    clearTimer()
    const simulation = runPolicy(procs, policy)
    setResult(simulation)
    setRevealed(0)
    setRunning(true)
    setMessage(null)

    const firstRun = !awarded.includes(policy)
    if (firstRun) {
      setAwarded((current) => [...current, policy])
      setScore((value) => value + 5)
    }

    const step = Math.max(0.5, simulation.total / 40)
    let value = 0
    timer.current = window.setInterval(() => {
      value += step
      if (value >= simulation.total) {
        clearTimer()
        setRevealed(simulation.total)
        setRunning(false)
        setMessage({
          status: 'info',
          title: 'Simulação concluída',
          text: `Política ${policyLabel(policy)}: espera média de ${fmt(simulation.esperaMedia)} unidades e término no tempo ${simulation.total}.`,
        })
      } else {
        setRevealed(value)
      }
    }, 90)
  }

  const restart = () => {
    clearTimer()
    setRunning(false)
    setProcs([])
    setPolicy('fifo')
    setResult(null)
    setRevealed(0)
    setMessage(null)
    setScore(0)
    setAwarded([])
    setAnswers({ q1: null, q2: null })
    setQFeedback({})
    setNome('')
    setDuracao(3)
    setPrioridade(3)
  }

  /* ---------------- comparação e desafio ---------------- */

  const priorityFirst = useMemo(
    () => (procs.length > 0 ? orderFor(procs, 'prioridade')[0] : null),
    [procs],
  )

  const shortestInfo = useMemo(() => {
    if (procs.length === 0) return null
    const shortest = [...procs].sort((a, b) => a.duracao - b.duracao || a.ordem - b.ordem)[0]
    const starts: Record<Policy, number> = { fifo: 0, prioridade: 0, sjf: 0 }
    for (const item of ['fifo', 'prioridade', 'sjf'] as Policy[]) {
      const sim = runPolicy(procs, item)
      starts[item] = sim.stats.find((stat) => stat.proc.id === shortest.id)?.inicio ?? 0
    }
    const minStart = Math.min(starts.fifo, starts.prioridade, starts.sjf)
    const winners = (['fifo', 'prioridade', 'sjf'] as Policy[]).filter((item) => starts[item] === minStart)
    return {
      shortest,
      starts,
      minStart,
      answer: winners.length > 1 ? 'Empate' : policyLabel(winners[0]),
    }
  }, [procs])

  const comparison = useMemo(() => {
    if (procs.length < 2) return null
    const fifo = runPolicy(procs, 'fifo')
    const prio = runPolicy(procs, 'prioridade')
    const maxWait = (sim: SimResult) => Math.max(...sim.stats.map((stat) => stat.espera))
    const shortStart = (sim: SimResult) =>
      shortestInfo ? sim.stats.find((stat) => stat.proc.id === shortestInfo.shortest.id)?.inicio ?? 0 : 0
    return { fifo, prio, fifoMax: maxWait(fifo), prioMax: maxWait(prio), fifoShort: shortStart(fifo), prioShort: shortStart(prio) }
  }, [procs, shortestInfo])

  const starving = useMemo(() => {
    if (!result || result.policy !== 'prioridade') return []
    return result.stats.filter((stat) => stat.proc.prioridade <= 2 && stat.espera > STARVATION_LIMIT)
  }, [result])

  const challengeUnlocked = procs.length >= 4

  const answerQ1 = (proc: Proc) => {
    if (!priorityFirst) return
    const ok = proc.id === priorityFirst.id
    setAnswers((current) => ({ ...current, q1: proc.id }))
    setQFeedback((current) => ({
      ...current,
      q1: {
        status: ok ? 'correct' : 'wrong',
        text: ok
          ? `${proc.nome} tem prioridade ${proc.prioridade} e foi a primeira a receber a CPU. Em empate de prioridade, vale a ordem de chegada.`
          : `Na política Prioridade, a fila é ordenada por prioridade (5 primeiro). A primeira tarefa é ${priorityFirst.nome}, com prioridade ${priorityFirst.prioridade}.`,
      },
    }))
    if (ok && !awarded.includes('q1')) {
      setAwarded((current) => [...current, 'q1'])
      setScore((value) => value + 10)
    }
  }

  const answerQ2 = (choice: string) => {
    if (!shortestInfo) return
    const ok = choice === shortestInfo.answer
    setAnswers((current) => ({ ...current, q2: choice }))
    setQFeedback((current) => ({
      ...current,
      q2: {
        status: ok ? 'correct' : 'wrong',
        text: ok
          ? `Isso mesmo: ${shortestInfo.shortest.nome} (${shortestInfo.shortest.duracao} un.) começa no tempo ${fmt(shortestInfo.minStart)} em ${shortestInfo.answer === 'Empate' ? 'mais de uma política (empate)' : shortestInfo.answer}. FIFO: ${fmt(shortestInfo.starts.fifo)} · Prioridade: ${fmt(shortestInfo.starts.prioridade)} · SJF: ${fmt(shortestInfo.starts.sjf)}.`
          : `Olhe os inícios da tarefa mais curta (${shortestInfo.shortest.nome}): FIFO ${fmt(shortestInfo.starts.fifo)} · Prioridade ${fmt(shortestInfo.starts.prioridade)} · SJF ${fmt(shortestInfo.starts.sjf)}. A menor espera aparece em ${shortestInfo.answer}.`,
      },
    }))
    if (ok && !awarded.includes('q2')) {
      setAwarded((current) => [...current, 'q2'])
      setScore((value) => value + 10)
    }
  }

  const solvedQuestions = (answers.q1 && qFeedback.q1?.status === 'correct' ? 1 : 0) + (answers.q2 && qFeedback.q2?.status === 'correct' ? 1 : 0)

  return (
    <Layout>
      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <div>
          <span className="chip bg-brand-100 text-brand-700">Bloco E · Sistemas Operacionais</span>
          <h2 className="mt-2 text-2xl font-black text-slate-900 sm:text-3xl">{ovaConfig.tituloCurto}</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">{ovaConfig.subtitulo}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ScorePill score={score} total={35} />
          <RestartButton onClick={restart} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        {/* ----------------------------- tarefas ----------------------------- */}
        <Card className="min-w-0">
          <SectionTitle
            icon={<Users size={18} />}
            title="Balcão de atendimento"
            hint={`${procs.length}/${MAX_TASKS} tarefas na fila — todas chegam no tempo 0`}
          />

          <div className="space-y-2">
            {procs.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center">
                <Cpu size={26} className="mx-auto text-slate-400" aria-hidden="true" />
                <p className="mt-2 text-sm font-bold text-slate-600">Nenhuma tarefa na fila.</p>
                <p className="mt-1 text-xs text-slate-500">
                  Adicione tarefas abaixo ou carregue o cenário de exemplo.
                </p>
              </div>
            ) : (
              procs.map((proc) => {
                const color = COLORS[proc.cor % COLORS.length]
                return (
                  <div
                    key={proc.id}
                    className={`flex items-center gap-2 rounded-xl border bg-white p-2 ring-1 ring-inset ${color.ring}`}
                  >
                    <span
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-lg font-mono text-[11px] font-black text-white"
                      style={{ backgroundColor: color.hex }}
                      aria-hidden="true"
                    >
                      {proc.duracao}u
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-extrabold text-slate-900">{proc.nome}</p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`chip px-2 py-0.5 text-[10px] ${PRIORITY_CHIP[proc.prioridade]}`}>
                          <Star size={10} aria-hidden="true" /> P{proc.prioridade} · {PRIORITY_LABEL[proc.prioridade]}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-500">chegou na posição {proc.ordem}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeTask(proc.id)}
                      aria-label={`Remover tarefa ${proc.nome}`}
                      className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </div>
                )
              })
            )}
          </div>

          <div className="mt-4 rounded-xl bg-slate-50 p-3">
            <p className="mb-2 text-xs font-black uppercase tracking-wide text-slate-500">Nova tarefa</p>
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_84px_110px]">
              <label className="block">
                <span className="text-[10px] font-bold uppercase text-slate-500">Nome</span>
                <input
                  type="text"
                  value={nome}
                  maxLength={18}
                  onChange={(event) => setNome(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      addTask({ nome, duracao, prioridade })
                      setNome('')
                    }
                  }}
                  placeholder="Ex.: Navegador"
                  className="mt-0.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm font-semibold text-slate-800 placeholder:text-slate-400"
                  aria-label="Nome da tarefa"
                />
              </label>
              <label className="block">
                <span className="text-[10px] font-bold uppercase text-slate-500">Duração</span>
                <select
                  value={duracao}
                  onChange={(event) => setDuracao(Number(event.target.value))}
                  className="mt-0.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm font-semibold text-slate-800"
                  aria-label="Duração da tarefa em unidades"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((value) => (
                    <option key={value} value={value}>
                      {value} un.
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[10px] font-bold uppercase text-slate-500">Prioridade</span>
                <select
                  value={prioridade}
                  onChange={(event) => setPrioridade(Number(event.target.value))}
                  className="mt-0.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm font-semibold text-slate-800"
                  aria-label="Prioridade da tarefa (5 é a mais alta)"
                >
                  {[5, 4, 3, 2, 1].map((value) => (
                    <option key={value} value={value}>
                      {value} · {PRIORITY_LABEL[value]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <PrimaryButton
                type="button"
                onClick={() => {
                  addTask({ nome, duracao, prioridade })
                  setNome('')
                }}
                aria-label="Adicionar tarefa à fila"
              >
                <Plus size={16} aria-hidden="true" /> Adicionar
              </PrimaryButton>
              <GhostButton type="button" onClick={loadExample} aria-label="Carregar cenário de exemplo com 4 tarefas">
                <Sparkles size={16} aria-hidden="true" /> Cenário de exemplo
              </GhostButton>
              <GhostButton
                type="button"
                onClick={loadStarvation}
                aria-label="Carregar cenário com risco de starvation"
              >
                <TriangleAlert size={16} aria-hidden="true" /> Cenário com starvation
              </GhostButton>
            </div>
          </div>

          <div className="mt-3">
            <p className="mb-1.5 text-xs font-black uppercase tracking-wide text-slate-500">Atalhos</p>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((preset) => (
                <button
                  key={preset.nome}
                  type="button"
                  onClick={() => addTask(preset)}
                  aria-label={`Adicionar tarefa pronta ${preset.nome}, duração ${preset.duracao}, prioridade ${preset.prioridade}`}
                  className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 transition hover:border-brand-300 hover:bg-brand-50"
                >
                  {preset.nome}
                  <span className="ml-1 font-mono text-[10px] text-slate-400">
                    {preset.duracao}u · P{preset.prioridade}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {procs.length > 0 ? (
            <div className="mt-4">
              <Progress value={Math.min(procs.length, 4)} max={4} label="Tarefas para liberar o desafio" />
            </div>
          ) : null}
        </Card>

        {/* ----------------------------- simulação ----------------------------- */}
        <Card className="min-w-0">
          <SectionTitle
            icon={<ChartBar size={18} />}
            title="Política de escalonamento"
            hint="Escolha quem o sistema operacional atende primeiro"
          />

          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Política de escalonamento">
            {POLICY_META.map((item) => {
              const Icon = item.icon
              const active = policy === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={`Política ${item.nome}: ${item.desc}`}
                  onClick={() => setPolicy(item.id)}
                  className={`min-h-[84px] rounded-xl border-2 p-2.5 text-left transition active:scale-[0.99] ${
                    active ? item.active : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-sm font-black">
                    <Icon size={15} aria-hidden="true" /> {item.nome}
                  </span>
                  <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-wide opacity-70">{item.sigla}</span>
                  <span className="mt-1 block text-[11px] font-semibold leading-snug opacity-90">{item.desc}</span>
                </button>
              )
            })}
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <PrimaryButton type="button" onClick={run} disabled={running} aria-label="Executar simulação">
              <Play size={16} aria-hidden="true" /> {running ? 'Executando…' : 'Executar simulação'}
            </PrimaryButton>
            <GhostButton
              type="button"
              onClick={() => {
                clearTimer()
                setRunning(false)
                setResult(null)
                setRevealed(0)
                setMessage(null)
              }}
              aria-label="Limpar resultado da simulação"
            >
              Limpar resultado
            </GhostButton>
          </div>

          <div className="mt-4">
            <p className="mb-1 flex items-center justify-between text-xs font-black uppercase tracking-wide text-slate-500">
              <span>Linha do tempo</span>
              {result ? <span className="font-mono text-[11px] text-slate-600">t = {fmt(revealed)}</span> : null}
            </p>
            {result ? (
              <Gantt blocks={toBlocks(result)} total={result.total} revealed={revealed} label={`Linha do tempo com ${policyLabel(result.policy)}`} />
            ) : (
              <div className="grid h-24 place-items-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 px-3 text-center">
                <p className="text-xs font-semibold text-slate-500">
                  A linha do tempo aparece aqui depois de executar a simulação.
                </p>
              </div>
            )}
          </div>

          {result ? (
            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <StatBox label="Espera média" value={fmt(result.esperaMedia)} />
                <StatBox label="Resposta média" value={fmt(result.respostaMedia)} tone="good" />
                <StatBox label="Término" value={`${result.total} un.`} tone="warn" />
                <StatBox label="Tarefas" value={result.stats.length} />
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[380px] text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-2 py-1.5 font-black">Tarefa</th>
                      <th className="px-2 py-1.5 font-black">Início</th>
                      <th className="px-2 py-1.5 font-black">Fim</th>
                      <th className="px-2 py-1.5 font-black">Espera</th>
                      <th className="px-2 py-1.5 font-black">Resposta</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.stats.map((stat) => (
                      <tr key={stat.proc.id}>
                        <td className="px-2 py-1.5 font-bold text-slate-800">
                          <span
                            className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle"
                            style={{ backgroundColor: COLORS[stat.proc.cor % COLORS.length].hex }}
                            aria-hidden="true"
                          />
                          {stat.proc.nome}
                        </td>
                        <td className="px-2 py-1.5 font-mono text-slate-600">{fmt(stat.inicio)}</td>
                        <td className="px-2 py-1.5 font-mono text-slate-600">{fmt(stat.fim)}</td>
                        <td className="px-2 py-1.5 font-mono font-bold text-slate-800">{fmt(stat.espera)}</td>
                        <td className="px-2 py-1.5 font-mono text-slate-600">{fmt(stat.resposta)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="text-[11px] font-semibold text-slate-500">
                Todas as tarefas chegam juntas no tempo 0 e não há interrupção, por isso espera e resposta têm o mesmo
                valor neste modelo: o tempo até a tarefa começar.
              </p>

              <Feedback status="info" title={`Leitura da simulação (${policyLabel(result.policy)})`}>
                {interpret(result)}
              </Feedback>

              {starving.length > 0 ? (
                <Feedback status="wrong" title="Alerta de starvation">
                  {starving.map((stat) => stat.proc.nome).join(', ')} tem prioridade baixa e esperou mais de{' '}
                  {STARVATION_LIMIT} unidades. Com Prioridade, tarefas pouco importantes podem nunca ser atendidas
                  enquanto chegam tarefas mais prioritárias — é o risco de <strong>inanição (starvation)</strong>. Uma
                  solução clássica é o <em>aging</em>: aumentar a prioridade de quem espera muito.
                </Feedback>
              ) : null}

              {result.policy === 'prioridade' && starving.length === 0 ? (
                <Hint>
                  Neste cenário nenhuma tarefa de prioridade baixa passou de {STARVATION_LIMIT} unidades de espera. Ainda
                  assim, repare que a tarefa mais longa e menos prioritária fica sempre no fim da fila.
                </Hint>
              ) : null}
            </div>
          ) : null}

          {message ? (
            <div className="mt-3">
              <Feedback status={message.status} title={message.title}>
                {message.text}
              </Feedback>
            </div>
          ) : null}
        </Card>
      </div>

      {/* ----------------------------- comparação ----------------------------- */}
      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <Card className="min-w-0">
          <SectionTitle
            icon={<Scale size={18} />}
            title="FIFO x Prioridade, lado a lado"
            hint="As mesmas tarefas, duas ordens de atendimento"
          />

          {!comparison ? (
            <Hint>Adicione pelo menos 2 tarefas para ver a comparação automática entre FIFO e Prioridade.</Hint>
          ) : (
            <div className="space-y-3">
              <div>
                <p className="mb-1 flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-brand-700">
                  <ListOrdered size={13} aria-hidden="true" /> FIFO · espera média {fmt(comparison.fifo.esperaMedia)}
                </p>
                <Gantt
                  blocks={toBlocks(comparison.fifo)}
                  total={comparison.fifo.total}
                  revealed={comparison.fifo.total}
                  compact
                  label="Linha do tempo FIFO"
                />
              </div>
              <div>
                <p className="mb-1 flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-rose-700">
                  <Star size={13} aria-hidden="true" /> Prioridade · espera média {fmt(comparison.prio.esperaMedia)}
                </p>
                <Gantt
                  blocks={toBlocks(comparison.prio)}
                  total={comparison.prio.total}
                  revealed={comparison.prio.total}
                  compact
                  label="Linha do tempo por prioridade"
                />
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[420px] text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-2 py-1.5 font-black">Métrica</th>
                      <th className="px-2 py-1.5 font-black">FIFO</th>
                      <th className="px-2 py-1.5 font-black">Prioridade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="px-2 py-1.5 font-bold text-slate-700">Espera média</td>
                      <td className={`px-2 py-1.5 font-mono ${comparison.fifo.esperaMedia <= comparison.prio.esperaMedia ? 'font-black text-emerald-700' : 'text-slate-600'}`}>
                        {fmt(comparison.fifo.esperaMedia)}
                      </td>
                      <td className={`px-2 py-1.5 font-mono ${comparison.prio.esperaMedia <= comparison.fifo.esperaMedia ? 'font-black text-emerald-700' : 'text-slate-600'}`}>
                        {fmt(comparison.prio.esperaMedia)}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-2 py-1.5 font-bold text-slate-700">Maior espera</td>
                      <td className={`px-2 py-1.5 font-mono ${comparison.fifoMax <= comparison.prioMax ? 'font-black text-emerald-700' : 'text-slate-600'}`}>
                        {fmt(comparison.fifoMax)}
                      </td>
                      <td className={`px-2 py-1.5 font-mono ${comparison.prioMax <= comparison.fifoMax ? 'font-black text-emerald-700' : 'text-slate-600'}`}>
                        {fmt(comparison.prioMax)}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-2 py-1.5 font-bold text-slate-700">
                        Tarefa mais curta começa em
                      </td>
                      <td className={`px-2 py-1.5 font-mono ${comparison.fifoShort <= comparison.prioShort ? 'font-black text-emerald-700' : 'text-slate-600'}`}>
                        {fmt(comparison.fifoShort)}
                      </td>
                      <td className={`px-2 py-1.5 font-mono ${comparison.prioShort <= comparison.fifoShort ? 'font-black text-emerald-700' : 'text-slate-600'}`}>
                        {fmt(comparison.prioShort)}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-2 py-1.5 font-bold text-slate-700">Término total</td>
                      <td className="px-2 py-1.5 font-mono text-slate-600">{comparison.fifo.total}</td>
                      <td className="px-2 py-1.5 font-mono text-slate-600">{comparison.prio.total}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <p className="rounded-xl bg-brand-50 px-3 py-2 text-[11px] font-semibold leading-relaxed text-brand-900">
                <strong>Leitura:</strong> o tempo total para limpar a fila é o mesmo nas duas políticas (soma das
                durações). O que muda é <em>quem espera</em>: FIFO privilegia a ordem de chegada; Prioridade reduz a
                espera de quem tem prioridade alta, mas pode deixar tarefas de prioridade baixa (como Backup) esperando
                muito.
              </p>
            </div>
          )}
        </Card>

        {/* ----------------------------- desafio ----------------------------- */}
        <Card className="min-w-0">
          <SectionTitle
            icon={<Trophy size={18} />}
            title="Desafio de comparação"
            hint="Crie um cenário com 4 tarefas e responda às duas perguntas"
          />

          {!challengeUnlocked ? (
            <div className="rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center">
              <Hourglass size={26} className="mx-auto text-slate-400" aria-hidden="true" />
              <p className="mt-2 text-sm font-bold text-slate-600">
                Faltam {4 - procs.length} tarefa(s) para liberar o desafio.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Use os atalhos ou o cenário de exemplo para montar sua fila.
              </p>
              <div className="mt-3 flex justify-center">
                <GhostButton type="button" onClick={loadExample} aria-label="Carregar cenário de exemplo">
                  <Sparkles size={16} aria-hidden="true" /> Carregar 4 tarefas
                </GhostButton>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <p className="text-sm font-semibold text-slate-800">
                  1. No seu cenário, qual tarefa começa primeiro na política <strong>Prioridade</strong>?
                </p>
                <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  {procs.map((proc) => {
                    const chosen = answers.q1 === proc.id
                    const correct = chosen && proc.id === priorityFirst?.id
                    const wrong = chosen && proc.id !== priorityFirst?.id
                    return (
                      <button
                        key={`q1-${proc.id}`}
                        type="button"
                        onClick={() => answerQ1(proc)}
                        aria-label={`Responder que ${proc.nome} começa primeiro`}
                        className={`flex min-h-[40px] items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-xs font-bold transition ${
                          correct
                            ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                            : wrong
                              ? 'border-rose-300 bg-rose-50 text-rose-900'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-brand-300 hover:bg-brand-50'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: COLORS[proc.cor % COLORS.length].hex }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{proc.nome}</span>
                        <span className="ml-auto font-mono text-[10px] text-slate-500">P{proc.prioridade}</span>
                      </button>
                    )
                  })}
                </div>
                {qFeedback.q1 ? (
                  <div className="mt-2">
                    <Feedback status={qFeedback.q1.status}>{qFeedback.q1.text}</Feedback>
                  </div>
                ) : null}
              </div>

              <div>
                <p className="text-sm font-semibold text-slate-800">
                  2. Qual política atende mais rápido a tarefa mais curta (
                  <strong>{shortestInfo?.shortest.nome}</strong>, {shortestInfo?.shortest.duracao} un.)?
                </p>
                <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {['FIFO', 'Prioridade', 'SJF', 'Empate'].map((option) => {
                    const chosen = answers.q2 === option
                    const correct = chosen && shortestInfo?.answer === option
                    const wrong = chosen && shortestInfo?.answer !== option
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => answerQ2(option)}
                        aria-label={`Responder ${option}`}
                        className={`min-h-[44px] rounded-lg border px-2 py-2 text-xs font-black transition ${
                          correct
                            ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                            : wrong
                              ? 'border-rose-300 bg-rose-50 text-rose-900'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-brand-300 hover:bg-brand-50'
                        }`}
                      >
                        {option}
                      </button>
                    )
                  })}
                </div>
                {qFeedback.q2 ? (
                  <div className="mt-2">
                    <Feedback status={qFeedback.q2.status}>{qFeedback.q2.text}</Feedback>
                  </div>
                ) : null}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <StatBox label="Início FIFO" value={shortestInfo ? fmt(shortestInfo.starts.fifo) : '—'} />
                <StatBox label="Início Prioridade" value={shortestInfo ? fmt(shortestInfo.starts.prioridade) : '—'} />
              </div>

              <Progress value={solvedQuestions} max={2} label="Perguntas respondidas corretamente" />

              {solvedQuestions === 2 ? (
                <Feedback status="correct" title="Desafio completo">
                  Você comparou as políticas no seu próprio cenário. Repare que o tempo total é igual, mas a
                  distribuição da espera muda bastante — e que políticas por prioridade podem causar starvation.
                </Feedback>
              ) : (
                <Hint>
                  Mude a política selecionada e execute novamente para ver como a mesma fila é reorganizada. O desafio
                  considera sempre o cenário atual.
                </Hint>
              )}

              <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500">
                <Clock size={13} aria-hidden="true" /> Perguntas recalculadas quando você altera as tarefas.
              </div>
            </div>
          )}

          {awarded.includes('fifo') && awarded.includes('prioridade') && awarded.includes('sjf') ? (
            <div className="mt-3">
              <Feedback status="correct" title="Três políticas exploradas">
                Você executou FIFO, Prioridade e SJF. Compare: qual delas trata melhor tarefas curtas? Qual delas arrisca
                deixar alguém esperando para sempre?
              </Feedback>
            </div>
          ) : null}
        </Card>
      </div>

      <div className="mt-4">
        <Card>
          <SectionTitle
            icon={<TriangleAlert size={18} />}
            title="Fique de olho na inanição"
            hint="Starvation acontece quando uma tarefa nunca chega a ser atendida"
          />
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="flex items-center gap-1.5 text-xs font-black text-slate-800">
                <ListOrdered size={14} aria-hidden="true" /> FIFO
              </p>
              <p className="mt-1 text-[11px] font-semibold text-slate-600">
                Justo na ordem de chegada, mas uma tarefa longa na frente atrasa todo mundo.
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="flex items-center gap-1.5 text-xs font-black text-slate-800">
                <Star size={14} aria-hidden="true" /> Prioridade
              </p>
              <p className="mt-1 text-[11px] font-semibold text-slate-600">
                Atende primeiro o mais importante. Se tarefas de prioridade baixa esperarem mais de{' '}
                {STARVATION_LIMIT} unidades, aparece o alerta de starvation.
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="flex items-center gap-1.5 text-xs font-black text-slate-800">
                <Timer size={14} aria-hidden="true" /> SJF
              </p>
              <p className="mt-1 text-[11px] font-semibold text-slate-600">
                Minimiza a espera média das tarefas curtas, mas tarefas longas podem envelhecer na fila.
              </p>
            </div>
          </div>
        </Card>
      </div>
    </Layout>
  )
}
