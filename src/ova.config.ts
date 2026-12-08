export type OvaConfig = {
  numero: number
  slug: string
  titulo: string
  tituloCurto: string
  subtitulo: string
  disciplina: string
  disciplinasVinculadas: string[]
  descricao: string
  objetivos: string[]
  publico: string
  categoria: string
  autor: {
    nome: string
    cargo: string
    instituicao: string
    campus: string
  }
  ano: number
  licencaConteudo: string
  licencaCodigo: string
  repoUrl: string
}

export const ovaConfig: OvaConfig = {
  numero: 22,
  slug: "ova-22-escalonamento-filas",
  titulo: "Simulador Lúdico de Escalonamento (FIFO vs. Prioridade)",
  tituloCurto: "Escalonamento de Filas",
  subtitulo: "Compare a fila por ordem de chegada com a fila por prioridade.",
  disciplina: "Sistemas Operacionais",
  disciplinasVinculadas: ["Sistemas Operacionais", "Arquitetura de Computadores"],
  descricao:
    "Analogia visual de uma fila de atendimento que compara a execução por ordem de chegada (FIFO) com prioridade e tempo curto, evidenciando o risco de bloqueio de tarefas rápidas.",
  objetivos: [
    "Compreender o conceito de escalonamento de processos.",
    "Comparar políticas FIFO e por prioridade.",
    "Reconhecer o problema de starvation.",
    "Relacionar o tempo de resposta à experiência do usuário.",
  ],
  publico: 'Estudantes de 14 a 17 anos (Ensino Médio Técnico)',
  categoria: 'Produção Didático-Tecnológica / Objeto Virtual de Aprendizagem (OVA)',
  autor: {
    nome: "Douglas Barbosa Sousa",
    cargo: "Docente EBTT",
    instituicao: "Instituto Federal do Paraná (IFPR)",
    campus: "Campus Assis Chateaubriand",
  },
  ano: 2026,
  licencaConteudo: 'Creative Commons CC BY-NC-SA 4.0',
  licencaCodigo: 'MIT',
  repoUrl: "https://github.com/douglasou-prof/ova-22-escalonamento-filas",
}
