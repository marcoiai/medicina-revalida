import React, { useEffect, useMemo, useRef, useState } from "react";
import "materialize-css/dist/css/materialize.min.css";

type AlternativeLetter = "A" | "B" | "C" | "D" | "E";
type QuestionType = "multiple_choice" | "discursive";
type QuestionPhase = "first" | "second" | "all";
type QuestionFormatFilter = "all" | "multiple_choice" | "discursive";
type SimuladoReviewMode = "treino" | "prova";
type StudyCategory = "revalida" | "estudo_geral";
type AdminCommentFilterView = "all" | "ai" | "not_ai";
type CategoryPlan = {
  code: string;
  category: StudyCategory;
  name: string;
  price_cents: number;
  monthly_question_limit: number;
  monthly_simulation_limit?: number | null;
  description: string;
  activated_at?: string | null;
};

type UserCurrentPlansByCategory = Partial<Record<StudyCategory, CategoryPlan | null>>;
type CommentSource = "official" | "ai";
type CommentFilterSource = CommentSource | "not_ai";

type Question = {
  id: number;
  area: string;
  tema: string;
  dificuldade: string;
  question_type?: QuestionType;
  study_category?: StudyCategory;
  enunciado: string;
  alternativas: Record<AlternativeLetter, string>;
  gabarito: AlternativeLetter;
  comentario: string;
  comment_source?: CommentSource | null;
  comment_generated_by_ai?: boolean;
  official_answer?: string | null;
};

type DashboardUser = {
  id: string;
  email: string;
  name: string;
  avatar_url?: string;
  is_admin: boolean;
  is_active?: boolean;
  question_text_size?: number;
  monthly_question_limit?: number;
  ai_enabled?: boolean;
  current_plans_by_category?: UserCurrentPlansByCategory | null;
  current_plan_code?: string | null;
  current_plan_name?: string | null;
  current_plan_price_cents?: number;
  plan_activated_at?: string | null;
};

type SystemUser = {
  id: string;
  email: string;
  name: string;
  avatar_url?: string;
  is_admin: boolean;
  is_active: boolean;
  email_verified_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  simulations_count: number;
  monthly_question_limit: number;
  current_plans_by_category?: UserCurrentPlansByCategory | null;
  current_plan_code?: string | null;
  current_plan_name?: string | null;
  current_plan_price_cents?: number;
  plan_activated_at?: string | null;
};

type BillingPlan = {
  code: string;
  name: string;
  category?: StudyCategory;
  price_cents: number;
  monthly_question_limit: number;
  monthly_simulation_limit?: number | null;
  description: string;
  is_current?: boolean;
};

type MockPaymentSession = {
  id: number;
  provider: string;
  plan_code: string;
  plan_name: string;
  amount_cents: number;
  currency: string;
  status: "pending" | "paid" | "cancelled";
  reference: string;
  paid_at?: string | null;
  cancelled_at?: string | null;
  created_at?: string | null;
  mock_qr_code?: string | null;
  plan_category?: string;
};

type MonthlyUsageCategory = {
  limit: number;
  used: number;
  remaining: number;
  enforced?: boolean;
};

type MonthlyUsageOverview = {
  period_start: string;
  categories: Partial<Record<StudyCategory, MonthlyUsageCategory>>;
};

type CardForm = {
  cardholder_name: string;
  card_number: string;
  card_expiry: string;
  card_cvv: string;
  card_cpf: string;
};

type PayPalForm = {
  name: string;
  email: string;
  phone: string;
  password: string;
};

type PagSeguroForm = {
  name: string;
  cpf_cnpj: string;
  phone: string;
};

type AreaPerformanceItem = {
  area: string;
  total: number;
  answered: number;
  correct: number;
  accuracy: number;
};

type AdminFormState = {
  area: string;
  tema: string;
  dificuldade: string;
  enunciado: string;
  A: string;
  B: string;
  C: string;
  D: string;
  E: string;
  gabarito: string;
  comentario: string;
};

type NavItem = {
  key: string;
  label: string;
  icon: string;
  adminOnly?: boolean;
};

type SimulationStatus = "completed" | "stopped" | "expired";
type ThemeMode = "light" | "dark";

type SimulationRecord = {
  id: string;
  user_id?: string;
  title: string;
  area: string;
  status: SimulationStatus;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  elapsed_seconds: number;
  total_questions: number;
  answered_questions: number;
  correct_questions: number;
  accuracy: number;
};

const INITIAL_QUESTIONS: Question[] = [
  {
    id: 1,
    area: "Clínica Médica",
    tema: "Diabetes",
    dificuldade: "Média",
    enunciado:
      "Homem de 58 anos, diabético tipo 2, chega à UBS com HbA1c de 9,2% apesar de metformina em dose máxima. Tem doença cardiovascular aterosclerótica estabelecida. Qual classe medicamentosa deve ser priorizada pelo benefício cardiovascular?",
    alternativas: {
      A: "Sulfonilureia",
      B: "Inibidor de SGLT2 ou agonista de GLP-1 com benefício cardiovascular",
      C: "Insulina NPH obrigatoriamente",
      D: "Acarbose",
      E: "Suspender metformina e observar",
    },
    gabarito: "B",
    comentario:
      "Em paciente com diabetes tipo 2 e doença cardiovascular estabelecida, recomenda-se priorizar fármacos com benefício cardiovascular demonstrado, como inibidores de SGLT2 ou agonistas de GLP-1, conforme perfil clínico.",
  },
  {
    id: 2,
    area: "Pediatria",
    tema: "Desidratação",
    dificuldade: "Fácil",
    enunciado:
      "Criança de 2 anos com diarreia aguda, irritada, olhos fundos, sede intensa e sinal da prega que desaparece lentamente. Qual é a conduta inicial mais adequada na atenção básica?",
    alternativas: {
      A: "Antibiótico empírico para todos os casos",
      B: "Soro de reidratação oral em plano B",
      C: "Jejum absoluto por 24 horas",
      D: "Antiemético e alta sem observação",
      E: "Corticoide oral",
    },
    gabarito: "B",
    comentario:
      "Os sinais descritos sugerem alguma desidratação. A conduta é reidratação oral supervisionada, geralmente plano B, mantendo alimentação e aleitamento quando aplicável.",
  },
  {
    id: 3,
    area: "GO",
    tema: "Pré-natal",
    dificuldade: "Fácil",
    enunciado:
      "Gestante de 10 semanas comparece à primeira consulta de pré-natal. Qual exame deve ser solicitado rotineiramente nesse momento?",
    alternativas: {
      A: "Colonoscopia",
      B: "Sorologias, tipagem sanguínea, hemograma, urina tipo 1 e glicemia de jejum",
      C: "Tomografia de abdome",
      D: "Teste ergométrico",
      E: "Densitometria óssea",
    },
    gabarito: "B",
    comentario:
      "No início do pré-natal, são solicitados exames básicos para rastrear anemia, infecções, incompatibilidade Rh, alterações urinárias e diabetes, entre outros.",
  },
  {
    id: 4,
    area: "Cirurgia",
    tema: "Abdome agudo",
    dificuldade: "Fácil",
    enunciado:
      "Paciente jovem apresenta dor abdominal que iniciou em região periumbilical e migrou para fossa ilíaca direita, associada a náuseas e febre baixa. Qual diagnóstico é mais provável?",
    alternativas: {
      A: "Apendicite aguda",
      B: "Pancreatite crônica",
      C: "Diverticulite de sigmoide típica",
      D: "Colecistite alitiásica crônica",
      E: "Hepatite viral isolada",
    },
    gabarito: "A",
    comentario:
      "Dor migratória para fossa ilíaca direita, náuseas, anorexia e febre baixa compõem quadro clássico de apendicite aguda.",
  },
  {
    id: 5,
    area: "Preventiva/SUS",
    tema: "Atenção Primária",
    dificuldade: "Fácil",
    enunciado:
      "Na Estratégia Saúde da Família, qual atributo da Atenção Primária está relacionado ao acompanhamento do usuário ao longo do tempo?",
    alternativas: {
      A: "Longitudinalidade",
      B: "Terciarização",
      C: "Fragmentação",
      D: "Judicialização",
      E: "Centralização hospitalar",
    },
    gabarito: "A",
    comentario:
      "Longitudinalidade é o vínculo e acompanhamento contínuo do usuário pela equipe ao longo do tempo, elemento central da APS.",
  },
  {
    id: 6,
    area: "Clínica Médica",
    tema: "Hipertensão",
    dificuldade: "Média",
    enunciado:
      "Mulher de 64 anos, hipertensa, diabética, apresenta PA persistente de 158/96 mmHg em medidas repetidas. Já usa losartana em dose adequada. Qual associação é uma opção racional inicial?",
    alternativas: {
      A: "Associar outro bloqueador do receptor de angiotensina",
      B: "Associar diurético tiazídico ou bloqueador de canal de cálcio",
      C: "Suspender todos os anti-hipertensivos",
      D: "Usar antibiótico profilático",
      E: "Iniciar anticoagulação plena",
    },
    gabarito: "B",
    comentario:
      "Quando a monoterapia não controla a pressão, combinações frequentes incluem bloqueador do sistema renina-angiotensina com tiazídico ou bloqueador de canal de cálcio.",
  },
  {
    id: 7,
    area: "Pediatria",
    tema: "Imunização",
    dificuldade: "Média",
    enunciado:
      "Lactente de 2 meses comparece à UBS para vacinação de rotina. Qual vacina faz parte do calendário nessa idade?",
    alternativas: {
      A: "Tríplice viral",
      B: "Pentavalente",
      C: "HPV",
      D: "Febre amarela obrigatoriamente em todo território aos 2 meses",
      E: "dT adulto",
    },
    gabarito: "B",
    comentario:
      "A vacina pentavalente é uma das vacinas aplicadas no início do calendário infantil, incluindo doses aos 2 meses no calendário de rotina.",
  },
  {
    id: 8,
    area: "GO",
    tema: "Sangramento uterino",
    dificuldade: "Média",
    enunciado:
      "Mulher de 55 anos, menopausa há 4 anos, apresenta sangramento vaginal. Qual deve ser a principal preocupação diagnóstica inicial?",
    alternativas: {
      A: "Sangramento normal da menopausa",
      B: "Neoplasia endometrial ou lesão endometrial significativa",
      C: "Ovulação tardia fisiológica",
      D: "Puberdade precoce",
      E: "Dispepsia funcional",
    },
    gabarito: "B",
    comentario:
      "Sangramento pós-menopausa deve ser investigado, com atenção especial para câncer de endométrio e outras alterações endometriais.",
  },
  {
    id: 9,
    area: "Cirurgia",
    tema: "Trauma",
    dificuldade: "Média",
    enunciado:
      "Paciente vítima de trauma chega instável, com via aérea pérvia, respiração presente e sinais de choque. Segundo o atendimento inicial ao trauma, qual etapa deve ser priorizada após A e B?",
    alternativas: {
      A: "Avaliação da circulação e controle de hemorragia",
      B: "Exame dermatológico completo",
      C: "Alta após analgesia",
      D: "Colonoscopia",
      E: "Teste ergométrico",
    },
    gabarito: "A",
    comentario:
      "No ABCDE do trauma, após via aérea e respiração, avalia-se circulação, perfusão e controle de hemorragias potencialmente fatais.",
  },
  {
    id: 10,
    area: "Preventiva/SUS",
    tema: "Vigilância epidemiológica",
    dificuldade: "Média",
    enunciado:
      "Caso suspeito de doença de notificação compulsória é identificado em uma UBS. Qual é a conduta correta?",
    alternativas: {
      A: "Notificar apenas após confirmação laboratorial final",
      B: "Notificar conforme prazo definido, mesmo na suspeita quando indicado",
      C: "Não registrar para evitar alarme social",
      D: "Encaminhar sem registro",
      E: "Aguardar 6 meses",
    },
    gabarito: "B",
    comentario:
      "Muitas doenças de notificação compulsória exigem notificação já na suspeita, respeitando os prazos definidos pelas normas vigentes.",
  },
];

const STORAGE_KEY = "revalida_material_dashboard_v1";
const SIMULADO_BASELINE_STORAGE_KEY = "revalida_simulado_baseline_v1";
const SIMULATION_HISTORY_STORAGE_PREFIX = "revalida_simulations_v1";
const ADMIN_MENU_SESSION_KEY = "revalida_hide_admin_menu_session_v1";
const DEFAULT_SIMULADO_DURATION_MINUTES = 30;
const MIN_SIMULADO_DURATION_MINUTES = 1;
const MAX_SIMULADO_DURATION_MINUTES = 120;
const DEFAULT_SIMULADO_QUESTION_COUNT = 15;
const MIN_SIMULADO_QUESTION_COUNT = 1;
const DEFAULT_QUESTION_TEXT_SIZE = 22;
const MIN_QUESTION_TEXT_SIZE = 18;
const MAX_QUESTION_TEXT_SIZE = 28;
const QUESTION_TEXT_SIZE_STEP = 2;
const QUESTIONS_PAGE_SIZE = 2000;
const MAX_MONTHLY_QUESTION_LIMIT = 10000;
const DEFAULT_MONTHLY_QUESTION_LIMIT = 5000;
const QUESTION_ORDER_SEED_KEY = "revalida_question_order_seed_v1";
const DEFAULT_STUDY_CATEGORY: StudyCategory = "revalida";
const DEFAULT_QUESTION_PHASE: QuestionPhase = "first";
const DEFAULT_SIMULADO_REVIEW_MODE: SimuladoReviewMode = "treino";
const QUESTION_PHASE_OPTIONS: Array<{ value: QuestionPhase; label: string }> = [
  { value: "first", label: "1ª fase" },
  { value: "second", label: "2ª fase" },
  { value: "all", label: "Todas" },
];
const QUESTION_FORMAT_OPTIONS: Array<{ value: QuestionFormatFilter; label: string }> = [
  { value: "all", label: "Todas" },
  { value: "multiple_choice", label: "Objetivas" },
  { value: "discursive", label: "Discursivas" },
];
const SIMULADO_REVIEW_OPTIONS: Array<{ value: SimuladoReviewMode; label: string; description: string }> = [
  { value: "treino", label: "Treino", description: "Mostra gabarito e explicação na hora." },
  { value: "prova", label: "Prova", description: "Oculta o gabarito até encerrar o simulado." },
];
const STUDY_CATEGORY_OPTIONS: Array<{ value: StudyCategory; label: string }> = [
  { value: "revalida", label: "Revalida" },
  { value: "estudo_geral", label: "Apoio geral" },
];
const configuredApiBaseRaw = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
const API_BASE_OVERRIDE_KEY = "revalida_api_base_url";

function normalizeApiBase(candidate?: string): string | null {
  if (!candidate) return null;

  const trimmed = candidate.trim().replace(/\/+$/, "");
  if (!trimmed) return null;

  if (/\/api$/i.test(trimmed)) return trimmed;

  try {
    const parsed = new URL(trimmed);
    return `${parsed.origin}/api`;
  } catch {
    return null;
  }
}

const configuredApiBase = normalizeApiBase(configuredApiBaseRaw);
// Same-origin /api is useful in local dev when Vite proxy is enabled.
const sameOriginApiBase = import.meta.env.DEV && typeof window !== "undefined" ? `${window.location.origin}/api` : null;

function getRuntimeApiBase(): string | null {
  if (typeof window === "undefined") return null;

  const search = new URLSearchParams(window.location.search);
  const fromQuery = normalizeApiBase(search.get("apiBase") ?? undefined);

  if (fromQuery) {
    window.localStorage.setItem(API_BASE_OVERRIDE_KEY, fromQuery);

    // Remove apiBase from URL after persisting it, so shared links stay clean.
    search.delete("apiBase");
    const newSearch = search.toString();
    const nextUrl = `${window.location.pathname}${newSearch ? `?${newSearch}` : ""}${window.location.hash}`;
    window.history.replaceState({}, document.title, nextUrl);

    return fromQuery;
  }

  return normalizeApiBase(window.localStorage.getItem(API_BASE_OVERRIDE_KEY) ?? undefined);
}

const runtimeApiBase = getRuntimeApiBase();
const API_BASE_CANDIDATES = Array.from(new Set([
  runtimeApiBase,
  configuredApiBase,
  sameOriginApiBase,
  "http://127.0.0.1:8001/api",
  "http://localhost:8001/api",
  "http://127.0.0.1:8000/api",
  "http://localhost:8000/api",
].filter(Boolean) as string[]));

type ApiRequestListener = (count: number) => void;

let activeApiRequestCount = 0;
const apiRequestListeners = new Set<ApiRequestListener>();

function notifyApiRequestListeners() {
  for (const listener of apiRequestListeners) {
    listener(activeApiRequestCount);
  }
}

function subscribeApiRequestCount(listener: ApiRequestListener) {
  apiRequestListeners.add(listener);
  listener(activeApiRequestCount);
  return () => {
    apiRequestListeners.delete(listener);
  };
}

function shouldTryNextApiBase(response: Response): boolean {
  const contentType = (response.headers.get("content-type") || "").toLowerCase();
  const isHtml = contentType.includes("text/html");

  // API endpoints in this app are JSON-only; HTML usually means wrong target
  // (e.g. frontend server returning index.html for /api routes).
  if (isHtml) return true;

  return !response.ok;
}

async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  activeApiRequestCount += 1;
  notifyApiRequestListeners();

  try {
    let lastError: unknown;
    let lastResponse: Response | null = null;

    for (const base of API_BASE_CANDIDATES) {
      try {
        const headers = new Headers(init?.headers);
        if (!headers.has("Accept")) headers.set("Accept", "application/json");

        const response = await fetch(`${base}${path}`, { ...init, headers });
        if (shouldTryNextApiBase(response)) {
          lastResponse = response;
          continue;
        }

        return response;
      } catch (error) {
        lastError = error;
      }
    }

    if (lastResponse) return lastResponse;

    const baseHints = API_BASE_CANDIDATES.map((base) => base.replace(/\/api$/, "")).join(" | ");
    const errorText = lastError instanceof Error ? lastError.message : "Unknown network error";
    throw new Error(`Não consegui conectar à API (${baseHints}). Detalhe: ${errorText}`);
  } finally {
    activeApiRequestCount = Math.max(0, activeApiRequestCount - 1);
    notifyApiRequestListeners();
  }
}

const NAV_ITEMS: NavItem[] = [
  { key: "dashboard", label: "Dashboard", icon: "dashboard" },
  { key: "questoes", label: "Questões", icon: "quiz" },
  { key: "simulado", label: "Simulados", icon: "timer" },
  { key: "ranking", label: "Ranking", icon: "emoji_events" },
  { key: "planos", label: "Planos", icon: "credit_card" },
  { key: "admin", label: "Admin", icon: "settings", adminOnly: true },
  { key: "usuarios", label: "Usuários", icon: "group", adminOnly: true },
];

const RANKING_MOCK = [
  { nome: "Ana", acertos: 86, questoes: 100 },
  { nome: "Bruno", acertos: 78, questoes: 100 },
  { nome: "Carla", acertos: 72, questoes: 100 },
];

function Icon({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <i className={`material-icons ${className}`}>{children}</i>;
}

function StatCard({
  title,
  value,
  icon,
  helper,
}: {
  title: string;
  value: React.ReactNode;
  icon: string;
  color: string;
  helper: string;
}) {
  return (
    <div className="card stat-card">
      <div className="card-content">
        <div className="stat-card-head">
          <span className="stat-title">{title}</span>
          <div className="stat-icon">
            <Icon>{icon}</Icon>
          </div>
        </div>
        <h3>{value}</h3>
        <p>{helper}</p>
      </div>
    </div>
  );
}

function AreaBar({ item }: { item: AreaPerformanceItem }) {
  return (
    <div className="area-row">
      <div className="area-head">
        <div>
          <strong>{item.area}</strong>
          <span>{item.answered}/{item.total} respondidas · {item.correct} acertos</span>
        </div>
        <b>{item.accuracy}%</b>
      </div>
      <div className="progress material-progress">
        <div className="determinate" style={{ width: `${item.accuracy}%` }} />
      </div>
    </div>
  );
}

function RecentErrorsCarousel({
  items,
  emptyMessage,
}: {
  items: Question[];
  emptyMessage: string;
}) {
  const recentItems = useMemo(() => [...items.slice(-4)].reverse(), [items]);
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    setCurrentIndex((prev) => Math.min(prev, Math.max(recentItems.length - 1, 0)));
  }, [recentItems.length]);

  if (!recentItems.length) {
    return (
      <div className="error-list">
        <p style={{ color: "var(--muted-3)" }}>{emptyMessage}</p>
      </div>
    );
  }

  const currentItem = recentItems[currentIndex];
  const showAiBadge = hasAiGeneratedComment(currentItem);
  const commentSourceNote = getQuestionCommentSourceNote(currentItem);

  return (
    <div className="error-list">
      <div className="error-nav">
        <span className="error-nav-count">
          {currentIndex + 1} de {recentItems.length}
        </span>
        <div className="error-nav-actions">
          <button
            type="button"
            className="md-btn outline"
            onClick={() => setCurrentIndex((prev) => Math.max(prev - 1, 0))}
            disabled={currentIndex === 0}
          >
            Anterior
          </button>
          <button
            type="button"
            className="md-btn outline"
            onClick={() => setCurrentIndex((prev) => Math.min(prev + 1, recentItems.length - 1))}
            disabled={currentIndex === recentItems.length - 1}
          >
            Próximo
          </button>
        </div>
      </div>

      <div className="result-box">
        <h4>
          <Icon>cancel</Icon>
          Errado · Gabarito {currentItem.gabarito}
          {showAiBadge && <span className="mini-ia-badge">IA</span>}
        </h4>
        {commentSourceNote && <div className="comment-source-note">{commentSourceNote}</div>}
        <p>{currentItem.comentario}</p>
      </div>
    </div>
  );
}

function AppStyles() {
  return (
    <style>{`
      :root {
        --bg: #f4f6fb;
        --surface: #ffffff;
        --surface-2: #fafbff;
        --surface-3: #f5f7fb;
        --surface-4: #eef2ff;
        --surface-card: #ffffff;
        --text: #263238;
        --text-strong: #1f2937;
        --text-soft: #455a64;
        --text-body: #37474f;
        --muted: #78909c;
        --muted-2: #607d8b;
        --muted-3: #90a4ae;
        --primary: #3f51b5;
        --primary-dark: #303f9f;
        --border: #e8edf5;
        --border-strong: #c5cae9;
        --shadow-color: rgba(17, 24, 39, .06);
        --nav-hover-bg: #f5f7fb;
        --nav-active-bg: #e8eaf6;
        --success-bg: #e8f5e9;
        --success-text: #2e7d32;
        --success-border: #c8e6c9;
        --warning-bg: #fff3e0;
        --warning-text: #ef6c00;
        --warning-border: #ffe0b2;
        --danger-bg: #ffebee;
        --danger-text: #c62828;
        --danger-border: #ffcdd2;
        --info-bg: #e3f2fd;
        --info-text: #1565c0;
        --info-border: #bbdefb;
        --note-bg: #f8faff;
        --note-border: #dbe4ff;
        --note-text: #546e7a;
        --section-divider: #eef2f7;
      }
      :root[data-theme="dark"] {
        --bg: #0d141c;
        --surface: #101924;
        --surface-2: #13202c;
        --surface-3: #172432;
        --surface-4: #1c2a39;
        --surface-card: #111b26;
        --text: #d7e0ea;
        --text-strong: #f8fafc;
        --text-soft: #b4c0cc;
        --text-body: #d1dae4;
        --muted: #90a2b5;
        --muted-2: #a7b5c5;
        --muted-3: #75889d;
        --primary: #7c8cff;
        --primary-dark: #6676f6;
        --border: #233242;
        --border-strong: #34485d;
        --shadow-color: rgba(2, 6, 23, .38);
        --nav-hover-bg: #162230;
        --nav-active-bg: #22324a;
        --success-bg: #16251d;
        --success-text: #9fd5aa;
        --success-border: #2c4f3b;
        --warning-bg: #312516;
        --warning-text: #f0c186;
        --warning-border: #5f4527;
        --danger-bg: #2d181c;
        --danger-text: #f0adb4;
        --danger-border: #5c3238;
        --info-bg: #162330;
        --info-text: #9ec9ef;
        --info-border: #314a61;
        --note-bg: #152230;
        --note-border: #2b3e52;
        --note-text: #b1c0cf;
        --section-divider: #233444;
      }
      * { box-sizing: border-box; }
      body { margin: 0; background: var(--bg); color: var(--text); font-family: Roboto, Arial, sans-serif; }
      .app-shell { min-height: 100vh; background: var(--bg); }
      .login-page { min-height: 100vh; display: grid; grid-template-columns: 1.1fr 0.9fr; background: var(--surface); }
      .login-hero { position: relative; overflow: hidden; padding: 64px; background: linear-gradient(135deg, #283593, #5c6bc0); color: #fff; display: flex; flex-direction: column; justify-content: space-between; }
      .login-hero::after { content: ''; position: absolute; width: 520px; height: 520px; border-radius: 50%; background: rgba(255,255,255,.12); right: -160px; bottom: -160px; pointer-events: none; }
      .brand-row { display: flex; align-items: center; gap: 16px; position: relative; z-index: 1; }
      .brand-logo { width: 56px; height: 56px; border-radius: 18px; background: rgba(255,255,255,.16); display: grid; place-items: center; box-shadow: 0 16px 36px rgba(0,0,0,.18); }
      .brand-row h1 { font-size: 28px; margin: 0; font-weight: 900; letter-spacing: -0.04em; }
      .brand-row p { margin: 2px 0 0; opacity: .75; }
      .hero-copy { position: relative; z-index: 1; max-width: 640px; }
      .hero-copy h2 { font-size: clamp(42px, 5vw, 72px); line-height: .95; font-weight: 900; letter-spacing: -0.065em; margin: 0 0 24px; }
      .hero-copy p { font-size: 20px; line-height: 1.7; opacity: .86; max-width: 560px; }
      .hero-stats { position: relative; z-index: 1; display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; max-width: 650px; }
      .hero-stat { padding: 18px; border-radius: 18px; background: rgba(255,255,255,.12); backdrop-filter: blur(10px); }
      .hero-stat b { display: block; font-size: 28px; line-height: 1; }
      .hero-stat span { opacity: .76; font-size: 13px; }
      .login-panel { position: relative; z-index: 5; display: grid; place-items: center; padding: 48px; background: var(--surface); }
      .login-panel-inner { width: 100%; max-width: 440px; display: grid; gap: 14px; justify-items: end; }
      .login-card { position: relative; z-index: 10; width: 100%; max-width: 440px; box-shadow: none; border: 1px solid var(--border); border-radius: 28px; overflow: hidden; background: var(--surface-card); }
      .login-card .card-content { position: relative; z-index: 15; padding: 38px; }
      .login-card h3 { margin: 0 0 8px; font-size: 34px; font-weight: 900; letter-spacing: -0.045em; color: var(--text-strong); }
      .login-card .subtitle { margin: 0 0 30px; color: var(--muted); line-height: 1.6; }
      .global-loader { position: fixed; top: 0; left: 0; right: 0; z-index: 9999; pointer-events: none; }
      .global-loader-track { height: 3px; background: rgba(63,81,181,.12); overflow: hidden; }
      .global-loader-bar { height: 100%; width: 38%; background: linear-gradient(90deg, transparent, var(--primary), transparent); animation: loader-slide 1.1s ease-in-out infinite; }
      .global-loader-label { position: absolute; top: 10px; right: 16px; background: color-mix(in srgb, var(--surface) 96%, transparent); border: 1px solid var(--border); color: var(--primary); border-radius: 999px; padding: 7px 12px; display: inline-flex; align-items: center; gap: 8px; box-shadow: 0 10px 28px rgba(17,24,39,.08); font-size: 12px; font-weight: 900; }
      .mini-spinner { width: 14px; height: 14px; border-radius: 50%; border: 2px solid rgba(63,81,181,.2); border-top-color: var(--primary); animation: spin .8s linear infinite; }
      .loading-inline { display: inline-flex; align-items: center; gap: 8px; color: var(--muted); font-weight: 700; }
      .loading-block { display: inline-flex; align-items: center; gap: 10px; padding: 12px 16px; border-radius: 14px; background: var(--surface-2); border: 1px solid var(--border); color: var(--text-soft); font-weight: 800; }
      .field-label { display: block; margin: 0 0 8px; color: var(--text-soft); font-weight: 700; font-size: 13px; }
      .md-input { position: relative; z-index: 20; width: 100%; height: 54px; border: 1px solid var(--border) !important; border-radius: 14px !important; padding: 0 16px !important; outline: none !important; font-size: 15px !important; color: var(--text-strong) !important; caret-color: var(--text-strong) !important; background: var(--surface-2) !important; transition: .2s; box-shadow: none !important; pointer-events: auto; }
      .md-input:focus { border-color: var(--primary) !important; box-shadow: 0 0 0 4px rgba(63,81,181,.12) !important; background: var(--surface) !important; }
      .md-input::placeholder { color: var(--muted-3) !important; opacity: 1; }
      .md-input:-webkit-autofill,
      .md-input:-webkit-autofill:hover,
      .md-input:-webkit-autofill:focus {
        -webkit-text-fill-color: var(--text-strong) !important;
        transition: background-color 9999s ease-out 0s;
      }
      .md-btn { height: 48px; border: 0; border-radius: 14px; padding: 0 22px; display: inline-flex; align-items: center; justify-content: center; gap: 10px; font-weight: 800; text-transform: none; letter-spacing: 0; cursor: pointer; transition: .18s; }
      .md-btn.primary { background: var(--primary); color: #fff; box-shadow: 0 8px 20px rgba(63,81,181,.22); }
      .md-btn.primary:hover { background: var(--primary-dark); }
      .md-btn.outline { background: var(--surface); color: var(--text-soft); border: 1px solid var(--border); }
      .md-btn.outline:hover { background: var(--surface-3); }
      .md-btn.block { width: 100%; }
      .theme-toggle {
        border: 1px solid var(--border);
        background: var(--surface);
        color: var(--text-soft);
        min-height: 42px;
        padding: 0 14px;
        border-radius: 999px;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        font-weight: 800;
        cursor: pointer;
        transition: .18s;
      }
      .theme-toggle:hover { background: var(--surface-3); color: var(--text-strong); }
      .theme-toggle i { font-size: 18px; line-height: 1; }
      .checkout-dialog {
        border: 0;
        border-radius: 24px;
        padding: 0;
        width: min(760px, calc(100vw - 32px));
        max-width: none;
        max-height: min(90vh, 680px);
        background: transparent;
        box-shadow: 0 28px 80px rgba(15, 23, 42, 0.28);
        transform: scale(0.98) translateY(6px);
        opacity: 0;
      }
      .checkout-dialog::backdrop {
        background: rgba(15, 23, 42, 0.5);
        backdrop-filter: blur(2px);
      }
      .checkout-dialog[open] {
        animation: checkout-dialog-in 0.18s ease;
        opacity: 1;
        transform: scale(1) translateY(0);
      }
      .checkout-dialog-close {
        -webkit-appearance: none;
        appearance: none;
        border: 0;
        border-radius: 12px;
        width: 34px;
        height: 34px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 18px;
        font-weight: 900;
        background: var(--surface-3);
        color: var(--text-body);
        cursor: pointer;
      }
      .checkout-dialog-close:hover {
        background: var(--surface-2);
      }
      .checkout-dialog-close:focus-visible {
        outline: 2px solid var(--primary);
        outline-offset: 2px;
      }
      .layout { min-height: 100vh; display: grid; grid-template-columns: 232px 1fr; }
      .sidebar { background: var(--surface); border-right: 1px solid var(--border); padding: 18px 12px; position: sticky; top: 0; height: 100vh; display: flex; flex-direction: column; overflow: hidden; }
      .sidebar-brand { display: flex; align-items: center; gap: 12px; padding: 6px 4px 18px; }
      .sidebar-brand .logo { width: 48px; height: 48px; border-radius: 16px; background: var(--primary); color: #fff; display: grid; place-items: center; box-shadow: 0 12px 24px rgba(63,81,181,.28); }
      .sidebar-brand h2 { margin: 0; font-size: 23px; font-weight: 900; letter-spacing: -0.04em; }
      .sidebar-brand p { margin: 2px 0 0; color: var(--muted); font-size: 13px; }
      .nav-list { display: grid; gap: 16px; align-content: start; flex: 1 1 auto; min-height: 0; overflow-y: auto; padding-right: 4px; scrollbar-width: thin; scrollbar-color: #cfd8dc transparent; }
      .sidebar-nav-section { display: grid; gap: 6px; }
      .sidebar-section-label { padding: 0 14px; color: var(--muted-3); font-size: 11px; font-weight: 900; letter-spacing: .08em; text-transform: uppercase; }
      .nav-list::-webkit-scrollbar { width: 6px; }
      .nav-list::-webkit-scrollbar-track { background: transparent; }
      .nav-list::-webkit-scrollbar-thumb { background: #cfd8dc; border-radius: 999px; }
      button.nav-btn {
        all: unset;
        box-sizing: border-box;
        min-height: 46px;
        border-radius: 14px;
        padding: 0 14px;
        display: flex;
        align-items: center;
        gap: 12px;
        font-weight: 800;
        color: var(--muted-2);
        text-align: left;
        cursor: pointer;
        transition: .18s;
        background: transparent !important;
        box-shadow: none !important;
        -webkit-appearance: none;
        appearance: none;
        -webkit-tap-highlight-color: transparent;
      }
      button.nav-btn::before, button.nav-btn::after { content: none !important; display: none !important; }
      button.nav-btn:hover { background: var(--nav-hover-bg) !important; color: var(--text) !important; }
      button.nav-btn:focus, button.nav-btn:focus-visible { background: var(--nav-hover-bg) !important; color: var(--text) !important; outline: none; box-shadow: inset 0 0 0 1px rgba(63,81,181,.06); }
      button.nav-btn[data-current="true"] { background: var(--nav-active-bg) !important; color: var(--primary) !important; box-shadow: inset 0 0 0 1px rgba(63,81,181,.04); }
      button.nav-btn[data-current="true"]:focus, button.nav-btn[data-current="true"]:focus-visible { background: var(--nav-active-bg) !important; color: var(--primary) !important; }
      .nav-btn-icon { width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; flex: 0 0 28px; }
      .nav-btn-label { min-width: 0; flex: 1 1 auto; line-height: 1.2; }
      button.nav-btn i { font-size: 20px; line-height: 1; }
      .sidebar-user { margin-top: auto; flex-shrink: 0; display: grid; gap: 12px; padding: 16px 4px 0; border-top: 1px solid var(--border); }
      .sidebar-user-head { display: flex; align-items: center; gap: 10px; min-width: 0; }
      .sidebar-user-copy { display: grid; gap: 3px; min-width: 0; flex: 1 1 auto; }
      .sidebar-user-title-row { display: flex; align-items: center; gap: 8px; min-width: 0; flex-wrap: wrap; }
      .sidebar-avatar { width: 42px; height: 42px; border-radius: 50%; flex: 0 0 auto; object-fit: cover; }
      .sidebar-avatar-fallback { background: var(--primary); color: #fff; display: grid; place-items: center; font-size: 18px; font-weight: 900; }
      .sidebar-role-badge { display: inline-flex; align-items: center; justify-content: center; width: fit-content; min-height: 22px; padding: 0 9px; border-radius: 999px; background: var(--warning-bg); color: var(--warning-text); border: 1px solid var(--warning-border); font-size: 9px; font-weight: 900; letter-spacing: .08em; text-transform: uppercase; }
      .sidebar-user b { display: block; margin: 0; color: var(--text-strong); }
      .sidebar-user-email { display: block; color: var(--muted); font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .sidebar-preference { margin-top: 12px; padding: 10px 12px; border-radius: 16px; border: 1px solid var(--border); background: var(--surface-card); display: flex; align-items: center; justify-content: space-between; gap: 12px; }
      .sidebar-preference-copy { min-width: 0; }
      .sidebar-preference-copy strong { display: block; color: var(--text-strong); font-size: 13px; font-weight: 900; }
      .sidebar-preference-copy small { display: block; margin-top: 3px; color: var(--muted-2); font-size: 11px; line-height: 1.35; }
      .sidebar-session-toggle {
        margin-top: 4px;
        display: flex;
        align-items: flex-start;
        gap: 10px;
        color: var(--text-soft);
        cursor: pointer;
      }
      .sidebar-session-toggle input {
        margin: 2px 0 0;
        width: 16px;
        height: 16px;
        accent-color: var(--primary);
        flex: 0 0 auto;
      }
      .sidebar-session-toggle-copy {
        display: grid;
        gap: 2px;
        min-width: 0;
      }
      .sidebar-session-toggle-copy strong {
        color: var(--text-strong);
        font-size: 13px;
        font-weight: 800;
      }
      .sidebar-session-toggle-copy small {
        color: var(--muted-2);
        font-size: 11px;
        line-height: 1.35;
      }
      .mobile-admin-toggle {
        display: none;
        margin-bottom: 12px;
        padding: 10px 12px;
        border-radius: 16px;
        border: 1px solid var(--border);
        background: var(--surface-card);
      }
      .sidebar-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 12px; }
      .content { min-width: 0; padding: 12px 6px 16px; }
      .topbar { display: flex; align-items: center; justify-content: space-between; gap: 24px; margin-bottom: 26px; }
      .topbar-actions { display: flex; align-items: center; justify-content: flex-end; gap: 10px; flex-wrap: wrap; }
      .page-title h1 { margin: 0; font-size: 34px; font-weight: 900; letter-spacing: -0.05em; color: var(--text-strong); }
      .page-title p { margin: 6px 0 0; color: var(--muted); font-size: 15px; }
      .simulado-toolbar { display: flex; align-items: center; gap: 10px; }
      .simulado-badge { height: 34px; border-radius: 999px; background: var(--warning-bg); color: var(--warning-text); border: 1px solid var(--warning-border); padding: 0 12px; display: inline-flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 900; }
      .simulado-config-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
      .simulado-config-field { display: grid; gap: 10px; }
      .simulado-config-field span { color: var(--text-soft); font-size: 13px; font-weight: 800; }
      .simulado-config-field input { width: 100%; height: 50px; border-radius: 16px; border: 1px solid var(--border); background: var(--surface-card); padding: 0 16px; font-size: 18px; font-weight: 800; color: var(--text-strong); outline: none; box-sizing: border-box; }
      .simulado-config-field input:focus { border-color: var(--primary); box-shadow: 0 0 0 3px rgba(63,81,181,.08); }
      .simulado-config-field input:disabled { background: var(--surface-3); color: var(--muted-3); cursor: not-allowed; }
      .simulado-config-field small { color: var(--muted); font-size: 12px; line-height: 1.45; }
      .simulado-config-summary { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; }
      .simulado-config-pill { min-height: 38px; border-radius: 999px; background: var(--surface-4); color: var(--primary); padding: 0 14px; display: inline-flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 900; }
      .simulado-config-pill.active { background: var(--success-bg); color: var(--success-text); }
      .simulado-config-actions { display: flex; align-items: center; gap: 10px; margin-top: 18px; }
      .simulado-limit-note {
        margin-top: 12px;
        padding: 12px 14px;
        border-radius: 16px;
        border: 1px solid var(--note-border);
        background: var(--note-bg);
        color: var(--note-text);
        font-size: 13px;
        font-weight: 700;
        line-height: 1.5;
      }
      .simulado-limit-note.warning {
        border-color: var(--warning-border);
        background: var(--warning-bg);
        color: var(--warning-text);
      }
      .simulado-step-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin-top: 12px; }
      .simulado-step-card { border: 1px solid var(--border); border-radius: 18px; background: var(--surface-2); padding: 16px; }
      .simulado-step-head { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 14px; }
      .simulado-step-head p { margin: 4px 0 0; color: var(--muted-2); font-size: 13px; line-height: 1.5; }
      .simulado-step-number { width: 30px; height: 30px; border-radius: 50%; background: var(--primary); color: #fff; display: inline-flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 900; flex: 0 0 auto; }
      .mobile-nav { display: none; gap: 8px; overflow-x: auto; padding-bottom: 12px; margin-bottom: 18px; }
      .mobile-nav .nav-btn { white-space: nowrap; background: var(--surface-card); border: 1px solid var(--border); }
      .stat-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 20px; margin-bottom: 22px; }
      .card { border-radius: 22px; box-shadow: 0 8px 26px var(--shadow-color); border: 1px solid var(--border); background: var(--surface-card); }
      .card .card-content { padding: 24px; }
      .stat-card { margin: 0; }
      .stat-card .card-content { min-height: 146px; display: grid; align-content: start; gap: 10px; }
      .stat-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
      .stat-icon { width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; flex: 0 0 auto; background: var(--surface-3); color: var(--muted-2); border: 1px solid var(--border); }
      .stat-icon i { font-size: 18px; }
      .stat-title { display: block; color: var(--muted); font-size: 12px; font-weight: 900; letter-spacing: .08em; text-transform: uppercase; }
      .stat-card h3 { margin: 0; font-size: 34px; font-weight: 900; letter-spacing: -0.06em; color: var(--text-strong); }
      .stat-card p { color: var(--muted); margin: 0; font-size: 12px; }
      .dashboard-hero-card { margin-bottom: 18px; }
      .dashboard-hero { display: grid; grid-template-columns: minmax(260px, 0.72fr) minmax(520px, 1.28fr); gap: 18px; align-items: start; }
      .dashboard-eyebrow { display: inline-flex; align-items: center; min-height: 26px; padding: 0 10px; border-radius: 999px; background: var(--surface-4); color: var(--primary); font-size: 11px; font-weight: 900; letter-spacing: .08em; text-transform: uppercase; }
      .dashboard-hero-copy h2 { margin: 14px 0 8px; font-size: 30px; font-weight: 900; letter-spacing: -0.05em; color: var(--text-strong); }
      .dashboard-hero-copy p { margin: 0; color: var(--muted-2); line-height: 1.7; max-width: 520px; }
      .study-note { display: block; margin-top: 10px; color: var(--muted); font-size: 12px; font-weight: 700; line-height: 1.5; }
      .dashboard-hero-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; }
      .dashboard-primary-grid { display: grid; grid-template-columns: repeat(3, minmax(200px, 1fr)); gap: 16px; }
      .dashboard-secondary-grid { display: grid; grid-template-columns: minmax(0, 1fr) 276px; gap: 16px; align-items: start; }
      .section-title { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 22px; }
      .section-title h2 { margin: 0; font-size: 20px; font-weight: 900; letter-spacing: -0.035em; }
      .section-title p { margin: 4px 0 0; color: var(--muted); }
      .area-row { padding: 16px 0; border-bottom: 1px solid var(--section-divider); }
      .area-row:last-child { border-bottom: 0; }
      .area-head { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 10px; }
      .area-head strong { display: block; font-size: 15px; }
      .area-head span { display: block; margin-top: 2px; color: var(--muted); font-size: 13px; }
      .area-head b { color: var(--text-body); }
      .material-progress { height: 10px; border-radius: 999px; background: var(--surface-4); margin: 0; overflow: hidden; }
      .material-progress .determinate { border-radius: 999px; background: var(--primary) !important; }
      .donut-card { text-align: center; }
      .donut { width: 184px; height: 184px; margin: 10px auto 18px; border-radius: 50%; display: grid; place-items: center; }
      .donut-inner { width: 128px; height: 128px; border-radius: 50%; background: var(--surface-card); display: grid; place-items: center; box-shadow: inset 0 0 0 1px var(--border); }
      .donut-inner b { display: block; font-size: 36px; font-weight: 900; letter-spacing: -0.06em; }
      .donut-inner span { color: var(--muted); font-size: 12px; }
      .error-list { display: grid; gap: 10px; }
      .error-list .result-box { margin-top: 0; }
      .error-nav { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
      .error-nav-count { color: var(--muted); font-size: 12px; font-weight: 900; letter-spacing: .08em; text-transform: uppercase; }
      .error-nav-actions { display: flex; gap: 8px; }
      .error-nav-actions .md-btn { min-width: 110px; }
      .error-item { padding: 14px; border-radius: 16px; background: var(--surface-2); border: 1px solid var(--border); }
      .error-item b { display: block; font-size: 14px; }
      .error-item span { color: var(--muted); font-size: 12px; }
      .error-item .error-explainer { margin: 8px 0 0; color: var(--text-soft); font-size: 13px; line-height: 1.5; }
      .simulado-metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; margin-bottom: 22px; }
      .simulado-metric { border: 1px solid var(--border); border-radius: 18px; background: var(--surface-card); padding: 16px; }
      .simulado-metric span { display: block; color: var(--muted); font-size: 12px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; }
      .simulado-metric b { display: block; margin-top: 8px; font-size: 28px; font-weight: 900; letter-spacing: -0.05em; color: var(--text-strong); }
      .simulado-metric p { margin: 6px 0 0; color: var(--muted-2); font-size: 12px; }
      .simulado-history-grid { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(260px, 0.8fr); gap: 16px; align-items: start; }
      .simulado-history-list { display: grid; gap: 12px; }
      .simulado-history-item { width: 100%; text-align: left; border: 1px solid var(--border); background: var(--surface-card); border-radius: 18px; padding: 16px; display: flex; align-items: center; justify-content: space-between; gap: 16px; cursor: pointer; transition: .18s; }
      .simulado-history-item:hover { background: var(--surface-2); border-color: var(--border-strong); }
      .simulado-history-item.active { border-color: var(--primary); box-shadow: 0 0 0 3px rgba(63,81,181,.08); }
      .simulado-history-item h3 { margin: 0 0 6px; font-size: 16px; font-weight: 900; letter-spacing: -0.03em; }
      .simulado-history-item p { margin: 0; color: var(--muted); font-size: 13px; line-height: 1.45; }
      .simulado-history-main { display: grid; gap: 8px; }
      .simulado-history-side { display: grid; gap: 14px; }
      .simulado-detail { display: grid; gap: 12px; }
      .simulado-detail-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
      .simulado-detail-card { border: 1px solid var(--border); border-radius: 16px; background: var(--surface-2); padding: 14px; }
      .simulado-detail-card span { display: block; color: var(--muted); font-size: 12px; font-weight: 800; }
      .simulado-detail-card b { display: block; margin-top: 4px; font-size: 20px; font-weight: 900; letter-spacing: -0.04em; color: var(--text-strong); }
      .simulado-detail-card p { margin: 4px 0 0; color: var(--muted-2); font-size: 12px; }
      .usuarios-metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; margin-bottom: 22px; }
      .usuarios-grid { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(260px, 0.8fr); gap: 16px; align-items: start; }
      .usuarios-side { display: grid; gap: 14px; }
      .usuarios-actions { display: flex; align-items: center; gap: 12px; min-width: min(100%, 460px); justify-content: flex-end; }
      .usuarios-search { max-width: 280px; }
      .usuarios-list { display: grid; gap: 12px; }
      .usuario-item { width: 100%; text-align: left; border: 1px solid var(--border); background: var(--surface-card); border-radius: 18px; padding: 14px; display: flex; align-items: center; justify-content: space-between; gap: 16px; cursor: pointer; transition: .18s; }
      .usuario-item:hover { background: var(--surface-2); border-color: var(--border-strong); }
      .usuario-item.active { border-color: var(--primary); box-shadow: 0 0 0 3px rgba(63,81,181,.08); }
      .usuario-item-main { display: flex; align-items: center; gap: 14px; min-width: 0; }
      .usuario-item-copy { min-width: 0; }
      .usuario-item-copy h3 { margin: 0 0 4px; font-size: 16px; font-weight: 900; letter-spacing: -0.03em; }
      .usuario-item-copy p { margin: 0; color: var(--muted); font-size: 13px; line-height: 1.45; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 42vw; }
      .usuario-avatar, .usuario-profile-avatar { width: 52px; height: 52px; border-radius: 50%; object-fit: cover; flex: 0 0 auto; }
      .usuario-avatar.fallback, .usuario-profile-avatar.fallback { background: var(--primary); color: #fff; display: grid; place-items: center; font-weight: 900; font-size: 20px; }
      .usuario-item-side { display: grid; justify-items: end; gap: 8px; }
      .usuario-item-side strong { font-size: 24px; font-weight: 900; letter-spacing: -0.05em; color: var(--text-strong); }
      .usuario-detail { display: grid; gap: 12px; }
      .usuario-profile { display: flex; align-items: center; gap: 14px; padding: 4px 0 8px; }
      .usuario-profile h3 { margin: 0 0 4px; font-size: 22px; font-weight: 900; letter-spacing: -0.04em; }
      .usuario-profile p { margin: 0; color: var(--muted); }
      .usuario-badges { display: flex; flex-wrap: wrap; gap: 8px; }
      .usuario-detail-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
      .status-pill { height: 30px; border-radius: 999px; padding: 0 12px; display: inline-flex; align-items: center; font-size: 12px; font-weight: 900; letter-spacing: .03em; }
      .status-pill.green { background: var(--success-bg); color: var(--success-text); }
      .status-pill.orange { background: var(--warning-bg); color: var(--warning-text); }
      .status-pill.red { background: var(--danger-bg); color: var(--danger-text); }
      .status-pill.blue { background: var(--info-bg); color: var(--info-text); }
      .question-layout { display: grid; grid-template-columns: minmax(0, 1fr) 232px; gap: 14px; align-items: start; }
      .question-header-card { margin-bottom: 18px; }
      .question-filter-summary { display: flex; flex-wrap: wrap; gap: 10px; }
      .question-filter-chip { display: inline-flex; align-items: center; min-height: 34px; padding: 0 12px; border-radius: 999px; background: var(--surface-3); color: var(--text-soft); font-size: 12px; font-weight: 800; }
      .question-advanced-grid { display: grid; gap: 16px; margin-top: 18px; }
      .question-advanced-group { display: grid; gap: 8px; }
      .question-advanced-group strong { color: var(--text-soft); font-size: 13px; font-weight: 900; }
      .area-tabs { display: flex; gap: 10px; overflow-x: auto; padding-bottom: 12px; margin-bottom: 20px; }
      .area-tab { height: 42px; border-radius: 999px; border: 1px solid var(--border); background: var(--surface-card); color: var(--muted-2); padding: 0 18px; font-weight: 800; cursor: pointer; white-space: nowrap; }
      .area-tab.active { background: var(--primary); color: #fff; border-color: var(--primary); box-shadow: 0 8px 18px rgba(63,81,181,.18); }
      .question-meta { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 22px; }
      .chip.md-chip {
        height: 30px;
        line-height: 28px;
        border-radius: 999px;
        font-weight: 800;
        border: 1px solid var(--border);
        background: var(--surface-3);
        color: var(--text-soft);
        padding: 0 12px;
      }
      .chip.md-chip.chip-primary { background: var(--primary); color: #fff; border-color: var(--primary); }
      .chip.md-chip.chip-soft { background: var(--surface-4); color: var(--text-soft); border-color: var(--border-strong); }
      .chip.md-chip.chip-warm { background: var(--warning-bg); color: var(--warning-text); border-color: var(--warning-border); }
      .chip.md-chip.chip-success { background: var(--success-bg); color: var(--success-text); border-color: var(--success-border); }
      .chip.md-chip.chip-info { background: var(--info-bg); color: var(--info-text); border-color: var(--info-border); }
      .chip.md-chip.chip-accent {
        background: color-mix(in srgb, var(--primary) 14%, var(--surface-card));
        color: var(--primary);
        border-color: color-mix(in srgb, var(--primary) 28%, var(--border));
      }
      .question-counter { margin-left: auto; padding: 8px 14px; border-radius: 999px; background: var(--surface-3); color: var(--muted-2); font-size: 13px; font-weight: 800; }
      .question-text { font-size: 22px; line-height: 1.55; margin: 0 0 26px; font-weight: 800; letter-spacing: -0.035em; color: var(--text-strong); }
      .question-text-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0 0 14px; }
      .question-text-toolbar span { color: var(--muted); font-size: 12px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; }
      .question-text-controls { display: inline-flex; align-items: center; gap: 8px; }
      .question-text-size { min-width: 58px; text-align: center; font-size: 12px; font-weight: 900; color: var(--text-soft); background: var(--surface-3); border-radius: 999px; padding: 8px 10px; }
      .question-text-btn { width: 34px; height: 34px; border-radius: 50%; border: 1px solid var(--border); background: var(--surface-card); color: var(--text-soft); font-size: 20px; font-weight: 900; line-height: 1; cursor: pointer; display: grid; place-items: center; transition: .18s; }
      .question-text-btn:hover { background: var(--surface-3); border-color: var(--border-strong); }
      .question-text-btn:disabled { opacity: .45; cursor: not-allowed; }
      .answers { display: grid; gap: 12px; }
      .answer-btn { width: 100%; border: 1px solid var(--border); background: var(--surface-card); border-radius: 18px; min-height: 68px; display: flex; align-items: center; gap: 16px; padding: 14px 16px; text-align: left; cursor: pointer; transition: .18s; }
      .answer-btn:hover { border-color: var(--border-strong); background: var(--surface-2); }
      .answer-btn.selected { border-color: var(--primary); background: var(--surface-4); box-shadow: 0 0 0 3px rgba(63,81,181,.1); }
      .answer-btn.correct { border-color: var(--success-border); background: var(--success-bg); box-shadow: 0 0 0 3px rgba(67,160,71,.10); }
      .answer-btn.wrong { border-color: var(--danger-border); background: var(--danger-bg); box-shadow: 0 0 0 3px rgba(229,57,53,.12); }
      .answer-btn.admin-correct-hint { border-color: var(--success-border); background: color-mix(in srgb, var(--surface-card) 82%, var(--success-bg)); }
      .answer-letter { width: 40px; height: 40px; border-radius: 14px; background: var(--surface-3); color: var(--text-soft); display: grid; place-items: center; font-weight: 900; flex: 0 0 auto; }
      .answer-btn.selected .answer-letter { background: var(--primary); color: #fff; }
      .answer-btn.correct .answer-letter { background: var(--success-text); color: #fff; }
      .answer-btn.wrong .answer-letter { background: var(--danger-text); color: #fff; }
      .answer-text { flex: 1; font-size: 15px; line-height: 1.5; font-weight: 600; color: var(--text-body); }
      .answer-btn.correct .answer-text { color: var(--success-text); }
      .answer-btn.wrong .answer-text { color: var(--danger-text); }
      .admin-correct-badge { flex: 0 0 auto; align-self: center; width: 20px; height: 20px; border-radius: 999px; background: var(--success-bg); color: var(--success-text); border: 1px solid var(--success-border); display: inline-flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 900; line-height: 1; opacity: .95; }
      .question-actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 24px; padding-top: 22px; border-top: 1px solid var(--border); }
      .question-actions .right { display: flex; gap: 10px; }
      .result-box { margin-top: 22px; padding: 18px; border-radius: 18px; background: var(--surface-2); border: 1px solid var(--border); }
      .result-box.correct { background: var(--success-bg); border-color: var(--success-border); }
      .result-box.wrong { background: var(--danger-bg); border-color: var(--danger-border); }
      .result-box.discursive { background: var(--surface-3); border-color: var(--border-strong); }
      .result-box h4 { display: flex; align-items: center; gap: 10px; margin: 0 0 10px; font-size: 18px; font-weight: 900; }
      .result-answer-summary { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 10px; }
      .result-answer-chip { display: inline-flex; align-items: center; gap: 6px; min-height: 28px; padding: 0 10px; border-radius: 999px; font-size: 11px; font-weight: 900; letter-spacing: .03em; text-transform: uppercase; }
      .result-answer-chip.green { background: var(--success-bg); color: var(--success-text); border: 1px solid var(--success-border); }
      .result-answer-chip.red { background: var(--danger-bg); color: var(--danger-text); border: 1px solid var(--danger-border); }
      .question-ai-rationale { display: grid; gap: 10px; margin-top: 12px; }
      .ai-rationale-box { border: 1px solid var(--border); background: var(--surface-2); border-radius: 16px; padding: 14px 16px; }
      .ai-rationale-head { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; color: var(--text-soft); }
      .ai-rationale-box p { margin: 0; color: var(--text-body); line-height: 1.65; white-space: pre-line; }
      .result-box .mini-ia-badge { display: inline-flex; align-items: center; justify-content: center; min-width: 26px; height: 18px; padding: 0 6px; border-radius: 999px; border: 1px solid var(--border); background: var(--surface-3); color: var(--muted-2); font-size: 10px; font-weight: 900; letter-spacing: .08em; text-transform: uppercase; flex: 0 0 auto; vertical-align: middle; margin-top: 0; white-space: nowrap; }
      .result-box .comment-source-note { margin: 0 0 8px; color: var(--muted); font-size: 11px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; }
      .result-box p { margin: 0; color: var(--text-soft); line-height: 1.6; white-space: pre-line; }
      .side-summary { display: grid; gap: 16px; }
      .mini-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
      .mini-stat { background: var(--surface-2); border: 1px solid var(--border); border-radius: 16px; padding: 14px; }
      .mini-stat span { color: var(--muted); font-size: 12px; font-weight: 800; }
      .mini-stat b { display: block; margin-top: 4px; font-size: 26px; font-weight: 900; letter-spacing: -0.05em; }
      .simple-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; }
      .plan-flow-layout { display: grid; gap: 18px; grid-template-columns: 1.4fr 0.85fr; align-items: start; }
      .plan-checkout-panel { position: sticky; top: 12px; }
      .plan-card.featured { border-color: var(--border-strong); box-shadow: 0 14px 36px color-mix(in srgb, var(--primary) 16%, transparent); }
      .technical-note { border: 1px solid var(--border); border-radius: 16px; background: var(--surface-2); padding: 12px 14px; }
      .technical-note summary { cursor: pointer; color: var(--text-soft); font-weight: 800; }
      .admin-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
      .admin-form textarea { min-height: 120px; resize: vertical; padding: 14px 16px; }
      .span-2 { grid-column: span 2; }
      @media (max-width: 1100px) {
        .layout { grid-template-columns: 1fr; }
        .sidebar { display: none; }
        .mobile-nav { display: flex; }
        .mobile-admin-toggle { display: block; }
        .dashboard-hero, .dashboard-primary-grid, .dashboard-secondary-grid, .question-layout, .plan-flow-layout { grid-template-columns: 1fr; }
        .stat-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .simulado-config-grid, .simulado-step-grid, .simulado-metrics, .simulado-history-grid, .usuarios-metrics, .usuarios-grid { grid-template-columns: 1fr; }
        .plan-checkout-panel { position: static; }
      }
      @media (max-width: 700px) {
        .login-page { grid-template-columns: 1fr; }
        .login-hero { display: none; }
        .login-panel { padding: 20px; min-height: 100vh; }
        .content { padding: 10px 6px 14px; }
        .topbar { display: block; }
        .topbar-actions { margin-top: 12px; justify-content: stretch; }
        .topbar-actions .theme-toggle { width: 100%; justify-content: center; }
        .simulado-toolbar { margin-top: 12px; }
        .page-title h1 { font-size: 30px; }
        .stat-grid, .simple-grid, .simulado-metrics, .simulado-detail-grid, .usuarios-metrics, .usuario-detail-grid { grid-template-columns: 1fr; }
        .question-actions { flex-direction: column; align-items: stretch; }
        .question-actions .right { display: grid; grid-template-columns: 1fr 1fr; }
        .error-nav { align-items: stretch; flex-direction: column; }
        .error-nav-actions { display: grid; grid-template-columns: 1fr 1fr; }
        .simulado-config-actions { flex-direction: column; align-items: stretch; }
        .md-btn { width: 100%; }
        .admin-form { grid-template-columns: 1fr; }
        .span-2 { grid-column: span 1; }
        .usuarios-actions { min-width: 0; width: 100%; flex-direction: column; align-items: stretch; }
        .usuarios-search { max-width: none; width: 100%; }
        .usuario-item { align-items: flex-start; flex-direction: column; }
        .usuario-item-side { justify-items: start; }
      }
      @media (max-width: 480px) {
        .checkout-dialog {
          width: calc(100vw - 16px);
          border-radius: 18px;
          max-height: 88vh;
        }
      }
      @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      @keyframes loader-slide { 0% { transform: translateX(-100%); } 50% { transform: translateX(160%); } 100% { transform: translateX(320%); } }
      @keyframes checkout-dialog-in {
        from { opacity: 0; transform: scale(0.98) translateY(8px); }
        to { opacity: 1; transform: scale(1) translateY(0); }
      }
    `}</style>
  );
}

function ThemeToggleButton({
  themeMode,
  onToggle,
}: {
  themeMode: ThemeMode;
  onToggle: () => void;
}) {
  const nextLabel = themeMode === "dark" ? "Tema claro" : "Tema escuro";

  return (
    <button className="theme-toggle" type="button" onClick={onToggle} aria-label={nextLabel} title={nextLabel}>
      <Icon>{themeMode === "dark" ? "light_mode" : "dark_mode"}</Icon>
      <span>{nextLabel}</span>
    </button>
  );
}

async function readApiError(response: Response, fallback: string): Promise<string> {
  try {
    const payload = await response.json();
    if (typeof payload?.message === "string" && payload.message.trim()) return payload.message;
    if (typeof payload?.detail === "string" && payload.detail.trim()) return payload.detail;

    const validation = payload?.errors && typeof payload.errors === "object" ? Object.values(payload.errors).flat() : [];
    const firstValidationError = validation.find((item) => typeof item === "string");
    if (typeof firstValidationError === "string" && firstValidationError.trim()) return firstValidationError;
  } catch {
    // no-op: non-JSON responses are handled by fallback below
  }

  return `${fallback} (HTTP ${response.status})`;
}

function normalizeStudyCategoryValue(value: unknown): StudyCategory {
  return value === "estudo_geral" ? "estudo_geral" : "revalida";
}

function getStudyCategoryLabel(category: StudyCategory): string {
  return category === "estudo_geral" ? "Apoio geral" : "Revalida";
}

function getStudyCategoryFocusNote(category: StudyCategory): string {
  return category === "estudo_geral"
    ? "Use o apoio geral para reforçar base e repertório sem perder o foco do Revalida."
    : "Revalida é a trilha principal da sua preparação."
}

function getPlanDisplayName(plan: { name: string; category?: string | null }): string {
  if ((plan.category || "revalida") !== "estudo_geral") {
    return plan.name;
  }

  return plan.name
    .replace("Estudo geral", "Apoio geral")
    .replace("estudo geral", "apoio geral");
}

type QuestionQueryOptions = {
  commentSource?: CommentFilterSource | null;
  phase?: QuestionPhase;
};

function buildQuestionQuery(category: StudyCategory, options: QuestionQueryOptions = {}): string {
  const params = new URLSearchParams({
    category,
    phase: options.phase || "first",
  });

  if (options.commentSource) {
    params.set("comment_source", options.commentSource);
  }

  return params.toString();
}

async function loadQuestionBankTotal(category: StudyCategory, options: QuestionQueryOptions = {}): Promise<number> {
  const res = await apiFetch(`/questions/summary?${buildQuestionQuery(category, options)}`);
  if (!res.ok) throw new Error("API offline");

  const payload = await res.json();
  const totalQuestions = Number((payload as Record<string, unknown>)?.total_questions ?? 0);
  return Number.isFinite(totalQuestions) ? Math.max(0, Math.floor(totalQuestions)) : 0;
}

function extractQuestionsFromPayload(payload: unknown): Question[] {
  if (Array.isArray(payload)) return payload as Question[];

  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.data)) return obj.data as Question[];
    if (Array.isArray(obj.questions)) return obj.questions as Question[];
  }

  return [];
}

function hasVisibleAlternatives(question: Question): boolean {
  return (Object.values(question.alternativas || {}) as string[]).some((text) => text.trim() !== "");
}

function getQuestionType(question: Question): QuestionType {
  if (question.question_type === "discursive") return "discursive";
  if (!hasVisibleAlternatives(question) || Boolean(question.official_answer?.trim())) return "discursive";
  return "multiple_choice";
}

function isDiscursiveQuestion(question: Question): boolean {
  return getQuestionType(question) === "discursive";
}

function hasAiGeneratedComment(question: Question): boolean {
  return Boolean(question.comment_generated_by_ai || question.comment_source === "ai");
}

function getQuestionCommentSourceNote(question: Question): string | null {
  if (hasAiGeneratedComment(question)) {
    return "Comentário gerado por IA.";
  }

  if (question.comment_source === "official") {
    return "Comentário oficial.";
  }

  return null;
}

function isGenericQuestionComment(comment: string | null | undefined): boolean {
  const normalized = (comment || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (!normalized) return true;

  return [
    "gabarito definitivo oficial do inep",
    "questao importada integralmente",
    "questao importada da prova",
    "padrao de resposta oficial",
    "resposta oficial",
    "comentario oficial indisponivel",
    "sem explicacao disponivel",
    "cancelada",
    "questao anulada",
  ].some((pattern) => normalized.includes(pattern));
}

function inferQuestionFocus(enunciado: string): string {
  const normalized = enunciado
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (!normalized) return "a resposta pedida";
  if (normalized.includes("conduta") || normalized.includes("manejo") || normalized.includes("tratamento")) return "conduta";
  if (normalized.includes("diagnostico") || normalized.includes("hipotese")) return "diagnóstico";
  if (normalized.includes("exame") || normalized.includes("investigacao")) return "investigação";
  if (normalized.includes("prevencao") || normalized.includes("vacin")) return "prevenção";
  if (normalized.includes("interpreta")) return "interpretação";
  return "a resposta pedida";
}

function buildWrongAnswerGuidance(question: Question, selectedAnswer?: AlternativeLetter): string {
  const selectedLabel = selectedAnswer || "nenhuma alternativa";
  const selectedText = selectedAnswer ? (question.alternativas?.[selectedAnswer] || "").trim() : "";
  const correctLetter = question.gabarito;
  const correctText = (question.alternativas?.[correctLetter] || "").trim();
  const comment = (question.comentario || "").trim();
  const hasUsefulComment = !isGenericQuestionComment(comment);
  const focus = inferQuestionFocus(question.enunciado || "");

  const parts: string[] = [];

  parts.push(
    selectedAnswer
      ? `Você marcou ${selectedLabel}, mas a banca fechou em ${correctLetter}. O ponto principal aqui é perceber por que a sua escolha parece plausível à primeira leitura, mas não responde melhor ao que foi pedido.`
      : `A banca fechou em ${correctLetter}. Vale usar esta questão para entender qual linha de raciocínio leva melhor à resposta esperada.`
  );

  if (selectedText && correctText) {
    parts.push(
      `A alternativa ${selectedLabel} fala em "${selectedText}". Já a correta, ${correctLetter}, aponta para "${correctText}". Esse contraste costuma mostrar exatamente onde o raciocínio desviou.`
    );
  } else if (correctText) {
    parts.push(`A alternativa correta é ${correctLetter}: "${correctText}".`);
  } else {
    parts.push(`A alternativa correta é ${correctLetter}.`);
  }

  parts.push(
    `Aqui o foco da banca está em ${focus}. Então o critério não é escolher a opção que soa mais familiar, e sim a que responde de forma mais precisa ao que o enunciado realmente pergunta.`
  );

  if (hasUsefulComment) {
    parts.push(`Pista de revisão: ${comment}`);
  } else {
    parts.push(
      `Nesta questão, o comentário disponível é raso demais para ensinar sozinho. O melhor caminho é reler o final do enunciado e eliminar a alternativa que não entrega exatamente a resposta pedida, mesmo que ela pareça parcialmente correta.`
    );
  }

  if (selectedText && correctText) {
    parts.push(
      `Regra prática: quando duas opções parecem próximas, compare primeiro o verbo da pergunta e depois o núcleo da alternativa. Se a pergunta quer ${focus}, a resposta certa precisa entregar ${focus}, não apenas tocar no mesmo tema.`
    );
  }

  return parts.join("\n\n");
}

function buildGenericCommentFallback(question: Question): string {
  const correctLetter = question.gabarito;
  const correctText = (question.alternativas?.[correctLetter] || "").trim();
  const focus = inferQuestionFocus(question.enunciado || "");
  const tema = (question.tema || "").trim();

  const parts: string[] = [];

  if (correctText) {
    parts.push(
      `A alternativa correta é ${correctLetter} porque é a que melhor responde ao que a banca pediu. Aqui, o centro do raciocínio está em "${correctText}".`
    );
  } else {
    parts.push(
      `A alternativa correta é ${correctLetter} porque é a que melhor responde ao que a banca pediu.`
    );
  }

  parts.push(
    `Nesta questão, o foco principal é ${focus}. Em provas como o Revalida, costuma errar quem escolhe uma opção ligada ao mesmo tema, mas que não entrega exatamente ${focus}.`
  );

  if (tema) {
    parts.push(
      `Como revisão, vale reler esta questão pensando no eixo de ${tema.toLowerCase()} e perguntar: qual alternativa resolve melhor o problema apresentado, e não apenas qual parece familiar?`
    );
  } else {
    parts.push(
      `Como revisão, vale reler o final do enunciado e perguntar: qual alternativa resolve melhor o problema apresentado, e não apenas qual parece familiar?`
    );
  }

  return parts.join("\n\n");
}

function getQuestionCommentLabel(
  question: Question,
  adminCommentFilterSource: CommentFilterSource | null,
): string | null {
  if (hasAiGeneratedComment(question)) {
    return "Gerado por IA";
  }

  if (adminCommentFilterSource === "not_ai") {
    return "Sem comentário IA";
  }

  return null;
}

function isQuestionAnswered(
  question: Question,
  answers: Partial<Record<number, AlternativeLetter>>,
  showResult: Partial<Record<number, boolean>>,
): boolean {
  return isDiscursiveQuestion(question) ? Boolean(showResult[question.id]) : Boolean(answers[question.id]);
}

async function loadAccessibleQuestions(
  limit: number,
  totalCount: number | null,
  category: StudyCategory,
  options: QuestionQueryOptions = {},
  userId?: string | null,
): Promise<Question[]> {
  const requested = Math.max(1, Math.floor(limit));
  const perPage = Math.max(1, Math.min(requested, QUESTIONS_PAGE_SIZE));
  const startPage = totalCount && totalCount > perPage ? getQuestionWindowPage(totalCount, perPage, userId) : 1;

  const deduped = new Map<number, Question>();

  async function fetchPage(page: number): Promise<{ items: Question[]; lastPage: number | null }> {
    const res = await apiFetch(`/questions?page=${page}&per_page=${perPage}&${buildQuestionQuery(category, options)}`);
    if (!res.ok) throw new Error("API offline");

    const payload = await res.json();
    const items = extractQuestionsFromPayload(payload);

    // Non-paginated APIs return a plain array (or one list field).
    if (Array.isArray(payload)) {
      return { items, lastPage: 1 };
    }

    const lastPageRaw = (payload as Record<string, unknown>)?.last_page;
    const lastPage = typeof lastPageRaw === "number" && Number.isFinite(lastPageRaw) ? Math.max(1, Math.floor(lastPageRaw)) : null;
    return { items, lastPage };
  }

  const first = await fetchPage(startPage);
  for (const item of first.items) {
    if (!item || typeof item.id !== "number") continue;
    deduped.set(item.id, item);
  }

  const lastPage = first.lastPage ?? 1;
  const desiredPages = Math.min(lastPage, Math.max(1, Math.ceil(requested / perPage)));

  for (let offset = 1; offset < desiredPages && deduped.size < requested; offset += 1) {
    const rawPage = startPage + offset;
    const page = rawPage > lastPage ? ((rawPage - 1) % lastPage) + 1 : rawPage;

    const next = await fetchPage(page);
    for (const item of next.items) {
      if (!item || typeof item.id !== "number") continue;
      deduped.set(item.id, item);
    }
  }

  const selected = Array.from(deduped.values())
    .sort((a, b) => {
      const aDiscursive = a.question_type === "discursive" || !hasVisibleAlternatives(a);
      const bDiscursive = b.question_type === "discursive" || !hasVisibleAlternatives(b);

      if (aDiscursive !== bDiscursive) {
        return aDiscursive ? -1 : 1;
      }

      return a.id - b.id;
    })
    .slice(0, requested);

  return shuffleQuestions(selected, getQuestionOrderSeed());
}

function getSimulationStorageKey(userId?: string | null): string {
  return `${SIMULATION_HISTORY_STORAGE_PREFIX}_${userId || "guest"}`;
}

function extractSimulationRecordsFromPayload(payload: unknown): SimulationRecord[] {
  if (Array.isArray(payload)) return payload as SimulationRecord[];

  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.data)) return obj.data as SimulationRecord[];
    if (Array.isArray(obj.simulations)) return obj.simulations as SimulationRecord[];
  }

  return [];
}

function isLocalSimulationRecord(record: SimulationRecord): boolean {
  return typeof record.id === "string" && record.id.startsWith("local-");
}

function simulationSignature(record: SimulationRecord): string {
  return [
    record.user_id || "",
    record.title || "",
    record.area || "",
    record.status || "",
    record.started_at || "",
    record.ended_at || "",
    record.duration_seconds || 0,
    record.elapsed_seconds || 0,
    record.total_questions || 0,
    record.answered_questions || 0,
    record.correct_questions || 0,
    record.accuracy || 0,
  ].join("|");
}

function normalizeSimulationRecords(records: SimulationRecord[]): SimulationRecord[] {
  const uniqueById = new Map<string, SimulationRecord>();

  for (const record of records) {
    if (!record?.id) continue;
    if (!uniqueById.has(record.id)) {
      uniqueById.set(record.id, record);
    }
  }

  const deduped = Array.from(uniqueById.values());
  const remoteSignatures = new Set(
    deduped
      .filter((record) => !isLocalSimulationRecord(record))
      .map((record) => simulationSignature(record))
  );

  const localSignatures = new Set<string>();

  return deduped
    .filter((record) => {
      const signature = simulationSignature(record);

      if (isLocalSimulationRecord(record)) {
        if (remoteSignatures.has(signature) || localSignatures.has(signature)) {
          return false;
        }

        localSignatures.add(signature);
      }

      return true;
    })
    .sort((a, b) => {
      const left = new Date(b.started_at || b.ended_at || 0).getTime();
      const right = new Date(a.started_at || a.ended_at || 0).getTime();
      return left - right;
    });
}

function formatSimulationDuration(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes.toString().padStart(2, "0")}m`;
  }

  if (minutes > 0) {
    return `${minutes}m ${seconds.toString().padStart(2, "0")}s`;
  }

  return `${seconds}s`;
}

function formatSimulationDate(value?: string | null): string {
  if (!value) return "Sem data";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Sem data";

  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

function extractSystemUsersFromPayload(payload: unknown): SystemUser[] {
  if (Array.isArray(payload)) return payload as SystemUser[];

  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.data)) return obj.data as SystemUser[];
    if (Array.isArray(obj.users)) return obj.users as SystemUser[];
  }

  return [];
}

function extractBillingPlans(payload: unknown): BillingPlan[] {
  if (payload && typeof payload === "object") {
    const plans = (payload as Record<string, unknown>).plans;
    if (Array.isArray(plans)) return plans as BillingPlan[];
  }

  return [];
}

function extractPaymentSession(payload: unknown): MockPaymentSession | null {
  if (!payload || typeof payload !== "object") return null;

  const direct = (payload as Record<string, unknown>).payment_session;
  if (direct && typeof direct === "object") {
    return direct as MockPaymentSession;
  }

  const active = (payload as Record<string, unknown>).active_payment_session;
  if (active && typeof active === "object") {
    return active as MockPaymentSession;
  }

  return null;
}

function normalizeSystemUsers(users: SystemUser[]): SystemUser[] {
  return users
    .map((user) => ({
      ...user,
      monthly_question_limit: normalizeMonthlyQuestionLimit(user.monthly_question_limit),
    }))
    .filter((user) => Boolean(user?.id))
    .sort((a, b) => {
      const left = new Date(b.created_at || b.updated_at || 0).getTime();
      const right = new Date(a.created_at || a.updated_at || 0).getTime();
      return left - right;
    });
}

function formatUserDate(value?: string | null): string {
  if (!value) return "Sem data";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Sem data";

  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

function normalizeQuestionTextSize(value?: number | null): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_QUESTION_TEXT_SIZE;
  return Math.min(MAX_QUESTION_TEXT_SIZE, Math.max(MIN_QUESTION_TEXT_SIZE, Math.round(value)));
}

function normalizeSimuladoDurationMinutes(value?: number | null): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_SIMULADO_DURATION_MINUTES;
  return Math.min(MAX_SIMULADO_DURATION_MINUTES, Math.max(MIN_SIMULADO_DURATION_MINUTES, Math.round(value)));
}

function normalizeSimuladoQuestionTarget(value?: number | null): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_SIMULADO_QUESTION_COUNT;
  return Math.max(MIN_SIMULADO_QUESTION_COUNT, Math.round(value));
}

function normalizeMonthlyQuestionLimit(value?: number | null): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_MONTHLY_QUESTION_LIMIT;
  return Math.min(MAX_MONTHLY_QUESTION_LIMIT, Math.max(1, Math.round(value)));
}

function normalizeMonthlySimulationLimit(value?: number | null): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.max(0, Math.round(value));
}

function formatCount(value: number): string {
  return new Intl.NumberFormat("pt-BR").format(Math.max(0, Math.floor(value)));
}

function isValidEmail(value: string): boolean {
  const trimmed = value.trim();
  return /^\S+@\S+\.\S+$/.test(trimmed);
}

function formatMoneyFromCents(value: number, currency = "BRL"): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency,
  }).format((Number.isFinite(value) ? value : 0) / 100);
}

function formatQuestionCountLabel(value: number): string {
  const safeValue = Math.max(0, Math.floor(value));
  return `${formatCount(safeValue)} ${safeValue === 1 ? "questão" : "questões"}`;
}

function formatMinuteCountLabel(value: number): string {
  const safeValue = Math.max(0, Math.floor(value));
  return `${formatCount(safeValue)} ${safeValue === 1 ? "minuto" : "minutos"}`;
}

function formatSimulationLimitLabel(value?: number | null): string {
  const normalized = normalizeMonthlySimulationLimit(value);
  if (normalized === null) return "Ilimitados";
  return `${formatCount(normalized)}/mês`;
}

function formatCardNumber(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 19);
  const groups = [];
  for (let i = 0; i < digits.length; i += 4) {
    groups.push(digits.slice(i, i + 4));
  }
  return groups.join(" ").trim();
}

function formatCardExpiry(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

function normalizeOnlyDigits(value: string, maxLength: number): string {
  return value.replace(/\D/g, "").slice(0, maxLength);
}

function formatCardCpf(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  return digits
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

function validateCardLuhn(value: string): boolean {
  if (!/^\d{13,19}$/.test(value)) {
    return false;
  }

  let sum = 0;
  let alternate = false;

  for (let i = value.length - 1; i >= 0; i -= 1) {
    let digit = parseInt(value[i]!, 10);
    if (alternate) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    alternate = !alternate;
  }

  return sum % 10 === 0;
}

function validateCardExpiry(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 4) return false;

  const month = parseInt(digits.slice(0, 2), 10);
  const year = parseInt(digits.slice(2), 10);
  if (!Number.isFinite(month) || !Number.isFinite(year)) return false;
  if (month < 1 || month > 12) return false;

  const currentYear = new Date().getFullYear() % 100;
  const currentMonth = new Date().getMonth() + 1;
  if (year < currentYear) return false;
  if (year === currentYear && month < currentMonth) return false;

  return true;
}

function validateCpf(value: string): boolean {
  if (!/^\d{11}$/.test(value)) return false;
  if (/^(\d)\1+$/.test(value)) return false;

  const digits = value.split("").map((digit) => parseInt(digit, 10));
  const calcDigit = (baseLimit: number) => {
    const sum = digits
      .slice(0, baseLimit)
      .reduce((acc, digit, index) => acc + digit * ((baseLimit + 1) - index), 0);
    const mod = (sum * 10) % 11;
    return mod === 10 ? 0 : mod;
  };

  const first = calcDigit(9);
  const second = calcDigit(10);

  return digits[9] === first && digits[10] === second;
}

function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function hashString(value: string): number {
  let hash = 0;
  for (const char of value) {
    hash = (hash * 31 + char.charCodeAt(0)) % 2_147_483_647;
  }

  return hash || 1;
}

function getQuestionWindowPage(totalCount: number, perPage: number, userId?: string | null): number {
  const safeTotal = Math.max(0, Math.floor(totalCount));
  const safePerPage = Math.max(1, Math.floor(perPage));
  const totalPages = Math.max(1, Math.ceil(safeTotal / safePerPage));
  if (totalPages <= 1) return 1;

  const seed = hashString(`${userId || "guest"}:${getCurrentMonthKey()}`);
  return (seed % totalPages) + 1;
}

function getQuestionOrderSeed(): number {
  if (typeof window === "undefined") return 1;

  const stored = window.localStorage.getItem(QUESTION_ORDER_SEED_KEY);
  if (stored && Number.isFinite(Number(stored))) {
    return Number(stored);
  }

  const nextSeed = Math.floor(Math.random() * 2_147_483_647) || 1;
  window.localStorage.setItem(QUESTION_ORDER_SEED_KEY, String(nextSeed));
  return nextSeed;
}

function createSeededRandom(seed: number): () => number {
  let state = seed % 2_147_483_647;
  if (state <= 0) state += 2_147_483_646;

  return () => {
    state = (state * 16_807) % 2_147_483_647;
    return (state - 1) / 2_147_483_646;
  };
}

function shuffleQuestions<T>(items: T[], seed: number): T[] {
  const shuffled = [...items];
  const random = createSeededRandom(seed);

  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled;
}

function buildSimuladoQuestions(items: Question[], seed: number): Question[] {
  if (items.length <= 1) return [...items];

  const byArea = new Map<string, Question[]>();
  for (const item of items) {
    const bucket = byArea.get(item.area) ?? [];
    bucket.push(item);
    byArea.set(item.area, bucket);
  }

  const areaOrder = shuffleQuestions(Array.from(byArea.keys()), seed + 17);
  const queues = new Map<string, Question[]>();

  for (const area of areaOrder) {
    queues.set(area, shuffleQuestions(byArea.get(area) ?? [], seed + hashString(area)));
  }

  const ordered: Question[] = [];
  let round = 0;

  while (ordered.length < items.length) {
    let addedThisRound = false;

    for (const area of areaOrder) {
      const queue = queues.get(area) || [];
      const question = queue[round];
      if (!question) continue;

      ordered.push(question);
      addedThisRound = true;
    }

    if (!addedThisRound) break;
    round += 1;
  }

  return ordered.length ? ordered : [...items];
}

function simulationStatusLabel(status: SimulationStatus): string {
  switch (status) {
    case "completed":
      return "Concluido";
    case "stopped":
      return "Parado";
    case "expired":
      return "Tempo esgotado";
  }
}

function simulationStatusClass(status: SimulationStatus): string {
  switch (status) {
    case "completed":
      return "green";
    case "stopped":
      return "orange";
    case "expired":
      return "red";
  }
}

function loadLocalSimulationHistory(userId?: string | null): SimulationRecord[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(getSimulationStorageKey(userId));
    if (!raw) return [];

    const parsed = JSON.parse(raw);
    return normalizeSimulationRecords(extractSimulationRecordsFromPayload(parsed));
  } catch {
    return [];
  }
}

function saveLocalSimulationHistory(userId: string | null | undefined, records: SimulationRecord[]): void {
  if (typeof window === "undefined") return;

  window.localStorage.setItem(getSimulationStorageKey(userId), JSON.stringify(normalizeSimulationRecords(records)));
}

type SimuladoBaseline = {
  area: string;
  currentIndex: number;
  answers: Partial<Record<number, AlternativeLetter>>;
  showResult: Partial<Record<number, boolean>>;
  questionOrderSeed: number;
};

function loadSimuladoBaseline(): SimuladoBaseline | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(SIMULADO_BASELINE_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<SimuladoBaseline>;
    return {
      area: typeof parsed.area === "string" ? parsed.area : "Todas",
      currentIndex: typeof parsed.currentIndex === "number" ? Math.max(0, parsed.currentIndex) : 0,
      answers: parsed.answers || {},
      showResult: parsed.showResult || {},
      questionOrderSeed: typeof parsed.questionOrderSeed === "number" && Number.isFinite(parsed.questionOrderSeed)
        ? parsed.questionOrderSeed
        : 1,
    };
  } catch {
    return null;
  }
}

function saveSimuladoBaseline(value: SimuladoBaseline | null): void {
  if (typeof window === "undefined") return;

  if (!value) {
    window.localStorage.removeItem(SIMULADO_BASELINE_STORAGE_KEY);
    return;
  }

  window.localStorage.setItem(SIMULADO_BASELINE_STORAGE_KEY, JSON.stringify(value));
}

function loadStoredStudyCategory(): StudyCategory {
  if (typeof window === "undefined") return DEFAULT_STUDY_CATEGORY;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STUDY_CATEGORY;

    const parsed = JSON.parse(raw) as { studyCategory?: unknown };
    return normalizeStudyCategoryValue(parsed.studyCategory);
  } catch {
    return DEFAULT_STUDY_CATEGORY;
  }
}

function getSystemThemeMode(): ThemeMode {
  if (typeof window === "undefined") return "light";

  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  } catch {
    return "light";
  }
}

function loadStoredThemeMode(): ThemeMode {
  if (typeof window === "undefined") return "light";

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return getSystemThemeMode();

    const parsed = JSON.parse(raw) as { themeMode?: unknown };
    return parsed.themeMode === "dark" ? "dark" : (parsed.themeMode === "light" ? "light" : getSystemThemeMode());
  } catch {
    return getSystemThemeMode();
  }
}

function loadStoredQuestionPhase(): QuestionPhase {
  if (typeof window === "undefined") return DEFAULT_QUESTION_PHASE;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_QUESTION_PHASE;

    const parsed = JSON.parse(raw) as { questionPhase?: unknown };
    const value = typeof parsed.questionPhase === "string" ? parsed.questionPhase.trim() : "";
    return value === "second" || value === "all" ? value : "first";
  } catch {
    return DEFAULT_QUESTION_PHASE;
  }
}

function loadStoredQuestionFormatFilter(): QuestionFormatFilter {
  if (typeof window === "undefined") return "all";

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return "all";

    const parsed = JSON.parse(raw) as { questionFormatFilter?: unknown };
    const value = typeof parsed.questionFormatFilter === "string" ? parsed.questionFormatFilter.trim() : "";
    return value === "discursive" || value === "multiple_choice" ? value : "all";
  } catch {
    return "all";
  }
}

function loadStoredSimuladoReviewMode(): SimuladoReviewMode {
  if (typeof window === "undefined") return DEFAULT_SIMULADO_REVIEW_MODE;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SIMULADO_REVIEW_MODE;

    const parsed = JSON.parse(raw) as { simuladoReviewMode?: unknown };
    return parsed.simuladoReviewMode === "prova" ? "prova" : "treino";
  } catch {
    return DEFAULT_SIMULADO_REVIEW_MODE;
  }
}

function loadStoredSimuladoCategories(): StudyCategory[] {
  if (typeof window === "undefined") return [DEFAULT_STUDY_CATEGORY];

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [DEFAULT_STUDY_CATEGORY];

    const parsed = JSON.parse(raw) as { simuladoCategories?: unknown };
    if (!Array.isArray(parsed.simuladoCategories)) return [DEFAULT_STUDY_CATEGORY];

    const values = parsed.simuladoCategories
      .filter((item): item is string => typeof item === "string")
      .map((item) => normalizeStudyCategoryValue(item));
    const unique = Array.from(new Set(values));
    return unique.length ? unique : [DEFAULT_STUDY_CATEGORY];
  } catch {
    return [DEFAULT_STUDY_CATEGORY];
  }
}

function loadSessionHiddenAdminMenu(): boolean {
  if (typeof window === "undefined") return false;

  try {
    return window.sessionStorage.getItem(ADMIN_MENU_SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

export default function RevalidaQuestoesMVP() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<DashboardUser | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isRegister, setIsRegister] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [mode, setMode] = useState("dashboard");
  const [area, setArea] = useState("Todas");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Partial<Record<number, AlternativeLetter>>>({});
  const [showResult, setShowResult] = useState<Partial<Record<number, boolean>>>({});
  const [simuladoActive, setSimuladoActive] = useState(false);
  const [simuladoElapsedSeconds, setSimuladoElapsedSeconds] = useState(0);
  const [simuladoDurationMinutes, setSimuladoDurationMinutes] = useState(DEFAULT_SIMULADO_DURATION_MINUTES);
  const [simuladoQuestionTarget, setSimuladoQuestionTarget] = useState(DEFAULT_SIMULADO_QUESTION_COUNT);
  const [simulationHistory, setSimulationHistory] = useState<SimulationRecord[]>([]);
  const [selectedSimulationId, setSelectedSimulationId] = useState<string | null>(null);
  const [simulationHistoryLoading, setSimulationHistoryLoading] = useState(false);
  const [simulationHistoryError, setSimulationHistoryError] = useState("");
  const [systemUsers, setSystemUsers] = useState<SystemUser[]>([]);
  const [systemUsersLoading, setSystemUsersLoading] = useState(false);
  const [systemUsersError, setSystemUsersError] = useState("");
  const [selectedSystemUserId, setSelectedSystemUserId] = useState<string | null>(null);
  const [systemUsersQuery, setSystemUsersQuery] = useState("");
  const [questionTextSize, setQuestionTextSize] = useState(DEFAULT_QUESTION_TEXT_SIZE);
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => loadStoredThemeMode());
  const [hideAdminMenuForSession, setHideAdminMenuForSession] = useState(loadSessionHiddenAdminMenu);
  const [questionBankTotal, setQuestionBankTotal] = useState(0);
  const [questionBankTotalLoaded, setQuestionBankTotalLoaded] = useState(false);
  const [billingPlans, setBillingPlans] = useState<BillingPlan[]>([]);
  const [billingLoading, setBillingLoading] = useState(false);
  const [billingError, setBillingError] = useState("");
  const [billingActionLoading, setBillingActionLoading] = useState("");
  const [billingMessage, setBillingMessage] = useState("");
  const [activePaymentSession, setActivePaymentSession] = useState<MockPaymentSession | null>(null);
  const [selectedPlanCode, setSelectedPlanCode] = useState<string>("pro");
  const [selectedGateway, setSelectedGateway] = useState<string>("stripe");
  const [gatewayApiKey, setGatewayApiKey] = useState("");
  const [monthlyUsage, setMonthlyUsage] = useState<MonthlyUsageOverview | null>(null);
  const [monthlyUsageError, setMonthlyUsageError] = useState("");
  const cardDialogRef = useRef<HTMLDialogElement | null>(null);
  const [cardForm, setCardForm] = useState<CardForm>({
    cardholder_name: "",
    card_number: "",
    card_expiry: "",
    card_cvv: "",
    card_cpf: "",
  });
  const [payPalForm, setPayPalForm] = useState<PayPalForm>({
    name: "",
    email: "",
    phone: "",
    password: "",
  });
  const [pagSeguroForm, setPagSeguroForm] = useState<PagSeguroForm>({
    name: "",
    cpf_cnpj: "",
    phone: "",
  });
  const [cardFormMessage, setCardFormMessage] = useState("");
  const [isCardDialogOpen, setIsCardDialogOpen] = useState(false);
  const [isSubmittingCheckout, setIsSubmittingCheckout] = useState(false);
  const [aiCommentQuestionBankTotal, setAiCommentQuestionBankTotal] = useState(0);
  const [aiCommentQuestionBankTotalLoaded, setAiCommentQuestionBankTotalLoaded] = useState(false);
  const [apiPendingCount, setApiPendingCount] = useState(0);
  const [questionsLoading, setQuestionsLoading] = useState(true);
  const [aiCommentQuestionsLoading, setAiCommentQuestionsLoading] = useState(false);
  const [simuladoOrderSeed, setSimuladoOrderSeed] = useState(1);
  const [studyCategory, setStudyCategory] = useState<StudyCategory>(() => loadStoredStudyCategory());
  const [questionPhase, setQuestionPhase] = useState<QuestionPhase>(() => loadStoredQuestionPhase());
  const [questionFormatFilter, setQuestionFormatFilter] = useState<QuestionFormatFilter>(() => loadStoredQuestionFormatFilter());
  const [adminCommentFilterView, setAdminCommentFilterView] = useState<AdminCommentFilterView>("all");
  const [showQuestionAdvancedFilters, setShowQuestionAdvancedFilters] = useState(false);
  const [simuladoReviewMode, setSimuladoReviewMode] = useState<SimuladoReviewMode>(() => loadStoredSimuladoReviewMode());
  const [simuladoCategories, setSimuladoCategories] = useState<StudyCategory[]>(() => loadStoredSimuladoCategories());
  const [simuladoQuestionPool, setSimuladoQuestionPool] = useState<Question[]>([]);
  const [simuladoQuestionPoolLoading, setSimuladoQuestionPoolLoading] = useState(false);
  const [simuladoQuestionPoolError, setSimuladoQuestionPoolError] = useState("");
  const simuladoFinalizeLockRef = useRef(false);
  const simuladoBaselineRef = useRef<{
    area: string;
    currentIndex: number;
    answers: Partial<Record<number, AlternativeLetter>>;
    showResult: Partial<Record<number, boolean>>;
    questionOrderSeed: number;
  } | null>(null);
  const [questions, setQuestions] = useState<Question[]>(INITIAL_QUESTIONS);
  const [aiCommentQuestions, setAiCommentQuestions] = useState<Question[]>([]);
  const [aiCommentArea, setAiCommentArea] = useState("Todas");
  const [aiCommentCurrentIndex, setAiCommentCurrentIndex] = useState(0);
  const [aiCommentAnswers, setAiCommentAnswers] = useState<Partial<Record<number, AlternativeLetter>>>({});
  const [aiCommentShowResult, setAiCommentShowResult] = useState<Partial<Record<number, boolean>>>({});
  const [aiRationaleByQuestion, setAiRationaleByQuestion] = useState<Partial<Record<number, boolean>>>({});
  const [adminForm, setAdminForm] = useState<AdminFormState>({
    area: "Clínica Médica",
    tema: "Novo tema",
    dificuldade: "Média",
    enunciado: "",
    A: "",
    B: "",
    C: "",
    D: "",
    E: "",
    gabarito: "A",
    comentario: "",
  });
  const isAdmin = Boolean(user?.is_admin);
  const aiEnabled = Boolean(user?.ai_enabled ?? true);
  const adminCommentFilterSource = isAdmin && adminCommentFilterView !== "all"
    ? adminCommentFilterView
    : null;
  const isAdminFilteredQuestionMode = adminCommentFilterSource !== null;
  const monthlyQuestionLimit = normalizeMonthlyQuestionLimit(
    studyCategory === "estudo_geral"
      ? (user?.current_plans_by_category?.estudo_geral?.monthly_question_limit ?? user?.monthly_question_limit)
      : (user?.current_plans_by_category?.revalida?.monthly_question_limit ?? user?.monthly_question_limit)
  );
  const visibleQuestionBankTotal = questionBankTotalLoaded ? questionBankTotal : questions.length;
  const visibleAiCommentQuestionBankTotal = aiCommentQuestionBankTotalLoaded ? aiCommentQuestionBankTotal : aiCommentQuestions.length;
  const simuladoDurationMinutesValue = normalizeSimuladoDurationMinutes(simuladoDurationMinutes);
  const simuladoDurationSeconds = simuladoDurationMinutesValue * 60;

  useEffect(() => subscribeApiRequestCount(setApiPendingCount), []);

  async function loadMonthlyUsage(): Promise<void> {
    if (!token) return;
    setMonthlyUsageError("");
    try {
      const res = await apiFetch("/usage", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(await readApiError(res, "Falha ao carregar uso mensal"));
      const payload = (await res.json()) as MonthlyUsageOverview;
      setMonthlyUsage(payload);
    } catch (err) {
      setMonthlyUsage(null);
      setMonthlyUsageError(err instanceof Error ? err.message : "Falha ao carregar uso mensal");
    }
  }

  function clearLocalSessionState(): void {
    setToken(null);
    setUser(null);
    setName("");
    setEmail("");
    setPassword("");
    setMode("dashboard");
    setQuestionTextSize(DEFAULT_QUESTION_TEXT_SIZE);
    setBillingPlans([]);
    setBillingLoading(false);
    setBillingError("");
    setBillingActionLoading("");
    setBillingMessage("");
    setActivePaymentSession(null);
    setQuestionBankTotal(0);
    setQuestionBankTotalLoaded(false);
    setAiCommentQuestionBankTotal(0);
    setAiCommentQuestionBankTotalLoaded(false);
    setQuestionsLoading(true);
    setAiCommentQuestionsLoading(false);
    setQuestions(INITIAL_QUESTIONS);
    setAiCommentQuestions([]);
    setArea("Todas");
    setAiCommentArea("Todas");
    setSimuladoActive(false);
    setSimuladoElapsedSeconds(0);
    setSimuladoDurationMinutes(DEFAULT_SIMULADO_DURATION_MINUTES);
    setSimuladoQuestionTarget(DEFAULT_SIMULADO_QUESTION_COUNT);
    setQuestionPhase(DEFAULT_QUESTION_PHASE);
    setQuestionFormatFilter("all");
    setAdminCommentFilterView("all");
    setShowQuestionAdvancedFilters(false);
    setSimuladoReviewMode(DEFAULT_SIMULADO_REVIEW_MODE);
    setSimuladoCategories([DEFAULT_STUDY_CATEGORY]);
    setSimuladoQuestionPool([]);
    setSimuladoQuestionPoolLoading(false);
    setSimuladoQuestionPoolError("");
    simuladoFinalizeLockRef.current = false;
    simuladoBaselineRef.current = null;
    saveSimuladoBaseline(null);
    setSimulationHistory([]);
    setSelectedSimulationId(null);
    setSimulationHistoryLoading(false);
    setSimulationHistoryError("");
    setSystemUsers([]);
    setSelectedSystemUserId(null);
    setSystemUsersLoading(false);
    setSystemUsersError("");
    setSystemUsersQuery("");
    setCurrentIndex(0);
    setAiCommentCurrentIndex(0);
    setAnswers({});
    setAiCommentAnswers({});
    setShowResult({});
    setAiCommentShowResult({});
    setAiRationaleByQuestion({});
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(QUESTION_ORDER_SEED_KEY);
    setThemeMode(getSystemThemeMode());
  }

  async function refreshQuestions(
    silent = false,
    category: StudyCategory = studyCategory,
    phase: QuestionPhase = questionPhase,
  ): Promise<void> {
    if (!silent) setQuestionsLoading(true);

    try {
      await loadMonthlyUsage();
      const totalCount = await loadQuestionBankTotal(category, { phase }).catch(() => null);
      if (typeof totalCount === "number") {
        setQuestionBankTotal(totalCount);
        setQuestionBankTotalLoaded(true);
      }

      const accessibleQuestions = await loadAccessibleQuestions(
        monthlyQuestionLimit,
        typeof totalCount === "number" ? totalCount : (questionBankTotal > 0 ? questionBankTotal : null),
        category,
        { phase },
        user?.id
      );

      setQuestions(accessibleQuestions);

      if (typeof totalCount !== "number" && accessibleQuestions.length) {
        setQuestionBankTotal(accessibleQuestions.length);
      }
    } catch {
      if (!silent) {
        setQuestions(INITIAL_QUESTIONS);
        setQuestionBankTotal(INITIAL_QUESTIONS.length);
        setQuestionBankTotalLoaded(false);
      }
    } finally {
      if (!silent) setQuestionsLoading(false);
    }
  }

  async function refreshAiCommentQuestions(
    silent = false,
    category: StudyCategory = studyCategory,
    phase: QuestionPhase = questionPhase,
    commentSource: CommentFilterSource = "ai",
  ): Promise<void> {
    if (!silent) setAiCommentQuestionsLoading(true);

    try {
      await loadMonthlyUsage();
      const totalCount = await loadQuestionBankTotal(category, { commentSource, phase }).catch(() => null);
      if (typeof totalCount === "number") {
        setAiCommentQuestionBankTotal(totalCount);
        setAiCommentQuestionBankTotalLoaded(true);
      }

      const accessibleQuestions = await loadAccessibleQuestions(
        monthlyQuestionLimit,
        typeof totalCount === "number" ? totalCount : (aiCommentQuestionBankTotal > 0 ? aiCommentQuestionBankTotal : null),
        category,
        { commentSource, phase },
        user?.id
      );

      setAiCommentQuestions(accessibleQuestions);

      if (typeof totalCount !== "number" && accessibleQuestions.length) {
        setAiCommentQuestionBankTotal(accessibleQuestions.length);
      }
    } catch {
      if (!silent) {
        setAiCommentQuestions([]);
        setAiCommentQuestionBankTotal(0);
        setAiCommentQuestionBankTotalLoaded(false);
      }
    } finally {
      if (!silent) setAiCommentQuestionsLoading(false);
    }
  }

  async function loadSimuladoQuestionPool(categories: StudyCategory[], phase: QuestionPhase = questionPhase): Promise<void> {
    const selectedCategories = Array.from(new Set(categories)).length ? Array.from(new Set(categories)) : [studyCategory];
    setSimuladoQuestionPoolLoading(true);
    setSimuladoQuestionPoolError("");

    try {
      const batches = await Promise.all(
        selectedCategories.map(async (category) => {
          const totalCount = await loadQuestionBankTotal(category, { phase }).catch(() => null);
          return loadAccessibleQuestions(
            monthlyQuestionLimit,
            typeof totalCount === "number" ? totalCount : null,
            category,
            { phase },
            user?.id
          );
        })
      );

      const merged = new Map<number, Question>();
      for (const batch of batches) {
        for (const question of batch) {
          if (!question || typeof question.id !== "number") continue;
          merged.set(question.id, question);
        }
      }

      setSimuladoQuestionPool(Array.from(merged.values()));
    } catch (err) {
      setSimuladoQuestionPool([]);
      setSimuladoQuestionPoolError(err instanceof Error ? err.message : "Falha ao carregar perguntas do simulado");
    } finally {
      setSimuladoQuestionPoolLoading(false);
    }
  }

  // Load saved session on mount
  useEffect(() => {
    // Check for Google OAuth callback
    const urlParams = new URLSearchParams(window.location.search);
    const code = urlParams.get("code");
    const state = urlParams.get("state");
    const error = urlParams.get("error");
    const errorDescription = urlParams.get("error_description");

    if (code) {
      setAuthLoading(true);
      // In dev StrictMode, effects can run twice. Remove OAuth params immediately
      // so we never attempt exchanging the same one-time code twice.
      window.history.replaceState({}, document.title, window.location.pathname);

      const callbackQuery = new URLSearchParams({ code });
      if (state) callbackQuery.set("state", state);

      apiFetch(`/auth/google/callback?${callbackQuery.toString()}`)
        .then(async (res) => {
          if (!res.ok) throw new Error(await readApiError(res, "Falha no login com Google"));
          return res.json();
        })
        .then((data) => {
          setToken(data.access_token);
          setUser(data.user);
          setName(data.user.name);
          setEmail(data.user.email);
          setQuestionTextSize(normalizeQuestionTextSize(data.user.question_text_size));
          void refreshQuestions();
        })
        .catch(err => {
          setAuthError(err instanceof Error ? err.message : "Erro no login Google");
        })
        .finally(() => {
          setAuthLoading(false);
        });
      return;
    }

    if (error) {
      setAuthError(errorDescription || "Login Google cancelado");
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    simuladoBaselineRef.current = loadSimuladoBaseline();

    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.token && parsed.user) {
          setToken(parsed.token);
          setUser(parsed.user);
          setName(parsed.user.name || "");
          setEmail(parsed.user.email || "");
          setQuestionTextSize(normalizeQuestionTextSize(parsed.user.question_text_size));
          setThemeMode(parsed.themeMode === "dark" ? "dark" : (parsed.themeMode === "light" ? "light" : getSystemThemeMode()));
          setQuestionPhase(
            typeof parsed.questionPhase === "string" && (parsed.questionPhase === "first" || parsed.questionPhase === "second" || parsed.questionPhase === "all")
              ? parsed.questionPhase
              : DEFAULT_QUESTION_PHASE
          );
          setQuestionFormatFilter(
            typeof parsed.questionFormatFilter === "string" && (parsed.questionFormatFilter === "all" || parsed.questionFormatFilter === "multiple_choice" || parsed.questionFormatFilter === "discursive")
              ? parsed.questionFormatFilter
              : "all"
          );
          setSimuladoReviewMode(parsed.simuladoReviewMode === "prova" ? "prova" : "treino");
          setSimuladoCategories(
            Array.isArray(parsed.simuladoCategories)
              ? Array.from(new Set(
                  parsed.simuladoCategories
                    .filter((item: unknown): item is string => typeof item === "string")
                    .map((item: string) => normalizeStudyCategoryValue(item))
                ))
              : [DEFAULT_STUDY_CATEGORY]
          );
        }
        setMode(
          parsed.mode === "questoes_ia" || parsed.mode === "questoes_sem_ia"
            ? "questoes"
            : (parsed.mode || "dashboard")
        );
        setArea(parsed.area || "Todas");
        setCurrentIndex(parsed.currentIndex || 0);
        setAnswers(parsed.answers || {});
        setShowResult(parsed.showResult || {});
        setSimuladoActive(Boolean(parsed.simuladoActive));
        setSimuladoElapsedSeconds(
          typeof parsed.simuladoElapsedSeconds === "number"
            ? Math.max(0, Math.floor(parsed.simuladoElapsedSeconds))
            : 0
        );
        setSimuladoDurationMinutes(
          normalizeSimuladoDurationMinutes(
            typeof parsed.simuladoDurationMinutes === "number" ? parsed.simuladoDurationMinutes : undefined
          )
        );
        setSimuladoQuestionTarget(
          normalizeSimuladoQuestionTarget(
            typeof parsed.simuladoQuestionTarget === "number" ? parsed.simuladoQuestionTarget : undefined
          )
        );
        setSimuladoOrderSeed(
          typeof parsed.simuladoOrderSeed === "number" && Number.isFinite(parsed.simuladoOrderSeed)
            ? parsed.simuladoOrderSeed
            : 1
        );
      } catch {
        localStorage.removeItem(STORAGE_KEY);
      }
    }

    void refreshQuestions(false, studyCategory, questionPhase);
  }, []);

  useEffect(() => {
    if (!token || !user) return;

    let cancelled = false;
    const refreshSilently = () => {
      if (cancelled) return;
      if (adminCommentFilterSource && isAdmin) {
        void refreshAiCommentQuestions(true, studyCategory, questionPhase, adminCommentFilterSource);
        return;
      }

      void refreshQuestions(true, studyCategory, questionPhase);
    };

    const timer = window.setInterval(refreshSilently, 15000);

    const handleFocus = () => refreshSilently();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") refreshSilently();
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [token, user, mode, isAdmin, studyCategory, questionPhase, adminCommentFilterSource]);

  useEffect(() => {
    if (!token || !user || !isAdmin || !adminCommentFilterSource) return;
    void refreshAiCommentQuestions(false, studyCategory, questionPhase, adminCommentFilterSource);
  }, [token, user, isAdmin, studyCategory, questionPhase, adminCommentFilterSource]);

  useEffect(() => {
    if (!token || !user || (!simuladoActive && mode !== "simulado")) return;
    void loadSimuladoQuestionPool(simuladoCategories, questionPhase);
  }, [token, user, simuladoActive, mode, simuladoCategories, questionPhase]);

  // Save state to localStorage
  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEY,
        JSON.stringify({
          token,
          user,
          themeMode,
          mode,
          studyCategory,
          questionPhase,
          questionFormatFilter,
          simuladoReviewMode,
          simuladoCategories,
          area,
          currentIndex,
          answers,
          showResult,
          simuladoActive,
          simuladoElapsedSeconds,
          simuladoDurationMinutes: simuladoDurationMinutesValue,
          simuladoQuestionTarget,
          simuladoOrderSeed,
        })
    );
  }, [
    token,
    user,
    themeMode,
    mode,
    studyCategory,
    questionPhase,
    questionFormatFilter,
    simuladoReviewMode,
    simuladoCategories,
    area,
    currentIndex,
    answers,
    showResult,
    simuladoActive,
    simuladoElapsedSeconds,
    simuladoDurationMinutesValue,
    simuladoQuestionTarget,
    simuladoOrderSeed,
    questions,
  ]);

  useEffect(() => {
    if (!token || !user) {
      setSimulationHistory([]);
      setSelectedSimulationId(null);
      setSimulationHistoryError("");
      setSimulationHistoryLoading(false);
      setSystemUsers([]);
      setSelectedSystemUserId(null);
      setSystemUsersError("");
      setSystemUsersLoading(false);
      setSystemUsersQuery("");
      setQuestionTextSize(DEFAULT_QUESTION_TEXT_SIZE);
      return;
    }

    let cancelled = false;
    const localFallback = loadLocalSimulationHistory(user.id);
    setSimulationHistoryLoading(true);
    setSimulationHistoryError("");

    apiFetch("/simulations", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(await readApiError(res, "Falha ao carregar simulados"));
        return res.json();
      })
      .then((payload) => {
        if (cancelled) return;
        const merged = normalizeSimulationRecords([
          ...extractSimulationRecordsFromPayload(payload),
          ...localFallback,
        ]);
        setSimulationHistory(merged);
        setSelectedSimulationId((prev) => (prev && merged.some((item) => item.id === prev) ? prev : merged[0]?.id ?? null));
        saveLocalSimulationHistory(user.id, merged);
      })
      .catch((err) => {
        if (cancelled) return;
        setSimulationHistory(localFallback);
        setSelectedSimulationId((prev) => (prev && localFallback.some((item) => item.id === prev) ? prev : localFallback[0]?.id ?? null));
        setSimulationHistoryError(err instanceof Error ? err.message : "Falha ao carregar simulados");
      })
      .finally(() => {
        if (!cancelled) setSimulationHistoryLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, user]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    try {
      if (hideAdminMenuForSession) {
        window.sessionStorage.setItem(ADMIN_MENU_SESSION_KEY, "1");
      } else {
        window.sessionStorage.removeItem(ADMIN_MENU_SESSION_KEY);
      }
    } catch {
      // ignore session storage failures
    }
  }, [hideAdminMenuForSession]);

  useEffect(() => {
    if (typeof document === "undefined") return;

    document.documentElement.dataset.theme = themeMode;
    document.documentElement.style.colorScheme = themeMode;
    document.body.dataset.theme = themeMode;
  }, [themeMode]);

  useEffect(() => {
    if (!token) return;

    let cancelled = false;

    apiFetch("/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) {
          throw new Error("__AUTH_INVALID__");
        }

        if (!res.ok) throw new Error(await readApiError(res, "Falha ao atualizar sessão"));
        return res.json();
      })
      .then((profile) => {
        if (cancelled || !profile) return;

        setUser(profile);
        if (typeof profile.name === "string") setName(profile.name);
        if (typeof profile.email === "string") setEmail(profile.email);
        setQuestionTextSize(normalizeQuestionTextSize(profile.question_text_size));
      })
      .catch((err) => {
        if (err instanceof Error && err.message === "__AUTH_INVALID__") {
          clearLocalSessionState();
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (!user) {
      setQuestionTextSize(DEFAULT_QUESTION_TEXT_SIZE);
      return;
    }

    setQuestionTextSize(normalizeQuestionTextSize(user.question_text_size));
  }, [user?.id, user?.question_text_size]);

  useEffect(() => {
    if (!isAdmin && (mode === "admin" || mode === "usuarios")) {
      setMode("dashboard");
      return;
    }

    if (!isAdmin) {
      setAdminCommentFilterView("all");
    }
  }, [isAdmin, mode]);

  useEffect(() => {
    if (mode !== "usuarios" || !token || !isAdmin) return;
    void loadSystemUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, token, isAdmin]);

  useEffect(() => {
    if (mode !== "planos" || !token || !user) return;
    void loadBillingOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, token, user?.id]);

  useEffect(() => {
    if (!simuladoActive) return;
    const startedAt = Date.now() - simuladoElapsedSeconds * 1000;
    const timer = window.setInterval(() => {
      setSimuladoElapsedSeconds(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [simuladoActive]);

  useEffect(() => {
    if (!simuladoActive) return;
    if (simuladoElapsedSeconds < simuladoDurationSeconds) return;

    setSimuladoElapsedSeconds(simuladoDurationSeconds);
    void finalizeSimulado("expired");
    window.alert(`Tempo do simulado encerrado (${formatMinuteCountLabel(simuladoDurationMinutesValue)}).`);
  }, [simuladoActive, simuladoElapsedSeconds, simuladoDurationMinutesValue, simuladoDurationSeconds]);

  // Auth functions
  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError("");

    try {
      const res = await apiFetch("/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      if (!res.ok) {
        throw new Error(await readApiError(res, "Falha no login"));
      }

      const data = await res.json();
      setToken(data.access_token);
      setUser(data.user);
      setName(data.user.name);
      setEmail(data.user.email);
      setQuestionTextSize(normalizeQuestionTextSize(data.user.question_text_size));
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Erro ao fazer login");
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError("");

    try {
      const res = await apiFetch("/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name, password }),
      });

      if (!res.ok) {
        throw new Error(await readApiError(res, "Falha no cadastro"));
      }

      const data = await res.json();
      setToken(data.access_token);
      setUser(data.user);
      setName(data.user.name);
      setEmail(data.user.email);
      setQuestionTextSize(normalizeQuestionTextSize(data.user.question_text_size));
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Erro ao criar conta");
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleGoogleLogin() {
    try {
      const res = await apiFetch("/auth/google/url");
      if (!res.ok) {
        throw new Error(await readApiError(res, "Google OAuth não configurado"));
      }
      const data = await res.json();
      // Redirect to Google OAuth
      window.location.href = data.authorization_url;
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Erro ao iniciar login Google");
    }
  }

  function handleLogout() {
    if (token) {
      apiFetch("/auth/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {
        // Keep local logout resilient even if API is offline.
      });
    }

    clearLocalSessionState();
  }

  const visibleQuestionsByFormat = useMemo(() => {
    if (questionFormatFilter === "discursive") {
      return questions.filter((q) => isDiscursiveQuestion(q));
    }
    if (questionFormatFilter === "multiple_choice") {
      return questions.filter((q) => !isDiscursiveQuestion(q));
    }

    return questions;
  }, [questionFormatFilter, questions]);
  const areas = useMemo(() => ["Todas", ...Array.from(new Set(visibleQuestionsByFormat.map((q) => q.area)))], [visibleQuestionsByFormat]);
  const filteredQuestions = useMemo(() => {
    return area === "Todas" ? visibleQuestionsByFormat : visibleQuestionsByFormat.filter((q) => q.area === area);
  }, [area, visibleQuestionsByFormat]);
  const visibleAiCommentQuestionsByFormat = useMemo(() => {
    if (questionFormatFilter === "discursive") {
      return aiCommentQuestions.filter((q) => isDiscursiveQuestion(q));
    }
    if (questionFormatFilter === "multiple_choice") {
      return aiCommentQuestions.filter((q) => !isDiscursiveQuestion(q));
    }

    return aiCommentQuestions;
  }, [questionFormatFilter, aiCommentQuestions]);
  const aiCommentAreas = useMemo(
    () => ["Todas", ...Array.from(new Set(visibleAiCommentQuestionsByFormat.map((q) => q.area)))],
    [visibleAiCommentQuestionsByFormat]
  );
  const filteredAiCommentQuestions = useMemo(() => {
    return aiCommentArea === "Todas"
      ? visibleAiCommentQuestionsByFormat
      : visibleAiCommentQuestionsByFormat.filter((q) => q.area === aiCommentArea);
  }, [aiCommentArea, visibleAiCommentQuestionsByFormat]);
  const simuladoEligibleQuestions = useMemo(
    () => simuladoQuestionPool.filter((q) => !isDiscursiveQuestion(q)),
    [simuladoQuestionPool]
  );
  const simuladoQuestionLimit = useMemo(() => {
    if (!simuladoEligibleQuestions.length) return 0;
    return Math.min(simuladoEligibleQuestions.length, normalizeSimuladoQuestionTarget(simuladoQuestionTarget));
  }, [simuladoEligibleQuestions.length, simuladoQuestionTarget]);
  const simuladoQuestions = useMemo(
    () => buildSimuladoQuestions(simuladoEligibleQuestions, simuladoOrderSeed).slice(0, simuladoQuestionLimit),
    [simuladoEligibleQuestions, simuladoOrderSeed, simuladoQuestionLimit]
  );
  const activeQuestions = simuladoActive ? simuladoQuestions : filteredQuestions;
  const questionPageRevealAnswer = !simuladoActive || simuladoReviewMode === "treino";
  const simuladoQuestionInputValue = questionsLoading
    ? simuladoQuestionTarget
    : (simuladoEligibleQuestions.length
      ? Math.min(simuladoQuestionTarget, simuladoEligibleQuestions.length)
      : simuladoQuestionTarget);

  const current = activeQuestions[currentIndex] || activeQuestions[0];
  const aiCommentCurrent = filteredAiCommentQuestions[aiCommentCurrentIndex] || filteredAiCommentQuestions[0];
  const currentQuestionCount = activeQuestions.length;
  const aiCommentCurrentQuestionCount = filteredAiCommentQuestions.length;
  const answeredCount = questions.filter((q) => isQuestionAnswered(q, answers, showResult)).length;
  const aiCommentAnsweredCount = aiCommentQuestions.filter((q) => isQuestionAnswered(q, aiCommentAnswers, aiCommentShowResult)).length;
  const gradableQuestions = questions.filter((q) => !isDiscursiveQuestion(q));
  const aiCommentGradableQuestions = aiCommentQuestions.filter((q) => !isDiscursiveQuestion(q));
  const correctCount = gradableQuestions.filter((q) => answers[q.id] === q.gabarito).length;
  const aiCommentCorrectCount = aiCommentGradableQuestions.filter((q) => aiCommentAnswers[q.id] === q.gabarito).length;
  const gradableAnsweredCount = gradableQuestions.filter((q) => Boolean(answers[q.id])).length;
  const aiCommentGradableAnsweredCount = aiCommentGradableQuestions.filter((q) => Boolean(aiCommentAnswers[q.id])).length;
  const activeAnsweredCount = activeQuestions.filter((q) => isQuestionAnswered(q, answers, showResult)).length;
  const activeCorrectCount = activeQuestions.filter((q) => !isDiscursiveQuestion(q) && answers[q.id] === q.gabarito).length;
  const wrongQuestions = gradableQuestions.filter((q) => showResult[q.id] && answers[q.id] && answers[q.id] !== q.gabarito);
  const aiCommentWrongQuestions = aiCommentGradableQuestions.filter(
    (q) => aiCommentShowResult[q.id] && aiCommentAnswers[q.id] && aiCommentAnswers[q.id] !== q.gabarito
  );
  const progress = questions.length ? Math.round((answeredCount / questions.length) * 100) : 0;
  const aiCommentProgress = aiCommentQuestions.length
    ? Math.round((aiCommentAnsweredCount / aiCommentQuestions.length) * 100)
    : 0;
  const accuracy = gradableAnsweredCount ? Math.round((correctCount / gradableAnsweredCount) * 100) : 0;
  const aiCommentAccuracy = aiCommentGradableAnsweredCount
    ? Math.round((aiCommentCorrectCount / aiCommentGradableAnsweredCount) * 100)
    : 0;
  const activeProgress = currentQuestionCount ? Math.round((activeAnsweredCount / currentQuestionCount) * 100) : 0;
  const isLastActiveQuestion = currentQuestionCount > 0 && currentIndex === currentQuestionCount - 1;
  const isLastSimuladoQuestion = simuladoActive && isLastActiveQuestion;
  const isAiQuestionMode = adminCommentFilterSource === "ai";
  const questionPageLoading = isAdminFilteredQuestionMode ? aiCommentQuestionsLoading : questionsLoading;
  const questionPageAreas = isAdminFilteredQuestionMode ? aiCommentAreas : areas;
  const questionPageArea = isAdminFilteredQuestionMode ? aiCommentArea : area;
  const questionPageCurrent = isAdminFilteredQuestionMode ? aiCommentCurrent : current;
  const questionPageCurrentIndex = isAdminFilteredQuestionMode ? aiCommentCurrentIndex : currentIndex;
  const questionPageQuestionCount = isAdminFilteredQuestionMode ? aiCommentCurrentQuestionCount : currentQuestionCount;
  const questionPageAnsweredCount = isAdminFilteredQuestionMode ? aiCommentAnsweredCount : answeredCount;
  const questionPageCorrectCount = isAdminFilteredQuestionMode ? aiCommentCorrectCount : correctCount;
  const questionPageWrongQuestions = isAdminFilteredQuestionMode ? aiCommentWrongQuestions : wrongQuestions;
  const questionPageProgress = isAdminFilteredQuestionMode ? aiCommentProgress : progress;
  const questionPageAccuracy = isAdminFilteredQuestionMode ? aiCommentAccuracy : accuracy;
  const questionPageVisibleTotal = isAdminFilteredQuestionMode ? visibleAiCommentQuestionBankTotal : visibleQuestionBankTotal;
  const questionPageUsesSimulado = !isAdminFilteredQuestionMode && simuladoActive;
  const studyCategoryFocusNote = getStudyCategoryFocusNote(studyCategory);
  const dashboardHeroTitle = studyCategory === "estudo_geral" ? "Apoio complementar" : "Preparação Revalida";
  const dashboardHeroDescription = studyCategory === "estudo_geral"
    ? "Reforce base clínica e repertório sem sair da sua preparação para o Revalida."
    : "Treine 1ª e 2ª fase com questões, revisão e simulados no mesmo fluxo.";
  const questionPageSessionTitle = questionPageUsesSimulado
    ? "Simulado"
    : (adminCommentFilterSource === "not_ai" ? "Questões sem IA" : (isAiQuestionMode ? "Questões IA" : "Sessão"));
  const questionPageSessionDescription = questionPageUsesSimulado
    ? "Resumo rápido do simulado atual."
    : (adminCommentFilterSource === "not_ai"
      ? "Recorte só com comentários não gerados por IA."
      : (isAiQuestionMode ? "Recorte só com comentários gerados por IA." : "Resumo rápido do estudo."));
  const questionPageHeaderDescription = questionPageUsesSimulado
    ? "Resolva uma questão por vez com foco total no simulado em andamento."
    : (adminCommentFilterSource === "ai"
      ? "Banco filtrado para comentários gerados por IA."
      : (adminCommentFilterSource === "not_ai"
        ? "Banco filtrado para comentários oficiais ou sem IA."
        : (studyCategory === "estudo_geral"
          ? "Use o banco complementar para reforçar base e interpretação sem perder o foco do Revalida."
          : "Banco principal de treino para a 1ª e 2ª fase do Revalida.")));
  const questionFilterSummary = [
    `Categoria: ${getStudyCategoryLabel(studyCategory)}`,
    `Área: ${questionPageArea}`,
    `Formato: ${QUESTION_FORMAT_OPTIONS.find((item) => item.value === questionFormatFilter)?.label || "Todas"}`,
    `Fase: ${QUESTION_PHASE_OPTIONS.find((item) => item.value === questionPhase)?.label || "1ª fase"}`,
  ];
  if (isAdmin && adminCommentFilterSource === "ai") {
    questionFilterSummary.push("Comentários IA");
  } else if (isAdmin && adminCommentFilterSource === "not_ai") {
    questionFilterSummary.push("Comentários sem IA");
  }
  const respondedLabel = questionsLoading ? "Carregando..." : `${answeredCount}/${questions.length}`;
  const correctLabel = questionsLoading ? "Carregando..." : `${correctCount}`;
  const progressLabel = questionsLoading ? "Carregando..." : `${progress}%`;
  const simuladoElapsedLabel = useMemo(() => {
    const minutes = Math.floor(simuladoElapsedSeconds / 60).toString().padStart(2, "0");
    const seconds = (simuladoElapsedSeconds % 60).toString().padStart(2, "0");
    return `${minutes}:${seconds}`;
  }, [simuladoElapsedSeconds]);
  const simuladoDurationLabel = useMemo(() => formatSimulationDuration(simuladoDurationSeconds), [simuladoDurationSeconds]);
  const selectedSimulation = useMemo(
    () => simulationHistory.find((item) => item.id === selectedSimulationId) || simulationHistory[0] || null,
    [simulationHistory, selectedSimulationId]
  );
  const simulationStats = useMemo(() => {
    if (!simulationHistory.length) {
      return {
        total: 0,
        averageAccuracy: 0,
        bestAccuracy: 0,
        averageElapsed: 0,
        finalized: 0,
      };
    }

    const total = simulationHistory.length;
    const averageAccuracy = Math.round(simulationHistory.reduce((sum, item) => sum + item.accuracy, 0) / total);
    const bestAccuracy = Math.max(...simulationHistory.map((item) => item.accuracy));
    const averageElapsed = Math.round(simulationHistory.reduce((sum, item) => sum + item.elapsed_seconds, 0) / total);

    return {
      total,
      averageAccuracy,
      bestAccuracy,
      averageElapsed,
      finalized: total,
    };
  }, [simulationHistory]);

  const performanceByArea = areas.filter((item) => item !== "Todas").map((item) => {
    const qs = questions.filter((q) => q.area === item);
    const gradable = qs.filter((q) => !isDiscursiveQuestion(q));
    const answered = qs.filter((q) => isQuestionAnswered(q, answers, showResult));
    const correct = gradable.filter((q) => answers[q.id] === q.gabarito);
    const gradableAnswered = gradable.filter((q) => answers[q.id]);
    return {
      area: item,
      total: qs.length,
      answered: answered.length,
      correct: correct.length,
      accuracy: gradableAnswered.length ? Math.round((correct.length / gradableAnswered.length) * 100) : 0,
    };
  });

  const showAdminMenuSections = isAdmin && !hideAdminMenuForSession;
  const visibleNavItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  const menuNavItems = NAV_ITEMS.filter((item) => !item.adminOnly || showAdminMenuSections);
  const primaryNavItems = menuNavItems.filter((item) => item.key !== "admin" && item.key !== "usuarios");
  const adminNavItems = menuNavItems.filter((item) => item.key === "admin" || item.key === "usuarios");
  const adminReviewNavItems: Array<{ key: AdminCommentFilterView; label: string; icon: string }> = showAdminMenuSections
    ? [
        { key: "ai", label: "Questões IA", icon: "auto_awesome" },
        { key: "not_ai", label: "Questões sem IA", icon: "fact_check" },
      ]
    : [];
  const page = visibleNavItems.find((item) => item.key === mode) || visibleNavItems[0];
  const pageDescription = mode === "dashboard"
    ? "Painel da sua preparação para o Revalida"
    : mode === "questoes"
      ? questionPageHeaderDescription
      : mode === "simulado"
        ? "Monte, acompanhe e revise simulados com cara de prova"
      : mode === "planos"
          ? "Escolha seu plano Revalida e adicione apoio complementar se quiser"
          : mode === "usuarios"
            ? "Lista de usuários do sistema"
            : mode === "ranking"
              ? "Compare seu desempenho com o ranking atual"
              : "Cadastro e manutenção do banco";

  const AVAILABLE_PAYMENT_GATEWAYS = [
    { key: "stripe", label: "Stripe", description: "Cartões, PIX e wallets via Stripe." },
    { key: "paypal", label: "PayPal", description: "Checkout global com PayPal." },
    { key: "pagseguro", label: "PagSeguro", description: "Pagamentos brasileiros com boleto e cartão." },
  ];

  const selectedSystemUser = useMemo(
    () => systemUsers.find((item) => item.id === selectedSystemUserId) || systemUsers[0] || null,
    [selectedSystemUserId, systemUsers]
  );
  const filteredSystemUsers = useMemo(() => {
    const query = systemUsersQuery.trim().toLowerCase();
    if (!query) return systemUsers;

    return systemUsers.filter((item) => {
      const haystack = `${item.name} ${item.email}`.toLowerCase();
      return haystack.includes(query);
    });
  }, [systemUsers, systemUsersQuery]);
  const systemUserStats = useMemo(() => {
    const total = systemUsers.length;
    const active = systemUsers.filter((item) => item.is_active).length;
    const admins = systemUsers.filter((item) => item.is_admin).length;
    const withSimulations = systemUsers.filter((item) => item.simulations_count > 0).length;

    return { total, active, admins, withSimulations };
  }, [systemUsers]);
  const currentPlanCodesByCategory = {
    revalida: user?.current_plans_by_category?.revalida?.code || user?.current_plan_code || null,
    estudo_geral: user?.current_plans_by_category?.estudo_geral?.code || null,
  };
  const currentPlanCode = currentPlanCodesByCategory.revalida;
  const visibleBillingPlans = billingPlans.length
    ? billingPlans
    : [
        { code: "free", name: "Grátis", category: "revalida", price_cents: 0, monthly_question_limit: 1000, monthly_simulation_limit: null, description: "Para testar a plataforma.", is_current: currentPlanCodesByCategory.revalida === "free" },
        { code: "pro", name: "Pro", category: "revalida", price_cents: 2900, monthly_question_limit: 5000, monthly_simulation_limit: 40, description: "Banco completo e ritmo forte de estudo.", is_current: currentPlanCodesByCategory.revalida === "pro" },
        { code: "mentoria", name: "Mentoria", category: "revalida", price_cents: 9900, monthly_question_limit: 10000, monthly_simulation_limit: 120, description: "Pro + acompanhamento individual.", is_current: currentPlanCodesByCategory.revalida === "mentoria" },
        { code: "free_geral", name: "Grátis (Apoio geral)", category: "estudo_geral", price_cents: 0, monthly_question_limit: 1000, monthly_simulation_limit: null, description: "Para testar o banco complementar.", is_current: currentPlanCodesByCategory.estudo_geral === "free_geral" },
        { code: "pro_geral", name: "Pro (Apoio geral)", category: "estudo_geral", price_cents: 2900, monthly_question_limit: 5000, monthly_simulation_limit: 40, description: "Banco complementar para reforçar base e repertório.", is_current: currentPlanCodesByCategory.estudo_geral === "pro_geral" },
        { code: "mentoria_geral", name: "Mentoria (Apoio geral)", category: "estudo_geral", price_cents: 9900, monthly_question_limit: 10000, monthly_simulation_limit: 120, description: "Apoio complementar com acompanhamento individual.", is_current: currentPlanCodesByCategory.estudo_geral === "mentoria_geral" },
      ];

  const resolveSimulationLimitForCategory = (category: StudyCategory): number | null => {
    const currentPlan = user?.current_plans_by_category?.[category];
    const directLimit = normalizeMonthlySimulationLimit(currentPlan?.monthly_simulation_limit);
    if (directLimit !== null) {
      return directLimit;
    }

    const code = currentPlanCodesByCategory[category];
    const fallbackPlan = visibleBillingPlans.find((plan) => plan.code === code && (plan.category || "revalida") === category);
    return normalizeMonthlySimulationLimit(fallbackPlan?.monthly_simulation_limit);
  };

  const monthlySimulationCount = useMemo(() => {
    const now = new Date();
    return simulationHistory.filter((record) => {
      const rawDate = record.started_at || record.ended_at;
      if (!rawDate) return false;
      const parsed = new Date(rawDate);
      if (Number.isNaN(parsed.getTime())) return false;

      return parsed.getFullYear() === now.getFullYear() && parsed.getMonth() === now.getMonth();
    }).length;
  }, [simulationHistory]);

  const simuladoMonthlySimulationLimit = useMemo(() => {
    const selected = Array.from(new Set(simuladoCategories.length ? simuladoCategories : [studyCategory]));
    const limits = selected.map((category) => resolveSimulationLimitForCategory(category));
    if (limits.every((value) => value === null)) return null;

    const numericLimits = limits.filter((value): value is number => value !== null);
    return numericLimits.length ? Math.min(...numericLimits) : null;
  }, [currentPlanCodesByCategory.estudo_geral, currentPlanCodesByCategory.revalida, simuladoCategories, studyCategory, user?.current_plans_by_category, visibleBillingPlans]);

  const simuladoRemainingThisMonth = simuladoMonthlySimulationLimit === null
    ? null
    : Math.max(0, simuladoMonthlySimulationLimit - monthlySimulationCount);
  const simuladoLimitReached = simuladoMonthlySimulationLimit !== null && monthlySimulationCount >= simuladoMonthlySimulationLimit;
  const simuladoCanStart = !questionsLoading
    && !simuladoQuestionPoolLoading
    && !simulationHistoryLoading
    && !simuladoLimitReached
    && simuladoQuestions.length > 0;
  const simuladoUsageSummary = simuladoMonthlySimulationLimit === null
    ? `Simulados neste mês: ${formatCount(monthlySimulationCount)} · ilimitados no plano atual`
    : `Simulados neste mês: ${formatCount(monthlySimulationCount)} de ${formatCount(simuladoMonthlySimulationLimit)} · restam ${formatCount(simuladoRemainingThisMonth ?? 0)}`;

  const billingPlansByCategory = useMemo(() => {
    const revalida = visibleBillingPlans.filter((plan) => (plan.category || "revalida") === "revalida");
    const geral = visibleBillingPlans.filter((plan) => (plan.category || "revalida") === "estudo_geral");
    return { revalida, geral };
  }, [visibleBillingPlans]);

  const selectedPlan =
    visibleBillingPlans.find((plan) => plan.code === selectedPlanCode) ||
    (currentPlanCode ? visibleBillingPlans.find((plan) => plan.code === currentPlanCode) : null) ||
    visibleBillingPlans[0];

  useEffect(() => {
    if (!visibleBillingPlans.length) return;
    const exists = visibleBillingPlans.some((plan) => plan.code === selectedPlanCode);
    if (exists) return;
    const fallback = (currentPlanCode && visibleBillingPlans.some((plan) => plan.code === currentPlanCode))
      ? (currentPlanCode as string)
      : visibleBillingPlans[0].code;
    setSelectedPlanCode(fallback);
  }, [currentPlanCode, selectedPlanCode, visibleBillingPlans]);

  useEffect(() => {
    if (!areas.includes(area)) {
      setArea("Todas");
      return;
    }

    setCurrentIndex((prev) => Math.min(prev, Math.max(filteredQuestions.length - 1, 0)));
  }, [areas, area, filteredQuestions.length]);

  useEffect(() => {
    if (!aiCommentAreas.includes(aiCommentArea)) {
      setAiCommentArea("Todas");
      return;
    }

    setAiCommentCurrentIndex((prev) => Math.min(prev, Math.max(filteredAiCommentQuestions.length - 1, 0)));
  }, [aiCommentAreas, aiCommentArea, filteredAiCommentQuestions.length]);

  useEffect(() => {
    const dialog = cardDialogRef.current;
    if (!dialog) return;

    if (isCardDialogOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
      return;
    }

    if (dialog.open) {
      dialog.close();
    }
  }, [isCardDialogOpen]);

  async function loadSystemUsers() {
    if (!token || !isAdmin) return;

    setSystemUsersLoading(true);
    setSystemUsersError("");

    try {
      const res = await apiFetch("/users", {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        throw new Error(await readApiError(res, "Falha ao carregar usuários"));
      }

      const payload = await res.json();
      const normalized = normalizeSystemUsers(extractSystemUsersFromPayload(payload));
      setSystemUsers(normalized);
      setSelectedSystemUserId((prev) => (prev && normalized.some((item) => item.id === prev) ? prev : normalized[0]?.id ?? null));
    } catch (err) {
      setSystemUsers([]);
      setSelectedSystemUserId(null);
      setSystemUsersError(err instanceof Error ? err.message : "Falha ao carregar usuários");
    } finally {
      setSystemUsersLoading(false);
    }
  }

  function mergeBillingUserPatch(patch: Partial<DashboardUser> | null | undefined) {
    if (!patch) return;

    setUser((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        ...patch,
      };
    });
  }

  async function loadBillingOverview() {
    if (!token || !user) return;

    setBillingLoading(true);
    setBillingError("");

    try {
      const res = await apiFetch("/billing/overview", {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        throw new Error(await readApiError(res, "Falha ao carregar planos"));
      }

      const payload = await res.json();
      setBillingPlans(extractBillingPlans(payload));
      setActivePaymentSession(extractPaymentSession(payload));
    } catch (err) {
      setBillingError(err instanceof Error ? err.message : "Falha ao carregar planos");
    } finally {
      setBillingLoading(false);
    }
  }

  async function startMockCheckout(planCode: string) {
    if (!token || !user) return;

    setBillingActionLoading(`checkout:${planCode}`);
    setBillingError("");
    setBillingMessage("");

    try {
      const plan = visibleBillingPlans.find((item) => item.code === planCode) || null;
      const res = await apiFetch("/billing/checkout", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ plan_code: planCode, plan_category: plan?.category || "revalida" }),
      });

      if (!res.ok) {
        throw new Error(await readApiError(res, "Falha ao iniciar checkout"));
      }

      const payload = await res.json();
      setActivePaymentSession(extractPaymentSession(payload));
      mergeBillingUserPatch(payload.user as Partial<DashboardUser> | undefined);
      setBillingMessage(
        typeof payload.message === "string" && payload.message.trim()
          ? payload.message
          : "Checkout mock criado."
      );
      await loadBillingOverview();
      await loadMonthlyUsage();
    } catch (err) {
      setBillingError(err instanceof Error ? err.message : "Falha ao iniciar checkout");
    } finally {
      setBillingActionLoading("");
    }
  }

  async function confirmMockPayment(sessionId: number) {
    if (!token || !user) return;

    setBillingActionLoading(`confirm:${sessionId}`);
    setBillingError("");
    setBillingMessage("");

    try {
      const res = await apiFetch(`/billing/payment-sessions/${sessionId}/confirm`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        throw new Error(await readApiError(res, "Falha ao confirmar pagamento mock"));
      }

      const payload = await res.json();
      setActivePaymentSession(extractPaymentSession(payload));
      mergeBillingUserPatch(payload.user as Partial<DashboardUser> | undefined);
      setBillingMessage(
        typeof payload.message === "string" && payload.message.trim()
          ? payload.message
          : "Pagamento mock confirmado."
      );
      await loadBillingOverview();
      await loadMonthlyUsage();
    } catch (err) {
      setBillingError(err instanceof Error ? err.message : "Falha ao confirmar pagamento mock");
    } finally {
      setBillingActionLoading("");
    }
  }

  async function cancelMockPayment(sessionId: number) {
    if (!token || !user) return;

    setBillingActionLoading(`cancel:${sessionId}`);
    setBillingError("");
    setBillingMessage("");

    try {
      const res = await apiFetch(`/billing/payment-sessions/${sessionId}/cancel`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        throw new Error(await readApiError(res, "Falha ao cancelar checkout mock"));
      }

      const payload = await res.json();
      setActivePaymentSession(extractPaymentSession(payload));
      mergeBillingUserPatch(payload.user as Partial<DashboardUser> | undefined);
      setBillingMessage(
        typeof payload.message === "string" && payload.message.trim()
          ? payload.message
          : "Checkout mock cancelado."
      );
      await loadBillingOverview();
      await loadMonthlyUsage();
    } catch (err) {
      setBillingError(err instanceof Error ? err.message : "Falha ao cancelar checkout mock");
    } finally {
      setBillingActionLoading("");
    }
  }

  function saveCardForm(): boolean {
    if (selectedGateway === "stripe") {
      if (!cardForm.cardholder_name.trim() || !cardForm.card_number.trim() || !cardForm.card_expiry.trim() || !cardForm.card_cvv.trim()) {
        setCardFormMessage("Preencha titular, número, validade e CVV para salvar.");
        return false;
      }

      const cardNumberDigits = normalizeOnlyDigits(cardForm.card_number, 19);
      const cvvDigits = normalizeOnlyDigits(cardForm.card_cvv, 4);
      const cpfDigits = normalizeOnlyDigits(cardForm.card_cpf, 11);
      if (!validateCardLuhn(cardNumberDigits)) {
        setCardFormMessage("Número do cartão inválido.");
        return false;
      }
      if (!validateCardExpiry(cardForm.card_expiry)) {
        setCardFormMessage("Validade inválida (MM/AA).");
        return false;
      }
      if (cvvDigits.length < 3 || cvvDigits.length > 4) {
        setCardFormMessage("CVV deve ter 3 ou 4 dígitos.");
        return false;
      }
      if (cardForm.card_cpf.trim() && !validateCpf(cpfDigits)) {
        setCardFormMessage("CPF inválido.");
        return false;
      }

      setCardFormMessage("Dados do cartão salvos localmente para simulação (sem persistência real no backend).");
      return true;
    }

    if (selectedGateway === "paypal") {
      if (!payPalForm.name.trim() || !payPalForm.email.trim() || !payPalForm.phone.trim() || !payPalForm.password.trim()) {
        setCardFormMessage("Preencha nome, e-mail, telefone e senha do PayPal para salvar.");
        return false;
      }

      if (!isValidEmail(payPalForm.email)) {
        setCardFormMessage("Digite um e-mail de PayPal válido.");
        return false;
      }

      setCardFormMessage("Dados do PayPal salvos localmente para simulação (sem persistência real no backend).");
      return true;
    }

    if (selectedGateway === "pagseguro") {
      if (!pagSeguroForm.name.trim() || !pagSeguroForm.cpf_cnpj.trim() || !pagSeguroForm.phone.trim()) {
        setCardFormMessage("Preencha nome, documento e telefone para salvar.");
        return false;
      }

      const cpfCnpjDigits = normalizeOnlyDigits(pagSeguroForm.cpf_cnpj, 14);
      if (cpfCnpjDigits.length !== 11 && cpfCnpjDigits.length !== 14) {
        setCardFormMessage("CPF/CNPJ inválido (use 11 ou 14 dígitos).");
        return false;
      }

      setCardFormMessage("Dados do PagSeguro salvos localmente para simulação (sem persistência real no backend).");
      return true;
    }

    setCardFormMessage("Gateway não suportado no fluxo mock.");
    return true;
  }

  function closeCardDialog(): void {
    setIsCardDialogOpen(false);
  }

  const ranking = [...RANKING_MOCK, { nome: name || "Você", acertos: correctCount, questoes: Math.max(answeredCount, 1) }]
    .map((r) => ({ ...r, aproveitamento: Math.round((r.acertos / r.questoes) * 100) }))
    .sort((a, b) => b.aproveitamento - a.aproveitamento);

  function reset() {
    if (!window.confirm("Tem certeza? Isso limpará progresso e respostas.")) return;
    setAnswers({});
    setAiCommentAnswers({});
    setShowResult({});
    setAiCommentShowResult({});
    setSimuladoActive(false);
    setSimuladoElapsedSeconds(0);
    simuladoBaselineRef.current = null;
    saveSimuladoBaseline(null);
    setCurrentIndex(0);
    setAiCommentCurrentIndex(0);
    setArea("Todas");
    setAiCommentArea("Todas");
    setMode("dashboard");
  }

  function changeArea(value: string) {
    if (simuladoActive) return;
    setArea(value);
    setCurrentIndex(0);
  }

  function resetQuestionPageFilters() {
    if (simuladoActive && !isAdminFilteredQuestionMode) return;

    setArea("Todas");
    setCurrentIndex(0);
    setAiCommentArea("Todas");
    setAiCommentCurrentIndex(0);
    setQuestionFormatFilter("all");
    setAdminCommentFilterView("all");
  }

  function restoreDefaultQuestionBank() {
    if (simuladoActive && !isAdminFilteredQuestionMode) return;

    resetQuestionPageFilters();
    setStudyCategory(DEFAULT_STUDY_CATEGORY);
    setQuestionPhase(DEFAULT_QUESTION_PHASE);
    void refreshQuestions(false, DEFAULT_STUDY_CATEGORY, DEFAULT_QUESTION_PHASE);
  }

  function changeStudyCategory(value: StudyCategory) {
    if ((simuladoActive && !isAdminFilteredQuestionMode) || value === studyCategory) return;
    setStudyCategory(value);
    if (isAdminFilteredQuestionMode && adminCommentFilterSource) {
      setAiCommentArea("Todas");
      setAiCommentCurrentIndex(0);
      void refreshAiCommentQuestions(false, value, questionPhase, adminCommentFilterSource);
      return;
    }

    setArea("Todas");
    setCurrentIndex(0);
    void refreshQuestions(false, value, questionPhase);
  }

  function changeQuestionPhase(value: QuestionPhase) {
    if ((simuladoActive && !isAdminFilteredQuestionMode) || value === questionPhase) return;
    setQuestionPhase(value);
    setArea("Todas");
    setCurrentIndex(0);
    setAiCommentArea("Todas");
    setAiCommentCurrentIndex(0);
    void refreshQuestions(false, studyCategory, value);
    if (isAdminFilteredQuestionMode && adminCommentFilterSource) {
      void refreshAiCommentQuestions(false, studyCategory, value, adminCommentFilterSource);
    }
  }

  function changeQuestionFormatFilter(value: QuestionFormatFilter) {
    if ((simuladoActive && !isAdminFilteredQuestionMode) || value === questionFormatFilter) return;
    setQuestionFormatFilter(value);
    setArea("Todas");
    setCurrentIndex(0);
    setAiCommentArea("Todas");
    setAiCommentCurrentIndex(0);
  }

  function toggleSimuladoCategory(value: StudyCategory) {
    if (simuladoActive) return;

    setSimuladoCategories((prev) => {
      const current = Array.from(new Set(prev.length ? prev : [DEFAULT_STUDY_CATEGORY]));
      if (current.includes(value)) {
        if (current.length === 1) return current;
        return current.filter((item) => item !== value);
      }

      return [...current, value];
    });
  }

  function choose(letter: AlternativeLetter) {
    if (!current || showResult[current.id] || isDiscursiveQuestion(current)) return;
    setAnswers((prev) => ({ ...prev, [current.id]: letter }));
  }

  function changeAiCommentArea(value: string) {
    setAiCommentArea(value);
    setAiCommentCurrentIndex(0);
  }

  function chooseAiComment(letter: AlternativeLetter) {
    if (!aiCommentCurrent || aiCommentShowResult[aiCommentCurrent.id] || isDiscursiveQuestion(aiCommentCurrent)) return;
    setAiCommentAnswers((prev) => ({ ...prev, [aiCommentCurrent.id]: letter }));
  }

  function toggleAiRationale(questionId: number) {
    setAiRationaleByQuestion((prev) => ({ ...prev, [questionId]: !prev[questionId] }));
  }

  function confirmAnswer() {
    if (!current || showResult[current.id]) return;
    if (!isDiscursiveQuestion(current) && !answers[current.id]) return;

    setShowResult((prev) => ({ ...prev, [current.id]: true }));

    void (async () => {
      if (token) {
        try {
          const res = await apiFetch(`/questions/${current.id}/attempt`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              study_category: studyCategory,
              is_correct: isDiscursiveQuestion(current) ? null : answers[current.id] === current.gabarito,
            }),
          });

          if (!res.ok) {
            const msg = await readApiError(res, "Limite mensal atingido");
            setBillingMessage(msg);
            await loadMonthlyUsage();
            return;
          }
        } catch {
          // Fail open: do not block study if backend is offline.
        }
      }

      setShowResult((prev) => ({ ...prev, [current.id]: true }));
      void loadMonthlyUsage();

      if (isLastSimuladoQuestion) {
        void finalizeSimulado("completed");
      }
    })();
  }

  function confirmAiCommentAnswer() {
    if (!aiCommentCurrent || aiCommentShowResult[aiCommentCurrent.id]) return;
    if (!isDiscursiveQuestion(aiCommentCurrent) && !aiCommentAnswers[aiCommentCurrent.id]) return;

    setAiCommentShowResult((prev) => ({ ...prev, [aiCommentCurrent.id]: true }));

    void (async () => {
      if (token) {
        try {
          const res = await apiFetch(`/questions/${aiCommentCurrent.id}/attempt`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              study_category: studyCategory,
              is_correct: isDiscursiveQuestion(aiCommentCurrent) ? null : aiCommentAnswers[aiCommentCurrent.id] === aiCommentCurrent.gabarito,
            }),
          });

          if (!res.ok) {
            const msg = await readApiError(res, "Limite mensal atingido");
            setBillingMessage(msg);
            await loadMonthlyUsage();
            return;
          }
        } catch {
          // Fail open
        }
      }

      setAiCommentShowResult((prev) => ({ ...prev, [aiCommentCurrent.id]: true }));
      void loadMonthlyUsage();
    })();
  }

  function nextQuestion() {
    if (isLastSimuladoQuestion) {
      void finalizeSimulado("completed");
      return;
    }

    setCurrentIndex((prev) => Math.min(prev + 1, Math.max(currentQuestionCount - 1, 0)));
  }

  function prevQuestion() {
    setCurrentIndex((prev) => Math.max(prev - 1, 0));
  }

  function nextAiCommentQuestion() {
    setAiCommentCurrentIndex((prev) => Math.min(prev + 1, Math.max(aiCommentCurrentQuestionCount - 1, 0)));
  }

  function prevAiCommentQuestion() {
    setAiCommentCurrentIndex((prev) => Math.max(prev - 1, 0));
  }

  async function persistQuestionTextSize(nextSize: number) {
    if (!token || !user) return;

    try {
      const res = await apiFetch("/auth/me", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ question_text_size: nextSize }),
      });

      if (!res.ok) {
        throw new Error(await readApiError(res, "Falha ao salvar preferência"));
      }

      const profile = await res.json();
      setUser(profile);
      setQuestionTextSize(normalizeQuestionTextSize(profile.question_text_size));
    } catch {
      // Keep the UI responsive even if persistence fails temporarily.
    }
  }

  function changeQuestionTextSize(delta: number) {
    setQuestionTextSize((prev) => {
      const next = Math.min(MAX_QUESTION_TEXT_SIZE, Math.max(MIN_QUESTION_TEXT_SIZE, prev + delta));
      void persistQuestionTextSize(next);
      return next;
    });
  }

  function undoLastQuestion() {
    if (questions.length <= INITIAL_QUESTIONS.length) return;
    setQuestions((prev) => prev.slice(0, -1));
  }

  function changeSimuladoQuestionTarget(rawValue: string) {
    const parsed = Number(rawValue);
    const normalized = normalizeSimuladoQuestionTarget(Number.isFinite(parsed) ? parsed : DEFAULT_SIMULADO_QUESTION_COUNT);
    setSimuladoQuestionTarget(simuladoEligibleQuestions.length ? Math.min(normalized, simuladoEligibleQuestions.length) : normalized);
  }

  function changeSimuladoDurationMinutes(rawValue: string) {
    const parsed = Number(rawValue);
    setSimuladoDurationMinutes(
      normalizeSimuladoDurationMinutes(Number.isFinite(parsed) ? parsed : DEFAULT_SIMULADO_DURATION_MINUTES)
    );
  }

  function openQuestionView(view: AdminCommentFilterView = "all") {
    if (view === "all") {
      setAdminCommentFilterView("all");
      setMode("questoes");
      return;
    }

    setAdminCommentFilterView(view);
    setShowQuestionAdvancedFilters(true);
    setAiCommentArea("Todas");
    setAiCommentCurrentIndex(0);
    setMode("questoes");
  }

  function handleNavSelection(key: string) {
    if (key === "questoes") {
      openQuestionView("all");
      return;
    }

    setMode(key);
  }

  function buildSimulationRecord(status: SimulationStatus): SimulationRecord {
    const elapsedSeconds = Math.min(simuladoElapsedSeconds, simuladoDurationSeconds);
    const answeredQuestions = simuladoQuestions.filter((q) => Boolean(answers[q.id])).length;
    const correctQuestions = simuladoQuestions.filter((q) => answers[q.id] === q.gabarito).length;
    const accuracyValue = answeredQuestions ? Math.round((correctQuestions / answeredQuestions) * 100) : 0;
    const now = new Date();

    return {
      id: `local-${now.getTime()}-${Math.random().toString(16).slice(2, 8)}`,
      user_id: user?.id,
      title: `Simulado · ${formatQuestionCountLabel(simuladoQuestions.length)} · ${formatMinuteCountLabel(simuladoDurationMinutesValue)}`,
      area: "Todas",
      status,
      started_at: new Date(now.getTime() - elapsedSeconds * 1000).toISOString(),
      ended_at: now.toISOString(),
      duration_seconds: simuladoDurationSeconds,
      elapsed_seconds: elapsedSeconds,
      total_questions: simuladoQuestions.length,
      answered_questions: answeredQuestions,
      correct_questions: correctQuestions,
      accuracy: accuracyValue,
    };
  }

  async function persistSimulationRecord(record: SimulationRecord): Promise<SimulationRecord> {
    if (!token || !user) {
      const localRecords = normalizeSimulationRecords([record, ...loadLocalSimulationHistory(user?.id)]);
      saveLocalSimulationHistory(user?.id, localRecords);
      setSimulationHistory(localRecords);
      setSelectedSimulationId(record.id);
      return record;
    }

    try {
      const res = await apiFetch("/simulations", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(record),
      });

      if (!res.ok) {
        throw new Error(await readApiError(res, "Falha ao salvar simulado"));
      }

      const payload = await res.json();
      const saved = extractSimulationRecordsFromPayload(payload)[0] ?? record;
      const merged = normalizeSimulationRecords([saved, ...loadLocalSimulationHistory(user.id)]);
      setSimulationHistory(merged);
      setSelectedSimulationId(saved.id);
      saveLocalSimulationHistory(user.id, merged);
      return saved;
    } catch {
      const localRecords = normalizeSimulationRecords([record, ...loadLocalSimulationHistory(user.id)]);
      saveLocalSimulationHistory(user.id, localRecords);
      setSimulationHistory(localRecords);
      setSelectedSimulationId(record.id);
      return record;
    }
  }

  async function finalizeSimulado(status: SimulationStatus) {
    if (simuladoFinalizeLockRef.current) return;
    simuladoFinalizeLockRef.current = true;

    const record = buildSimulationRecord(status);
    setSimuladoActive(false);
    setMode("simulado");
    await persistSimulationRecord(record);

    const baseline = simuladoBaselineRef.current;
    if (baseline) {
      setArea(baseline.area);
      setCurrentIndex(baseline.currentIndex);
      setAnswers(baseline.answers);
      setShowResult(baseline.showResult);
      setSimuladoOrderSeed(baseline.questionOrderSeed || 1);
    }
    simuladoBaselineRef.current = null;
    saveSimuladoBaseline(null);
  }

  function startSimulado() {
    if (simuladoActive) return;
    if (simulationHistoryLoading) {
      window.alert("Aguarde o histórico carregar para validar o limite mensal de simulados.");
      return;
    }
    if (simuladoLimitReached) {
      window.alert("Você atingiu o limite mensal de simulados do plano atual.");
      return;
    }
    if (!simuladoCanStart) return;

    simuladoFinalizeLockRef.current = false;
    const nextSeed = Math.floor(Math.random() * 2_147_483_647) || 1;
    const baseline: SimuladoBaseline = {
      area,
      currentIndex,
      answers,
      showResult,
      questionOrderSeed: nextSeed,
    };
    simuladoBaselineRef.current = baseline;
    saveSimuladoBaseline(baseline);
    setSimuladoOrderSeed(nextSeed);
    setArea("Todas");
    setCurrentIndex(0);
    setAnswers({});
    setShowResult({});
    setSimuladoElapsedSeconds(0);
    setSimuladoActive(true);
    setMode("questoes");
  }

  function stopSimulado() {
    void finalizeSimulado("stopped");
  }

  async function addQuestion(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!adminForm.enunciado.trim()) return;

    const gabarito = (["A", "B", "C", "D", "E"].includes(adminForm.gabarito)
      ? adminForm.gabarito
      : "A") as AlternativeLetter;

    const payload: Omit<Question, "id"> = {
      area: adminForm.area,
      tema: adminForm.tema,
      dificuldade: adminForm.dificuldade,
      enunciado: adminForm.enunciado,
      alternativas: { A: adminForm.A, B: adminForm.B, C: adminForm.C, D: adminForm.D, E: adminForm.E },
      gabarito,
      comentario: adminForm.comentario,
    };

    try {
      const res = await apiFetch("/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Erro ao salvar");
      const saved = (await res.json()) as Question;
      setQuestions((prev) => [...prev, saved]);
    } catch {
      const localFallback: Question = { id: Date.now(), ...payload };
      setQuestions((prev) => [...prev, localFallback]);
      alert("API Laravel offline. Questão adicionada só localmente por enquanto.");
    }

    setAdminForm((prev) => ({ ...prev, enunciado: "", A: "", B: "", C: "", D: "", E: "", comentario: "" }));
  }

  if (!token || !user) {
    return (
      <>
        <AppStyles />
        {apiPendingCount > 0 && (
          <div className="global-loader" aria-live="polite" aria-busy="true">
            <div className="global-loader-track">
              <div className="global-loader-bar" />
            </div>
            <div className="global-loader-label">
              <span className="mini-spinner" />
              Carregando...
            </div>
          </div>
        )}
        <div className="login-page">
          <section className="login-hero">
            <div className="brand-row">
              <div className="brand-logo"><Icon>local_library</Icon></div>
              <div>
                <h1>Revalida</h1>
                <p>Preparação focada</p>
              </div>
            </div>

            <div className="hero-copy">
              <h2>Prepare-se para o Revalida com foco, repetição e revisão.</h2>
              <p>Questões, discursivas, simulados e apoio complementar para sustentar sua aprovação sem dispersar o estudo.</p>
            </div>

            <div className="hero-stats">
              <div className="hero-stat"><b>1ª</b><span>fase objetiva</span></div>
              <div className="hero-stat"><b>2ª</b><span>fase discursiva</span></div>
              <div className="hero-stat"><b>+</b><span>apoio de base</span></div>
            </div>
          </section>

          <section className="login-panel">
            <div className="login-panel-inner">
            <ThemeToggleButton
              themeMode={themeMode}
              onToggle={() => setThemeMode((prev) => (prev === "dark" ? "light" : "dark"))}
            />
            <div className="card login-card">
              <div className="card-content">
                <h3>{isRegister ? "Criar conta" : "Entrar"}</h3>
                <p className="subtitle">{isRegister ? "Crie sua conta para salvar seu progresso." : "Acesse seu painel de estudo e continue de onde parou."}</p>

                <form onSubmit={isRegister ? handleRegister : handleLogin}>
                  {isRegister && (
                    <div style={{ marginBottom: 18 }}>
                      <label className="field-label">Nome</label>
                      <input className="md-input" placeholder="Ex: Marco" value={name} onChange={(e) => setName(e.target.value)} required />
                    </div>
                  )}

                  <div style={{ marginBottom: 18 }}>
                    <label className="field-label">E-mail</label>
                    <input className="md-input" type="email" placeholder="voce@email.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
                  </div>

                  <div style={{ marginBottom: 26 }}>
                    <label className="field-label">Senha</label>
                    <input className="md-input" type="password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} required />
                  </div>

                  {authError && (
                    <div style={{ marginBottom: 18, padding: "12px 16px", borderRadius: 12, background: "var(--danger-bg)", color: "var(--danger-text)", fontSize: 14, fontWeight: 600 }}>
                      {authError}
                    </div>
                  )}

                  <button className="md-btn primary block" type="submit" disabled={authLoading}>
                    {authLoading ? "Aguarde..." : (isRegister ? "Criar conta" : "Entrar no painel")} <Icon>arrow_forward</Icon>
                  </button>
                </form>

                <div style={{ marginTop: 20, display: "flex", flexDirection: "column", gap: 12 }}>
                  <button className="md-btn outline block" onClick={handleGoogleLogin} type="button">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                    </svg>
                    Continuar com Google
                  </button>

                  <button
                    className="md-btn"
                    style={{ background: "transparent", color: "var(--muted-2)", fontSize: 14, fontWeight: 700, height: 40 }}
                    onClick={() => { setIsRegister(!isRegister); setAuthError(""); }}
                    type="button"
                  >
                    {isRegister ? "Já tem conta? Entrar" : "Não tem conta? Criar"}
                  </button>
                </div>
              </div>
            </div>
            </div>
          </section>
        </div>
      </>
    );
  }

  return (
    <>
      <AppStyles />
      {apiPendingCount > 0 && (
        <div className="global-loader" aria-live="polite" aria-busy="true">
          <div className="global-loader-track">
            <div className="global-loader-bar" />
          </div>
          <div className="global-loader-label">
            <span className="mini-spinner" />
            Carregando...
          </div>
        </div>
      )}
      <div className="app-shell">
        <div className="layout">
          <aside className="sidebar">
            <div className="sidebar-brand">
              <div className="logo"><Icon>local_library</Icon></div>
              <div>
                <h2>Revalida</h2>
                <p>Preparação focada</p>
              </div>
            </div>

            <div className="nav-list" role="navigation" aria-label="Navegacao principal">
              <div className="sidebar-nav-section">
                <span className="sidebar-section-label">Estudo</span>
                {primaryNavItems.map((item) => {
                  const isCurrent = item.key === "questoes"
                    ? mode === "questoes" && adminCommentFilterView === "all"
                    : mode === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      className="nav-btn"
                      data-current={isCurrent ? "true" : "false"}
                      style={{
                        width: "100%",
                        backgroundColor: isCurrent ? "var(--nav-active-bg)" : "transparent",
                        color: isCurrent ? "var(--primary)" : "var(--muted-2)",
                        boxShadow: isCurrent ? "inset 0 0 0 1px rgba(63,81,181,.04)" : "none",
                      }}
                      onClick={() => handleNavSelection(item.key)}
                    >
                      <span className="nav-btn-icon">
                        <Icon>{item.icon}</Icon>
                      </span>
                      <span className="nav-btn-label">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {isAdmin && adminNavItems.length > 0 && (
                <div className="sidebar-nav-section">
                  <span className="sidebar-section-label">Administração</span>
                  {adminNavItems.map((item) => {
                    const isCurrent = mode === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        className="nav-btn"
                        data-current={isCurrent ? "true" : "false"}
                        style={{
                          width: "100%",
                          backgroundColor: isCurrent ? "var(--nav-active-bg)" : "transparent",
                          color: isCurrent ? "var(--primary)" : "var(--muted-2)",
                          boxShadow: isCurrent ? "inset 0 0 0 1px rgba(63,81,181,.04)" : "none",
                        }}
                        onClick={() => handleNavSelection(item.key)}
                      >
                        <span className="nav-btn-icon">
                          <Icon>{item.icon}</Icon>
                        </span>
                        <span className="nav-btn-label">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {isAdmin && adminReviewNavItems.length > 0 && (
                <div className="sidebar-nav-section">
                  <span className="sidebar-section-label">Conferência</span>
                  {adminReviewNavItems.map((item) => {
                    const isCurrent = mode === "questoes" && adminCommentFilterView === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        className="nav-btn"
                        data-current={isCurrent ? "true" : "false"}
                        style={{
                          width: "100%",
                          backgroundColor: isCurrent ? "var(--nav-active-bg)" : "transparent",
                          color: isCurrent ? "var(--primary)" : "var(--muted-2)",
                          boxShadow: isCurrent ? "inset 0 0 0 1px rgba(63,81,181,.04)" : "none",
                        }}
                        onClick={() => openQuestionView(item.key as AdminCommentFilterView)}
                      >
                        <span className="nav-btn-icon">
                          <Icon>{item.icon}</Icon>
                        </span>
                        <span className="nav-btn-label">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="sidebar-user">
              <div className="sidebar-user-head">
                {user?.avatar_url ? (
                  <img src={user.avatar_url} alt={user.name} className="sidebar-avatar" />
                ) : (
                  <div className="sidebar-avatar sidebar-avatar-fallback">
                    {user?.name?.charAt(0).toUpperCase() || "?"}
                  </div>
                )}
                <div className="sidebar-user-copy">
                  <div className="sidebar-user-title-row">
                    <b>{user?.name}</b>
                    {isAdmin && <span className="sidebar-role-badge">Admin</span>}
                  </div>
                  <span className="sidebar-user-email">{user?.email}</span>
                </div>
              </div>
              <div className="sidebar-preference">
                <div className="sidebar-preference-copy">
                  <strong>IA do sistema</strong>
                  <small>{aiEnabled ? "Ligada no servidor via .env" : "Desligada no servidor via .env"}</small>
                </div>
                <span className={`status-pill ${aiEnabled ? "green" : "red"}`}>
                  {aiEnabled ? "Ligada" : "Desligada"}
                </span>
              </div>
              {isAdmin && (
                <label className="sidebar-session-toggle">
                  <input
                    type="checkbox"
                    checked={hideAdminMenuForSession}
                    onChange={(e) => setHideAdminMenuForSession(e.target.checked)}
                  />
                  <span className="sidebar-session-toggle-copy">
                    <strong>Ocultar atalhos admin</strong>
                    <small>Só nesta sessão do navegador.</small>
                  </span>
                </label>
              )}
              <div className="sidebar-actions">
                <button className="md-btn outline" onClick={reset}>Reset</button>
                <button className="md-btn outline" onClick={handleLogout}>Sair</button>
              </div>
            </div>
          </aside>

          <main className="content">
            {isAdmin && (
              <div className="mobile-admin-toggle">
                <label className="sidebar-session-toggle">
                  <input
                    type="checkbox"
                    checked={hideAdminMenuForSession}
                    onChange={(e) => setHideAdminMenuForSession(e.target.checked)}
                  />
                  <span className="sidebar-session-toggle-copy">
                    <strong>Ocultar atalhos admin</strong>
                    <small>Só nesta sessão do navegador.</small>
                  </span>
                </label>
              </div>
            )}
            <div className="mobile-nav">
              {menuNavItems.map((item) => {
                const isCurrent = item.key === "questoes"
                  ? mode === "questoes" && adminCommentFilterView === "all"
                  : mode === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    className="nav-btn"
                    data-current={isCurrent ? "true" : "false"}
                    style={{
                      width: "100%",
                      backgroundColor: isCurrent ? "var(--nav-active-bg)" : "var(--surface-card)",
                      color: isCurrent ? "var(--primary)" : "var(--muted-2)",
                      boxShadow: isCurrent ? "inset 0 0 0 1px rgba(63,81,181,.04)" : "none",
                    }}
                    onClick={() => handleNavSelection(item.key)}
                  >
                    <span className="nav-btn-icon">
                      <Icon>{item.icon}</Icon>
                    </span>
                    <span className="nav-btn-label">{item.label}</span>
                  </button>
                );
              })}
              {isAdmin && adminReviewNavItems.length > 0 && (
                <>
                  {adminReviewNavItems.map((item) => {
                    const isCurrent = mode === "questoes" && adminCommentFilterView === item.key;
                    return (
                      <button
                        key={`mobile-${item.key}`}
                        type="button"
                        className="nav-btn"
                        data-current={isCurrent ? "true" : "false"}
                        style={{
                          width: "100%",
                          backgroundColor: isCurrent ? "var(--nav-active-bg)" : "var(--surface-card)",
                          color: isCurrent ? "var(--primary)" : "var(--muted-2)",
                          boxShadow: isCurrent ? "inset 0 0 0 1px rgba(63,81,181,.04)" : "none",
                        }}
                        onClick={() => openQuestionView(item.key as AdminCommentFilterView)}
                      >
                        <span className="nav-btn-icon">
                          <Icon>{item.icon}</Icon>
                        </span>
                        <span className="nav-btn-label">{item.label}</span>
                      </button>
                    );
                  })}
                </>
              )}
            </div>

            <header className="topbar">
              <div className="page-title">
                <h1>{page.label}</h1>
                <p>{pageDescription}</p>
              </div>
              <div className="topbar-actions">
                <ThemeToggleButton
                  themeMode={themeMode}
                  onToggle={() => setThemeMode((prev) => (prev === "dark" ? "light" : "dark"))}
                />
                {simuladoActive ? (
                  <div className="simulado-toolbar">
                    <span className="simulado-badge">
                      <Icon>timer</Icon>
                      Simulado ativo · {formatQuestionCountLabel(simuladoQuestions.length)} · {simuladoElapsedLabel} / {simuladoDurationLabel}
                    </span>
                    {mode !== "questoes" && (
                      <button className="md-btn outline" onClick={() => setMode("questoes")}>Voltar ao simulado</button>
                    )}
                    <button className="md-btn outline" onClick={stopSimulado}>Parar simulado</button>
                  </div>
                ) : mode === "admin" ? (
                  <div className="simulado-toolbar">
                    <button className="md-btn outline" onClick={() => setMode("usuarios")}>Listar usuários</button>
                    <button className="md-btn primary" onClick={loadSystemUsers}>Atualizar usuários</button>
                  </div>
                ) : mode === "usuarios" ? (
                  <button className="md-btn primary" onClick={() => void loadSystemUsers()}>Atualizar usuários</button>
                ) : mode !== "questoes" ? (
                  <button className="md-btn primary" onClick={() => setMode("questoes")}>Continuar treino</button>
                ) : null}
              </div>
            </header>

            {mode === "dashboard" && (
              <section>
                <div className="area-tabs" style={{ marginBottom: 18 }}>
                  {STUDY_CATEGORY_OPTIONS.map((item) => (
                    <button
                      key={item.value}
                      className={`area-tab ${studyCategory === item.value ? "active" : ""}`}
                      onClick={() => changeStudyCategory(item.value)}
                      disabled={simuladoActive}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="card dashboard-hero-card">
                  <div className="card-content dashboard-hero">
                    <div className="dashboard-hero-copy">
                      <span className="dashboard-eyebrow">{studyCategory === "estudo_geral" ? "Reforço de base" : "Foco principal"}</span>
                      <h2>{dashboardHeroTitle}</h2>
                      <p>{dashboardHeroDescription}</p>
                      <small className="study-note">{studyCategoryFocusNote}</small>
                      <div className="dashboard-hero-actions">
                        <button className="md-btn primary" onClick={() => setMode("questoes")}>Resolver questões</button>
                        <button className="md-btn outline" onClick={() => setMode("simulado")}>Configurar simulado</button>
                      </div>
                    </div>

                    <div className="dashboard-primary-grid">
                      <StatCard title="Respondidas" value={respondedLabel} icon="assignment_turned_in" color="indigo" helper="Total resolvido" />
                      <StatCard title="Aproveitamento" value={progressLabel} icon="show_chart" color="blue" helper="Média geral" />
                      <StatCard title="Banco total" value={questionsLoading ? "..." : formatCount(visibleQuestionBankTotal)} icon="menu_book" color="purple" helper={`Questões em ${getStudyCategoryLabel(studyCategory)}`} />
                    </div>
                  </div>
                </div>

                <div className="dashboard-secondary-grid">
                  <div className="card">
                    <div className="card-content">
                      <div className="section-title">
                        <div>
                          <h2>Desempenho por área</h2>
                          <p>Veja onde você está forte e onde precisa revisar.</p>
                        </div>
                        <span className="chip md-chip chip-accent">{accuracy}% geral</span>
                      </div>
                      {performanceByArea.map((item) => <AreaBar key={item.area} item={item} />)}
                    </div>
                  </div>

                  <div className="side-summary">
                    <div className="card">
                      <div className="card-content">
                        <div className="section-title" style={{ display: "block" }}>
                          <h2>Resumo rápido</h2>
                          <p>Os números que mais ajudam a decidir o próximo passo.</p>
                        </div>
                        <div className="mini-grid">
                          <div className="mini-stat">
                            <span>Acertos</span>
                            <b>{correctLabel}</b>
                          </div>
                          <div className="mini-stat">
                            <span>Revisar</span>
                            <b>{wrongQuestions.length}</b>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="card donut-card">
                      <div className="card-content">
                        <div className="section-title" style={{ display: "block", textAlign: "left" }}>
                          <h2>Progresso</h2>
                          <p>Conclusão do banco atual.</p>
                        </div>
                        <div className="donut" style={{ background: `conic-gradient(var(--primary) ${progress * 3.6}deg, var(--nav-active-bg) 0deg)` }}>
                          <div className="donut-inner"><div><b>{progress}%</b><span>completo</span></div></div>
                        </div>
                        <button className="md-btn primary block" onClick={() => setMode("questoes")}>Resolver agora</button>
                      </div>
                    </div>

                    <div className="card">
                      <div className="card-content">
                        <div className="section-title" style={{ display: "block" }}>
                          <h2>Erros recentes</h2>
                          <p>Últimos pontos fracos.</p>
                        </div>
                        <RecentErrorsCarousel
                          items={wrongQuestions}
                          emptyMessage="Nenhum erro registrado ainda."
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {mode === "questoes" && (
              <section>
                <div className="area-tabs" style={{ marginBottom: 14 }}>
                  {STUDY_CATEGORY_OPTIONS.map((item) => (
                    <button
                      key={item.value}
                      className={`area-tab ${studyCategory === item.value ? "active" : ""}`}
                      onClick={() => changeStudyCategory(item.value)}
                      disabled={questionPageUsesSimulado}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="card question-header-card">
                  <div className="card-content">
                    <div className="section-title">
                      <div>
                        <h2>Questões</h2>
                        <p>{questionPageHeaderDescription}</p>
                      </div>
                      <button
                        type="button"
                        className="md-btn outline"
                        onClick={() => setShowQuestionAdvancedFilters((prev) => !prev)}
                      >
                        {showQuestionAdvancedFilters ? "Ocultar filtros" : "Filtros avançados"}
                      </button>
                    </div>

                    <div className="question-filter-summary">
                      {questionFilterSummary.map((item) => (
                        <span key={item} className="question-filter-chip">{item}</span>
                      ))}
                    </div>
                    <small className="study-note" style={{ marginTop: 12 }}>{studyCategoryFocusNote}</small>

                    {showQuestionAdvancedFilters && (
                      <div className="question-advanced-grid">
                        <div className="question-advanced-group">
                          <strong>Fase</strong>
                          <div className="area-tabs" style={{ marginBottom: 0 }}>
                            {QUESTION_PHASE_OPTIONS.map((item) => (
                              <button
                                key={item.value}
                                className={`area-tab ${questionPhase === item.value ? "active" : ""}`}
                                onClick={() => changeQuestionPhase(item.value)}
                                disabled={simuladoActive && !isAdminFilteredQuestionMode}
                              >
                                {item.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="question-advanced-group">
                          <strong>Formato</strong>
                          <div className="area-tabs" style={{ marginBottom: 0 }}>
                            {QUESTION_FORMAT_OPTIONS.map((item) => (
                              <button
                                key={item.value}
                                className={`area-tab ${questionFormatFilter === item.value ? "active" : ""}`}
                                onClick={() => changeQuestionFormatFilter(item.value)}
                                disabled={questionPageUsesSimulado}
                              >
                                {item.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {isAdmin && (
                          <div className="question-advanced-group">
                            <strong>Comentários</strong>
                            <div className="area-tabs" style={{ marginBottom: 0 }}>
                              {[
                                { value: "all", label: "Todos" },
                                { value: "ai", label: "Gerados por IA" },
                                { value: "not_ai", label: "Sem IA" },
                              ].map((item) => (
                                <button
                                  key={item.value}
                                  className={`area-tab ${adminCommentFilterView === item.value ? "active" : ""}`}
                                  onClick={() => {
                                    setAdminCommentFilterView(item.value as AdminCommentFilterView);
                                    setAiCommentArea("Todas");
                                    setAiCommentCurrentIndex(0);
                                  }}
                                >
                                  {item.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="area-tabs">
                  {questionPageAreas.map((item) => (
                    <button
                      key={item}
                      className={`area-tab ${questionPageArea === item ? "active" : ""}`}
                      onClick={() => (isAdminFilteredQuestionMode ? changeAiCommentArea(item) : changeArea(item))}
                      disabled={questionPageUsesSimulado}
                    >
                      {item}
                    </button>
                  ))}
                </div>

                <div className="question-layout">
                    <div className="card">
                      <div className="card-content">
                      {questionPageLoading ? (
                        <div style={{ minHeight: 360, display: "grid", placeItems: "center", textAlign: "center" }}>
                          <div>
                            <div className="loading-block" style={{ marginBottom: 12 }}>
                              <span className="mini-spinner" />
                              {adminCommentFilterSource === "ai"
                                ? "Carregando perguntas com IA..."
                                : adminCommentFilterSource === "not_ai"
                                  ? "Carregando perguntas sem IA..."
                                  : "Carregando perguntas..."}
                            </div>
                            <p style={{ margin: 0, color: "var(--muted-2)" }}>
                              {adminCommentFilterSource === "ai"
                                ? "Estamos separando o recorte com comentários gerados por IA."
                                : adminCommentFilterSource === "not_ai"
                                  ? "Estamos separando o recorte com comentários não gerados por IA."
                                  : "Estamos preparando seu banco de questões."}
                            </p>
                          </div>
                        </div>
                      ) : questionPageCurrent ? (
                        <>
                          {(() => {
                            const question = questionPageCurrent;
                            const discursive = isDiscursiveQuestion(question);
                            const revealed = isAdminFilteredQuestionMode
                              ? aiCommentShowResult[question.id]
                              : showResult[question.id];
                            const selectedAnswer = isAdminFilteredQuestionMode
                              ? aiCommentAnswers[question.id]
                              : answers[question.id];
                            const answeredCorrectly = selectedAnswer === question.gabarito;
                            const showAiBadge = hasAiGeneratedComment(question);
                            const commentSourceNote = getQuestionCommentSourceNote(question);
                            const questionCommentLabel = getQuestionCommentLabel(question, adminCommentFilterSource);
                            const showAnswerFeedback = isAdminFilteredQuestionMode || questionPageRevealAnswer;
                            const showTrainingAnswer = questionPageUsesSimulado && simuladoReviewMode === "treino";
                            const showResultBox = revealed || (showTrainingAnswer && revealed);
                            const showAiRationale = Boolean(aiRationaleByQuestion[question.id]);
                            const shouldRevealComment = showAnswerFeedback || (showTrainingAnswer && revealed);
                            const hasGenericOfficialComment = !discursive
                              && isGenericQuestionComment(question.comentario || question.official_answer || "");
                            const shouldUseGeneratedCommentFallback = shouldRevealComment && hasGenericOfficialComment;
                            const displayedCommentSourceNote = shouldUseGeneratedCommentFallback
                              ? "Comentário complementar gerado por IA."
                              : commentSourceNote;
                            const shouldOfferAiRationaleFallback = !discursive
                              && !answeredCorrectly
                              && hasGenericOfficialComment;
                            const wrongAnswerGuidance = shouldOfferAiRationaleFallback
                              ? buildWrongAnswerGuidance(question, selectedAnswer)
                              : "";
                            const displayedQuestionComment = discursive
                              ? (question.official_answer || question.comentario)
                              : (shouldRevealComment
                                ? (shouldUseGeneratedCommentFallback
                                  ? buildGenericCommentFallback(question)
                                  : question.comentario)
                                : "Resposta salva. Responda para ver o gabarito e a explicação.");

                            return (
                              <>
                          <div className="question-meta">
                            <span className="chip md-chip chip-primary">{question.area}</span>
                            <span className="chip md-chip chip-soft">{question.tema}</span>
                            <span className="chip md-chip chip-warm">{question.dificuldade}</span>
                            <span className={`chip md-chip ${discursive ? "chip-info" : "chip-success"}`}>
                              {discursive ? "Discursiva" : "Objetiva"}
                            </span>
                            {showAiBadge && (
                              <span className="chip md-chip chip-accent">
                                Gerado por IA
                              </span>
                            )}
                            {questionCommentLabel && (
                              <span className="chip md-chip chip-accent">
                                {questionCommentLabel}
                              </span>
                            )}
                            <span className="question-counter">
                              {questionPageLoading ? "Carregando questões..." : `Questão ${questionPageCurrentIndex + 1} de ${questionPageQuestionCount}`}
                            </span>
                          </div>

                          <div className="question-text-toolbar">
                            <span>Tamanho da pergunta</span>
                            <div className="question-text-controls">
                              <button
                                type="button"
                                className="question-text-btn"
                                onClick={() => changeQuestionTextSize(-QUESTION_TEXT_SIZE_STEP)}
                                disabled={questionTextSize <= MIN_QUESTION_TEXT_SIZE}
                                aria-label="Diminuir tamanho da pergunta"
                              >
                                -
                              </button>
                              <div className="question-text-size">{questionTextSize}px</div>
                              <button
                                type="button"
                                className="question-text-btn"
                                onClick={() => changeQuestionTextSize(QUESTION_TEXT_SIZE_STEP)}
                                disabled={questionTextSize >= MAX_QUESTION_TEXT_SIZE}
                                aria-label="Aumentar tamanho da pergunta"
                              >
                                +
                              </button>
                            </div>
                          </div>

                          <p className="question-text" style={{ fontSize: `${questionTextSize}px`, whiteSpace: "pre-line" }}>{question.enunciado}</p>

                          {!discursive && (
                            <div className="answers">
                              {(Object.entries(question.alternativas) as [AlternativeLetter, string][])
                                .filter(([, text]) => text.trim() !== "")
                                .map(([letter, text]) => {
                                  const selected = selectedAnswer === letter;
                                  const isCorrect = question.gabarito === letter;
                                  const isWrongSelected = revealed && selected && !isCorrect;
                                  return (
                                    <button
                                      key={letter}
                                      onClick={() => (isAdminFilteredQuestionMode ? chooseAiComment(letter) : choose(letter))}
                                      className={`answer-btn ${selected ? "selected" : ""} ${showAnswerFeedback && revealed && isCorrect ? "correct" : ""} ${showAnswerFeedback && isWrongSelected ? "wrong" : ""} ${isAdmin && isCorrect ? "admin-correct-hint" : ""}`}
                                    >
                                      <span className="answer-letter">{letter}</span>
                                      <span className="answer-text">{text}</span>
                                      {showAnswerFeedback && isAdmin && isCorrect && <span className="admin-correct-badge">✓</span>}
                                    </button>
                                  );
                                })}
                            </div>
                          )}

                          <div className="question-actions">
                            <button
                              className="md-btn outline"
                              onClick={() => (isAdminFilteredQuestionMode ? prevAiCommentQuestion() : prevQuestion())}
                              disabled={questionPageCurrentIndex === 0}
                            >
                              Anterior
                            </button>
                            <div className="right">
                              <button
                                className="md-btn primary"
                                onClick={() => (isAdminFilteredQuestionMode ? confirmAiCommentAnswer() : confirmAnswer())}
                                disabled={discursive ? revealed : !selectedAnswer || revealed}
                              >
                                {discursive
                                  ? "Ver padrão de resposta"
                                  : (!isAdminFilteredQuestionMode && isLastSimuladoQuestion ? "Responder e encerrar" : "Responder")}
                              </button>
                              <button
                                className="md-btn outline"
                                onClick={() => (isAdminFilteredQuestionMode ? nextAiCommentQuestion() : nextQuestion())}
                                disabled={questionPageCurrentIndex === questionPageQuestionCount - 1}
                              >
                                {!isAdminFilteredQuestionMode && isLastSimuladoQuestion ? "Última questão" : "Próxima"}
                              </button>
                            </div>
                          </div>

                              {showResultBox && (
                            <div className={`result-box ${discursive ? "discursive" : (answeredCorrectly ? "correct" : "wrong")}`}>
                              <h4>
                                <Icon>{discursive ? "description" : (answeredCorrectly ? "check_circle" : "cancel")}</Icon>
                                {discursive
                                  ? "Padrão de resposta oficial"
                                  : (showTrainingAnswer
                                    ? (revealed ? `Gabarito ${question.gabarito} · modo treino` : "Resposta registrada")
                                    : (showAnswerFeedback ? `${answeredCorrectly ? "Correto" : "Errado"} · Gabarito ${question.gabarito}` : "Resposta registrada"))}
                                {shouldUseGeneratedCommentFallback && <span className="mini-ia-badge">IA</span>}
                              </h4>
                              {!discursive && revealed && (
                                <div className="result-answer-summary">
                                  <span className={`result-answer-chip ${answeredCorrectly ? "green" : "red"}`}>
                                    Sua resposta · {selectedAnswer || "Sem resposta"}
                                  </span>
                                  <span className="result-answer-chip green">
                                    Gabarito · {question.gabarito}
                                  </span>
                                  {shouldOfferAiRationaleFallback && showAiRationale && <span className="mini-ia-badge">IA</span>}
                                </div>
                              )}
                              {!discursive && revealed && !answeredCorrectly && shouldOfferAiRationaleFallback && (
                                <div className="question-ai-rationale">
                                  <div className="comment-source-note" style={{ marginBottom: 0 }}>
                                    Quer entender por que essa alternativa não bate?
                                  </div>
                                  <button
                                    type="button"
                                    className="md-btn outline"
                                    onClick={() => toggleAiRationale(question.id)}
                                  >
                                    {showAiRationale ? "Ocultar explicação" : "Ver explicação com IA"}
                                  </button>
                                  {showAiRationale && (
                                    <div className="ai-rationale-box">
                                      <div className="ai-rationale-head">
                                        <span className="mini-ia-badge">IA</span>
                                        <strong>Explicação assistida</strong>
                                      </div>
                                      <p>{wrongAnswerGuidance}</p>
                                    </div>
                                  )}
                                </div>
                              )}
                              {shouldRevealComment && displayedCommentSourceNote && <div className="comment-source-note">{displayedCommentSourceNote}</div>}
                              <p>
                                {displayedQuestionComment}
                              </p>
                            </div>
                          )}
                              </>
                            );
                          })()}
                        </>
                      ) : (
                        <div style={{ minHeight: 360, display: "grid", placeItems: "center", textAlign: "center" }}>
                          <div style={{ maxWidth: 520 }}>
                            <h3 style={{ margin: "0 0 10px", color: "var(--text-strong)" }}>
                              Nenhuma questão apareceu com esse recorte.
                            </h3>
                            <p style={{ margin: "0 0 18px", color: "var(--muted-2)", lineHeight: 1.6 }}>
                              O banco continua carregado, mas a combinação atual de área, formato, fase ou comentários
                              não encontrou resultados. Vamos te trazer de volta para um recorte válido.
                            </p>
                            <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 10 }}>
                              <button className="md-btn outline" onClick={resetQuestionPageFilters}>
                                Limpar filtros da tela
                              </button>
                              <button className="md-btn primary" onClick={restoreDefaultQuestionBank}>
                                Voltar ao banco principal
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                      </div>
                    </div>

                  <div className="side-summary">
                    <div className="card">
                      <div className="card-content">
                        <div className="section-title" style={{ display: "block" }}>
                          <h2>{questionPageSessionTitle}</h2>
                          <p>{questionPageSessionDescription}</p>
                        </div>
                        <div className="mini-grid">
                          <div className="mini-stat">
                            <span>{questionPageUsesSimulado ? "Respondidas" : "Acertos"}</span>
                            <b>{questionPageUsesSimulado ? activeAnsweredCount : questionPageCorrectCount}</b>
                          </div>
                          <div className="mini-stat">
                            <span>{questionPageUsesSimulado ? "Tempo" : "Erros"}</span>
                            <b>{questionPageUsesSimulado ? simuladoElapsedLabel : questionPageWrongQuestions.length}</b>
                          </div>
                        </div>
                        <div style={{ marginTop: 18 }}>
                          <AreaBar
                            item={{
                              area: questionPageUsesSimulado ? "Progresso do simulado" : "Progresso geral",
                              total: questionPageUsesSimulado ? questionPageQuestionCount : questionPageVisibleTotal,
                              answered: questionPageUsesSimulado ? activeAnsweredCount : questionPageAnsweredCount,
                              correct: questionPageUsesSimulado ? activeCorrectCount : questionPageCorrectCount,
                              accuracy: questionPageUsesSimulado ? activeProgress : questionPageProgress,
                            }}
                          />
                        </div>
                        {!questionPageUsesSimulado && (
                          <p style={{ margin: "14px 0 0", color: "var(--muted)", fontSize: 13 }}>
                            Aproveitamento nas respondidas: {questionPageAccuracy}% · Banco filtrado: {formatQuestionCountLabel(questionPageVisibleTotal)}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="card">
                      <div className="card-content">
                          <div className="section-title" style={{ display: "block" }}>
                            <h2>Revisar</h2>
                            <p>
                              {adminCommentFilterSource === "ai"
                                ? "Erros recentes dentro do recorte IA."
                                : adminCommentFilterSource === "not_ai"
                                ? "Erros recentes dentro do recorte sem IA."
                                : "Erros recentes."}
                            </p>
                        </div>
                        <RecentErrorsCarousel
                          items={questionPageWrongQuestions}
                          emptyMessage="Nenhum erro ainda."
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {mode === "simulado" && (
              <section>
                    <div className="card" style={{ marginBottom: 22 }}>
                      <div className="card-content">
                        <div className="section-title" style={{ display: "block" }}>
                          <h2>{simuladoActive ? "Simulado em andamento" : "Configurar simulado"}</h2>
                          <p>
                            {simuladoActive
                              ? "A configuração fica travada até você encerrar o simulado atual."
                              : "Monte um simulado com cara de prova, mantendo o Revalida como trilha principal e o apoio geral como reforço opcional."}
                          </p>
                        </div>
                        <small className="study-note" style={{ marginBottom: 12 }}>{studyCategoryFocusNote}</small>

                        <div className="simulado-step-grid">
                          <div className="simulado-step-card">
                            <div className="simulado-step-head">
                              <span className="simulado-step-number">1</span>
                              <div>
                                <strong>Categorias</strong>
                                <p>Escolha de onde as questões devem sair.</p>
                              </div>
                            </div>
                            <div className="simulado-config-field">
                              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                                {STUDY_CATEGORY_OPTIONS.map((item) => {
                                  const selected = simuladoCategories.includes(item.value);
                                  return (
                                    <button
                                      key={item.value}
                                      type="button"
                                      className={`simulado-config-pill ${selected ? "active" : ""}`}
                                      onClick={() => toggleSimuladoCategory(item.value)}
                                      disabled={simuladoActive}
                                    >
                                      <Icon>{selected ? "check_circle" : "radio_button_unchecked"}</Icon>
                                      {item.label}
                                    </button>
                                  );
                                })}
                              </div>
                              <small>Você pode combinar Revalida com apoio geral no mesmo simulado.</small>
                            </div>

                            <div className="simulado-config-summary" style={{ marginTop: 12 }}>
                              {simuladoCategories.map((category) => {
                                const usage = monthlyUsage?.categories?.[category];
                                return usage ? (
                                  <div key={category} className="simulado-config-pill active" style={{ whiteSpace: "normal", lineHeight: 1.35 }}>
                                    <Icon>folder</Icon>
                                    {getStudyCategoryLabel(category)} · {formatCount(usage.used)}/{formatCount(usage.limit)} · Restam {formatCount(usage.remaining)}
                                  </div>
                                ) : (
                                  <div key={category} className="simulado-config-pill" style={{ whiteSpace: "normal", lineHeight: 1.35 }}>
                                    <Icon>folder</Icon>
                                    {getStudyCategoryLabel(category)}
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          <div className="simulado-step-card">
                            <div className="simulado-step-head">
                              <span className="simulado-step-number">2</span>
                              <div>
                                <strong>Modo</strong>
                                <p>Decida se quer treino com feedback ou prova seca.</p>
                              </div>
                            </div>
                            <div className="simulado-config-field">
                              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                                {SIMULADO_REVIEW_OPTIONS.map((item) => {
                                  const selected = simuladoReviewMode === item.value;
                                  return (
                                    <button
                                      key={item.value}
                                      type="button"
                                      className={`simulado-config-pill ${selected ? "active" : ""}`}
                                      onClick={() => setSimuladoReviewMode(item.value)}
                                      disabled={simuladoActive}
                                      title={item.description}
                                    >
                                      <Icon>{selected ? "check_circle" : "radio_button_unchecked"}</Icon>
                                      {item.label}
                                    </button>
                                  );
                                })}
                              </div>
                              <small>
                                {simuladoReviewMode === "treino"
                                  ? "O gabarito e a explicação aparecem logo após responder."
                                  : "O gabarito fica oculto até você encerrar o simulado."}
                              </small>
                            </div>
                          </div>
                        </div>

                        {simuladoQuestionPoolError && (
                          <div style={{ margin: "10px 0 0", padding: 12, borderRadius: 14, background: "var(--danger-bg)", color: "var(--danger-text)", fontSize: 13, fontWeight: 700 }}>
                            {simuladoQuestionPoolError}
                          </div>
                        )}

                        {simuladoQuestionPoolLoading && (
                          <div style={{ margin: "10px 0 0", padding: 12, borderRadius: 14, background: "var(--warning-bg)", color: "var(--warning-text)", fontSize: 13, fontWeight: 700 }}>
                            Carregando questões das categorias selecionadas...
                          </div>
                        )}

                        {monthlyUsage?.categories?.[studyCategory] && (
                          <div style={{ margin: "10px 0 0", padding: 12, borderRadius: 14, background: "var(--note-bg)", border: "1px solid var(--note-border)", color: "var(--note-text)", fontSize: 13, fontWeight: 700 }}>
                            Cota do mês da aba atual: {formatCount(monthlyUsage.categories[studyCategory]!.used)} / {formatCount(monthlyUsage.categories[studyCategory]!.limit)} · Restam {formatCount(monthlyUsage.categories[studyCategory]!.remaining)}
                          </div>
                        )}
                        {monthlyUsageError && (
                          <div style={{ margin: "10px 0 0", padding: 12, borderRadius: 14, background: "var(--danger-bg)", color: "var(--danger-text)", fontSize: 13, fontWeight: 700 }}>
                            {monthlyUsageError}
                          </div>
                        )}

                        <div className="simulado-step-card" style={{ marginTop: 16 }}>
                          <div className="simulado-step-head">
                            <span className="simulado-step-number">3</span>
                            <div>
                              <strong>Volume e tempo</strong>
                              <p>Defina quantas questões quer resolver e por quanto tempo.</p>
                            </div>
                          </div>
                          <div className="simulado-config-grid">
                          <label className="simulado-config-field">
                            <span>Quantidade de questões</span>
                            <input
                              type="number"
                          min={MIN_SIMULADO_QUESTION_COUNT}
                          max={Math.max(MIN_SIMULADO_QUESTION_COUNT, questions.length)}
                          step={1}
                          value={simuladoQuestionInputValue}
                          onChange={(event) => changeSimuladoQuestionTarget(event.target.value)}
                          disabled={questionsLoading || simuladoActive || questions.length === 0}
                        />
                              <small>
                                {questionsLoading
                                  ? "Carregando o limite disponível..."
                                  : simuladoEligibleQuestions.length
                                    ? `Máximo nas categorias selecionadas: ${formatQuestionCountLabel(simuladoEligibleQuestions.length)}.`
                                    : "Nenhuma questão disponível no momento."}
                              </small>
                          </label>

                          <label className="simulado-config-field">
                            <span>Tempo</span>
                            <input
                              type="number"
                              min={MIN_SIMULADO_DURATION_MINUTES}
                              max={MAX_SIMULADO_DURATION_MINUTES}
                              step={1}
                              value={simuladoDurationMinutesValue}
                              onChange={(event) => changeSimuladoDurationMinutes(event.target.value)}
                              disabled={simuladoActive}
                            />
                            <small>Padrão: {formatMinuteCountLabel(DEFAULT_SIMULADO_DURATION_MINUTES)}.</small>
                          </label>
                          </div>
                        </div>

                    <div className="simulado-config-summary">
                      <div className="simulado-config-pill">
                        <Icon>quiz</Icon>
                        {formatQuestionCountLabel(simuladoQuestions.length)}
                      </div>
                      <div className="simulado-config-pill">
                        <Icon>schedule</Icon>
                        {formatMinuteCountLabel(simuladoDurationMinutesValue)}
                      </div>
                      <div className="simulado-config-pill">
                        <Icon>{simuladoReviewMode === "treino" ? "school" : "visibility_off"}</Icon>
                        {simuladoReviewMode === "treino" ? "Treino" : "Prova"}
                      </div>
                      {simuladoActive && (
                        <div className="simulado-config-pill active">
                          <Icon>play_circle</Icon>
                          {simuladoElapsedLabel} corridos
                        </div>
                      )}
                    </div>

                    <div className="simulado-config-actions">
                      {simuladoActive ? (
                        <>
                          <button className="md-btn primary" onClick={() => setMode("questoes")}>Voltar ao simulado</button>
                          <button className="md-btn outline" onClick={stopSimulado}>Parar simulado</button>
                        </>
                      ) : (
                        <button className="md-btn primary" onClick={startSimulado} disabled={!simuladoCanStart}>
                          Começar simulado
                        </button>
                      )}
                    </div>

                    <div className={`simulado-limit-note ${simuladoLimitReached ? "warning" : ""}`}>
                      <div>{simuladoUsageSummary}</div>
                      {simuladoLimitReached && (
                        <div style={{ marginTop: 4 }}>
                          Você atingiu a cota do mês para começar novos simulados neste plano.
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="simulado-metrics">
                  <div className="simulado-metric">
                    <span>Simulados</span>
                    <b>{simulationStats.total}</b>
                    <p>Total salvo no histórico</p>
                  </div>
                  <div className="simulado-metric">
                    <span>Aproveitamento médio</span>
                    <b>{simulationStats.averageAccuracy}%</b>
                    <p>Média geral dos simulados</p>
                  </div>
                  <div className="simulado-metric">
                    <span>Melhor nota</span>
                    <b>{simulationStats.bestAccuracy}%</b>
                    <p>Maior resultado registrado</p>
                  </div>
                  <div className="simulado-metric">
                    <span>Tempo médio</span>
                    <b>{formatSimulationDuration(simulationStats.averageElapsed)}</b>
                    <p>{simulationStats.finalized} finalizados</p>
                  </div>
                </div>

                <div className="simulado-history-grid">
                  <div className="card">
                    <div className="card-content">
                      <div className="section-title" style={{ display: "block" }}>
                        <h2>Histórico de simulados</h2>
                        <p>Selecione um simulado para abrir os dados.</p>
                      </div>

                      {simulationHistoryLoading && (
                        <div className="loading-block" style={{ marginBottom: 12 }}>
                          <span className="mini-spinner" />
                          Carregando simulados...
                        </div>
                      )}
                      {simulationHistoryError && !simulationHistory.length && (
                        <p style={{ color: "var(--warning-text)" }}>{simulationHistoryError}</p>
                      )}

                      {!simulationHistoryLoading && !simulationHistory.length && (
                        <div style={{ padding: 18, borderRadius: 18, border: "1px dashed var(--border)", background: "var(--surface-2)" }}>
                          <h3 style={{ margin: "0 0 8px", fontSize: 18, fontWeight: 900 }}>Nenhum simulado salvo ainda</h3>
                          <p style={{ margin: 0, color: "var(--muted-2)", lineHeight: 1.6 }}>
                            Comece um simulado para registrar duração, acertos e aproveitamento.
                          </p>
                        </div>
                      )}

                      <div className="simulado-history-list" style={{ marginTop: simulationHistory.length ? 0 : 18 }}>
                        {simulationHistory.map((simulation) => (
                          <button
                            key={simulation.id}
                            className={`simulado-history-item ${selectedSimulation?.id === simulation.id ? "active" : ""}`}
                            onClick={() => setSelectedSimulationId(simulation.id)}
                            type="button"
                          >
                            <div className="simulado-history-main">
                              <h3>{simulation.title}</h3>
                              <p>
                                {formatSimulationDate(simulation.started_at)} · {simulation.area} · {simulation.answered_questions}/{simulation.total_questions} respondidas
                              </p>
                            </div>
                            <div style={{ display: "grid", justifyItems: "end", gap: 8 }}>
                              <span className={`status-pill ${simulationStatusClass(simulation.status)}`}>
                                {simulationStatusLabel(simulation.status)}
                              </span>
                              <strong style={{ fontSize: 28, fontWeight: 900, letterSpacing: "-0.05em", color: "var(--text-strong)" }}>
                                {simulation.accuracy}%
                              </strong>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="simulado-history-side">
                    <div className="card">
                      <div className="card-content">
                        <div className="section-title" style={{ display: "block" }}>
                          <h2>Dados do simulado</h2>
                          <p>{selectedSimulation ? "Resumo do simulado selecionado." : "Escolha um item da lista ao lado."}</p>
                        </div>

                        {selectedSimulation ? (
                          <div className="simulado-detail">
                            <div className="simulado-detail-grid">
                              <div className="simulado-detail-card">
                                <span>Status</span>
                                <b>{simulationStatusLabel(selectedSimulation.status)}</b>
                                <p>{formatSimulationDate(selectedSimulation.ended_at)}</p>
                              </div>
                              <div className="simulado-detail-card">
                                <span>Aproveitamento</span>
                                <b>{selectedSimulation.accuracy}%</b>
                                <p>{selectedSimulation.correct_questions}/{selectedSimulation.answered_questions} acertos</p>
                              </div>
                              <div className="simulado-detail-card">
                                <span>Tempo usado</span>
                                <b>{formatSimulationDuration(selectedSimulation.elapsed_seconds)}</b>
                                <p>Limite {formatSimulationDuration(selectedSimulation.duration_seconds)}</p>
                              </div>
                              <div className="simulado-detail-card">
                                <span>Questões</span>
                                <b>{selectedSimulation.answered_questions}/{selectedSimulation.total_questions}</b>
                                <p>Respondidas no simulado</p>
                              </div>
                            </div>

                            <div className="simulado-detail-card">
                              <span>Período</span>
                              <b>{formatSimulationDate(selectedSimulation.started_at)}</b>
                              <p>Início do simulado · {formatSimulationDate(selectedSimulation.ended_at)}</p>
                            </div>

                            <div className="simulado-detail-card">
                              <span>Resumo</span>
                              <b>{selectedSimulation.area}</b>
                              <p>{selectedSimulation.title}</p>
                            </div>

                            {simuladoActive ? (
                              <button className="md-btn primary block" onClick={() => setMode("questoes")}>
                                Voltar ao simulado
                              </button>
                            ) : (
                              <button className="md-btn primary block" onClick={startSimulado} disabled={!simuladoCanStart}>
                                Começar novo simulado
                              </button>
                            )}
                          </div>
                        ) : (
                          simuladoActive ? (
                            <button className="md-btn primary block" onClick={() => setMode("questoes")}>
                              Voltar ao simulado
                            </button>
                          ) : (
                            <button className="md-btn primary block" onClick={startSimulado} disabled={!simuladoCanStart}>
                              Começar simulado
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {mode === "ranking" && (
              <section>
                <div className="card"><div className="card-content">
                  {ranking.map((r, index) => (
                    <div className="error-item" key={r.nome} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                        <span className="answer-letter">{index + 1}</span>
                        <div><b>{r.nome}</b><br /><span>{r.acertos}/{r.questoes} acertos</span></div>
                      </div>
                      <span className="chip md-chip chip-accent">{r.aproveitamento}%</span>
                    </div>
                  ))}
                </div></div>
              </section>
            )}

            {mode === "usuarios" && (
              <section>
                <div className="usuarios-metrics">
                  <div className="simulado-metric">
                    <span>Total de usuários</span>
                    <b>{systemUserStats.total}</b>
                    <p>Contas cadastradas</p>
                  </div>
                  <div className="simulado-metric">
                    <span>Ativos</span>
                    <b>{systemUserStats.active}</b>
                    <p>Com acesso liberado</p>
                  </div>
                  <div className="simulado-metric">
                    <span>Administradores</span>
                    <b>{systemUserStats.admins}</b>
                    <p>Com acesso ao painel</p>
                  </div>
                  <div className="simulado-metric">
                    <span>Com simulados</span>
                    <b>{systemUserStats.withSimulations}</b>
                    <p>Usuários com atividade</p>
                  </div>
                </div>

                <div className="usuarios-grid">
                  <div className="card">
                    <div className="card-content">
                      <div className="section-title">
                        <div>
                          <h2>Usuários do sistema</h2>
                          <p>Filtre, selecione e veja os dados de cada conta.</p>
                        </div>
                        <div className="usuarios-actions">
                          <input
                            className="md-input usuarios-search"
                            placeholder="Buscar por nome ou email"
                            value={systemUsersQuery}
                            onChange={(e) => setSystemUsersQuery(e.target.value)}
                          />
                          <button className="md-btn outline" onClick={() => void loadSystemUsers()}>Atualizar lista</button>
                        </div>
                      </div>

                      {systemUsersLoading && (
                        <div className="loading-block" style={{ marginBottom: 12 }}>
                          <span className="mini-spinner" />
                          Carregando usuários...
                        </div>
                      )}
                      {systemUsersError && !systemUsers.length && (
                        <p style={{ color: "var(--warning-text)" }}>{systemUsersError}</p>
                      )}

                      {!systemUsersLoading && !filteredSystemUsers.length && (
                        <div style={{ padding: 18, borderRadius: 18, border: "1px dashed var(--border)", background: "var(--surface-2)" }}>
                          <h3 style={{ margin: "0 0 8px", fontSize: 18, fontWeight: 900 }}>
                            Nenhum usuário encontrado
                          </h3>
                          <p style={{ margin: 0, color: "var(--muted-2)", lineHeight: 1.6 }}>
                            Tente limpar o filtro ou recarregar a lista.
                          </p>
                        </div>
                      )}

                      <div className="usuarios-list" style={{ marginTop: filteredSystemUsers.length ? 0 : 18 }}>
                        {filteredSystemUsers.map((item) => (
                          <button
                            key={item.id}
                            className={`usuario-item ${selectedSystemUser?.id === item.id ? "active" : ""}`}
                            onClick={() => setSelectedSystemUserId(item.id)}
                            type="button"
                          >
                            <div className="usuario-item-main">
                              {item.avatar_url ? (
                                <img src={item.avatar_url} alt={item.name} className="usuario-avatar" />
                              ) : (
                                <div className="usuario-avatar fallback">
                                  {item.name?.charAt(0).toUpperCase() || "?"}
                                </div>
                              )}
                              <div className="usuario-item-copy">
                                <h3>{item.name}</h3>
                                <p>{item.email}</p>
                              </div>
                            </div>

                            <div className="usuario-item-side">
                              <span className={`status-pill ${item.is_active ? "green" : "red"}`}>
                                {item.is_active ? "Ativo" : "Inativo"}
                              </span>
                              <span className={`status-pill ${item.is_admin ? "orange" : "green"}`}>
                                {item.is_admin ? "Admin" : "Usuário"}
                              </span>
                              <span className="status-pill blue">
                                {formatCount(item.monthly_question_limit)} / mês
                              </span>
                              <strong>{item.simulations_count}</strong>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="usuarios-side">
                    <div className="card">
                      <div className="card-content">
                        <div className="section-title" style={{ display: "block" }}>
                          <h2>Dados do usuário</h2>
                          <p>{selectedSystemUser ? "Resumo da conta selecionada." : "Escolha um usuário na lista ao lado."}</p>
                        </div>

                        {selectedSystemUser ? (
                          <div className="usuario-detail">
                            <div className="usuario-profile">
                              {selectedSystemUser.avatar_url ? (
                                <img src={selectedSystemUser.avatar_url} alt={selectedSystemUser.name} className="usuario-profile-avatar" />
                              ) : (
                                <div className="usuario-profile-avatar fallback">
                                  {selectedSystemUser.name?.charAt(0).toUpperCase() || "?"}
                                </div>
                              )}
                              <div>
                                <h3>{selectedSystemUser.name}</h3>
                                <p>{selectedSystemUser.email}</p>
                              </div>
                            </div>

                            <div className="usuario-badges">
                              <span className={`status-pill ${selectedSystemUser.is_active ? "green" : "red"}`}>
                                {selectedSystemUser.is_active ? "Conta ativa" : "Conta inativa"}
                              </span>
                              <span className={`status-pill ${selectedSystemUser.is_admin ? "orange" : "green"}`}>
                                {selectedSystemUser.is_admin ? "Perfil admin" : "Perfil usuário"}
                              </span>
                              <span className={`status-pill ${selectedSystemUser.email_verified_at ? "green" : "orange"}`}>
                                {selectedSystemUser.email_verified_at ? "Email verificado" : "Email não verificado"}
                              </span>
                              <span className="status-pill blue">
                                {formatCount(selectedSystemUser.monthly_question_limit)} questões/mês
                              </span>
                            </div>

                            <div className="usuario-detail-grid">
                              <div className="simulado-detail-card">
                                <span>Simulados</span>
                                <b>{selectedSystemUser.simulations_count}</b>
                                <p>Registros vinculados à conta</p>
                              </div>
                              <div className="simulado-detail-card">
                                <span>Cadastro</span>
                                <b>{formatUserDate(selectedSystemUser.created_at)}</b>
                                <p>Data de criação da conta</p>
                              </div>
                              <div className="simulado-detail-card">
                                <span>Atualização</span>
                                <b>{formatUserDate(selectedSystemUser.updated_at)}</b>
                                <p>Última mudança no perfil</p>
                              </div>
                              <div className="simulado-detail-card">
                                <span>Verificação</span>
                                <b>{formatUserDate(selectedSystemUser.email_verified_at)}</b>
                                <p>Status da confirmação do email</p>
                              </div>
                            </div>

                            <button className="md-btn primary block" onClick={() => void loadSystemUsers()}>
                              Atualizar lista
                            </button>
                          </div>
                        ) : (
                          <div style={{ padding: 18, borderRadius: 18, border: "1px dashed var(--border)", background: "var(--surface-2)" }}>
                            <h3 style={{ margin: "0 0 8px", fontSize: 18, fontWeight: 900 }}>
                              Nenhum usuário selecionado
                            </h3>
                            <p style={{ margin: 0, color: "var(--muted-2)", lineHeight: 1.6 }}>
                              Recarregue a lista para escolher uma conta.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {mode === "admin" && (
              <section>
                <div className="card"><div className="card-content">
                  <div className="section-title">
                    <div><h2>Painel admin</h2><p>Cadastro local para prototipar o banco.</p></div>
                    <div className="usuarios-actions">
                      <button className="md-btn outline" onClick={() => setMode("usuarios")}>Listar usuários</button>
                      <button className="md-btn outline" onClick={undoLastQuestion}>Undo última</button>
                    </div>
                  </div>
                  <form className="admin-form" onSubmit={addQuestion}>
                    <input className="md-input" placeholder="Área" value={adminForm.area} onChange={(e) => setAdminForm({ ...adminForm, area: e.target.value })} />
                    <input className="md-input" placeholder="Tema" value={adminForm.tema} onChange={(e) => setAdminForm({ ...adminForm, tema: e.target.value })} />
                    <input className="md-input" placeholder="Dificuldade" value={adminForm.dificuldade} onChange={(e) => setAdminForm({ ...adminForm, dificuldade: e.target.value })} />
                    <input className="md-input" placeholder="Gabarito" value={adminForm.gabarito} onChange={(e) => setAdminForm({ ...adminForm, gabarito: e.target.value.toUpperCase() })} />
                    <textarea className="md-input span-2" placeholder="Enunciado" value={adminForm.enunciado} onChange={(e) => setAdminForm({ ...adminForm, enunciado: e.target.value })} />
                    {(["A", "B", "C", "D", "E"] as AlternativeLetter[]).map((l) => (
                      <input
                        key={l}
                        className="md-input"
                        placeholder={`Alternativa ${l}`}
                        value={adminForm[l]}
                        onChange={(e) => setAdminForm({ ...adminForm, [l]: e.target.value })}
                      />
                    ))}
                    <textarea className="md-input span-2" placeholder="Comentário" value={adminForm.comentario} onChange={(e) => setAdminForm({ ...adminForm, comentario: e.target.value })} />
                    <button className="md-btn primary span-2" type="submit">Adicionar questão</button>
                  </form>
                </div></div>
              </section>
            )}

            {mode === "planos" && (
              <section style={{ display: "grid", gap: 18 }}>
                <div className="card">
                  <div className="card-content">
                    <div className="section-title">
                      <div>
                        <h2>Planos e gateways</h2>
                        <p>Primeiro escolha o plano. Depois siga para o checkout do gateway.</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="plan-flow-layout">
                  <section className="simple-grid" style={{ gridTemplateColumns: "repeat(1, minmax(0, 1fr))" }}>
                    <div style={{ display: "grid", gap: 14 }}>
                      <div>
                        <h3 style={{ margin: 0, fontWeight: 900 }}>1. Escolha seu plano Revalida</h3>
                        <p style={{ margin: "6px 0 0", color: "var(--muted-2)" }}>Planos focados no banco e simulados do Revalida.</p>
                      </div>
                      {billingPlansByCategory.revalida.map((plan) => (
                        <div key={plan.code} className={`card plan-card ${selectedPlanCode === plan.code ? "featured" : ""}`}>
                          <div className="card-content">
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                              <h2 style={{ fontWeight: 900, margin: 0 }}>{getPlanDisplayName(plan)}</h2>
                              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                                {plan.is_current && <span className="status-pill blue">Atual</span>}
                                {selectedPlanCode === plan.code && <span className="status-pill green">Selecionado</span>}
                              </div>
                            </div>
                            <h3 style={{ fontWeight: 900, margin: "16px 0 10px" }}>
                              {formatMoneyFromCents(plan.price_cents)}
                              <small style={{ fontSize: 15, color: "var(--muted-3)" }}>/mês</small>
                            </h3>
                            <p style={{ color: "var(--muted)", minHeight: 52 }}>{plan.description}</p>
                            <p style={{ marginTop: -2, color: "var(--muted-2)", fontSize: 13, fontWeight: 700 }}>
                              Limite mensal: {formatCount(plan.monthly_question_limit)} questões
                            </p>
                            <p style={{ margin: "4px 0 0", color: "var(--muted-2)", fontSize: 13, fontWeight: 700 }}>
                              Simulados: {formatSimulationLimitLabel(plan.monthly_simulation_limit)}
                            </p>
                            <button
                              className={`md-btn ${selectedPlanCode === plan.code ? "primary" : "outline"} block`}
                              onClick={() => setSelectedPlanCode(plan.code)}
                            >
                              {selectedPlanCode === plan.code ? "Plano escolhido" : "Selecionar plano"}
                            </button>
                          </div>
                        </div>
                      ))}

                      <div style={{ marginTop: 8 }}>
                        <h3 style={{ margin: 0, fontWeight: 900 }}>Complemento opcional</h3>
                        <p style={{ margin: "6px 0 0", color: "var(--muted-2)" }}>Use apoio geral para reforçar base e repertório sem trocar o foco do Revalida.</p>
                      </div>
                      {billingPlansByCategory.geral.map((plan) => (
                        <div key={plan.code} className={`card plan-card ${selectedPlanCode === plan.code ? "featured" : ""}`}>
                          <div className="card-content">
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                              <h2 style={{ fontWeight: 900, margin: 0 }}>{getPlanDisplayName(plan)}</h2>
                              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                                {plan.is_current && <span className="status-pill blue">Atual</span>}
                                {selectedPlanCode === plan.code && <span className="status-pill green">Selecionado</span>}
                              </div>
                            </div>
                            <h3 style={{ fontWeight: 900, margin: "16px 0 10px" }}>
                              {formatMoneyFromCents(plan.price_cents)}
                              <small style={{ fontSize: 15, color: "var(--muted-3)" }}>/mês</small>
                            </h3>
                            <p style={{ color: "var(--muted)", minHeight: 52 }}>{plan.description}</p>
                            <p style={{ marginTop: -2, color: "var(--muted-2)", fontSize: 13, fontWeight: 700 }}>
                              Limite mensal: {formatCount(plan.monthly_question_limit)} questões
                            </p>
                            <p style={{ margin: "4px 0 0", color: "var(--muted-2)", fontSize: 13, fontWeight: 700 }}>
                              Simulados: {formatSimulationLimitLabel(plan.monthly_simulation_limit)}
                            </p>
                            <button
                              className={`md-btn ${selectedPlanCode === plan.code ? "primary" : "outline"} block`}
                              onClick={() => setSelectedPlanCode(plan.code)}
                            >
                              {selectedPlanCode === plan.code ? "Plano escolhido" : "Selecionar plano"}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  <div className="card plan-checkout-panel">
                    <div className="card-content" style={{ display: "grid", gap: 16 }}>
                      <div>
                        <h3>2. Checkout</h3>
                        <p style={{ margin: 0, color: "var(--muted-2)" }}>
                          Com o plano escolhido, selecione o provedor e siga para o checkout mock.
                        </p>
                      </div>

                      <div className="simulado-detail-card">
                        <span>Plano selecionado</span>
                        <b>{getPlanDisplayName(selectedPlan)}</b>
                        <p>{formatMoneyFromCents(selectedPlan.price_cents)}/mês · {formatCount(selectedPlan.monthly_question_limit)} questões por mês</p>
                        <p style={{ marginTop: 4 }}>Simulados: {formatSimulationLimitLabel(selectedPlan.monthly_simulation_limit)}</p>
                      </div>

                      <div style={{ display: "grid", gap: 12 }}>
                        {AVAILABLE_PAYMENT_GATEWAYS.map((gateway) => (
                          <button
                            key={gateway.key}
                            type="button"
                            className={`md-btn ${selectedGateway === gateway.key ? "primary" : "outline"} block`}
                            onClick={() => setSelectedGateway(gateway.key)}
                          >
                            <div style={{ display: "grid", gap: 4, textAlign: "left" }}>
                              <strong>{gateway.label}</strong>
                              <small style={{ color: "var(--muted-2)", fontWeight: 400 }}>{gateway.description}</small>
                            </div>
                          </button>
                        ))}
                      </div>

                      {(billingLoading || billingError || billingMessage) && (
                        <div style={{ display: "grid", gap: 10 }}>
                          {billingLoading && (
                            <div style={{ padding: 12, borderRadius: 14, background: "var(--warning-bg)", color: "var(--warning-text)" }}>
                              Carregando planos...
                            </div>
                          )}
                          {billingError && (
                            <div style={{ padding: 12, borderRadius: 14, background: "var(--danger-bg)", color: "var(--danger-text)" }}>
                              {billingError}
                            </div>
                          )}
                          {billingMessage && (
                            <div style={{ padding: 12, borderRadius: 14, background: "var(--success-bg)", color: "var(--success-text)" }}>
                              {billingMessage}
                            </div>
                          )}
                        </div>
                      )}

                      <details className="technical-note">
                        <summary>Configuração técnica do gateway</summary>
                        <div style={{ display: "grid", gap: 12, marginTop: 12 }}>
                          <label className="field-label">Chave de API do gateway</label>
                          <input
                            className="md-input"
                            type="text"
                            placeholder="pk_test_xxx"
                            value={gatewayApiKey}
                            onChange={(e) => setGatewayApiKey(e.target.value)}
                          />
                          <small style={{ color: "var(--muted-2)" }}>
                            Esse campo é um placeholder para futura integração. Não é usado ainda.
                          </small>
                        </div>
                      </details>

                      <button
                        className="md-btn outline block"
                        type="button"
                        onClick={() => {
                          setCardFormMessage("");
                          setIsCardDialogOpen(true);
                        }}
                      >
                        Ir para checkout
                      </button>

                      <div style={{ display: "grid", gap: 12 }}>
                        {activePaymentSession && (
                          <div style={{ display: "grid", gap: 10, padding: 12, borderRadius: 16, border: "1px solid var(--border)", background: "var(--surface-2)" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                              <div>
                                <strong>Checkout mock</strong>
                                <div style={{ color: "var(--muted-2)", fontSize: 13 }}>
                                  Status: {activePaymentSession.status} · Ref: {activePaymentSession.reference}
                                </div>
                              </div>
                              <div style={{ display: "flex", gap: 10 }}>
                                <button
                                  type="button"
                                  className="md-btn outline"
                                  disabled={billingActionLoading.startsWith("confirm:") || activePaymentSession.status !== "pending"}
                                  onClick={() => void confirmMockPayment(activePaymentSession.id)}
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  className="md-btn outline"
                                  disabled={billingActionLoading.startsWith("cancel:") || activePaymentSession.status !== "pending"}
                                  onClick={() => void cancelMockPayment(activePaymentSession.id)}
                                >
                                  Cancelar
                                </button>
                              </div>
                            </div>
                            {activePaymentSession.mock_qr_code && (
                              <small style={{ color: "var(--muted-2)" }}>
                              QR mock: {activePaymentSession.mock_qr_code}
                            </small>
                          )}
                        </div>
                      )}
                      </div>

                      <dialog
                        ref={cardDialogRef}
                        className="checkout-dialog"
                        onCancel={(event) => {
                          event.preventDefault();
                          closeCardDialog();
                        }}
                        onClose={closeCardDialog}
                      >
                        <div className="card">
                          <div className="card-content">
                            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, padding: 0 }}>
                              <div>
                                <h3 style={{ margin: 0, fontWeight: 900 }}>Checkout seguro</h3>
                                <small style={{ opacity: 0.75 }}>Página de checkout mock no estilo gateway.</small>
                              </div>
                              <button
                                className="checkout-dialog-close"
                                type="button"
                                aria-label="Fechar checkout"
                                onClick={closeCardDialog}
                              >
                                ×
                              </button>
                            </div>

                            <div style={{ marginTop: 12, display: "grid", gap: 14 }}>
                              <div style={{ display: "grid", gap: 8, background: "var(--surface-2)", border: "1px solid var(--border)", padding: 12, borderRadius: 12 }}>
                                <strong>Pedido</strong>
                                <span style={{ color: "var(--muted-2)" }}>
                                  Plano: {getPlanDisplayName(selectedPlan)} · {formatMoneyFromCents(selectedPlan.price_cents)}/mês
                                </span>
                                <span style={{ color: "var(--muted-2)", fontSize: 13 }}>
                                  Limite mensal: {formatCount(selectedPlan.monthly_question_limit)} questões
                                </span>
                                <span style={{ color: "var(--muted-2)", fontSize: 13 }}>
                                  Simulados: {formatSimulationLimitLabel(selectedPlan.monthly_simulation_limit)}
                                </span>
                              </div>

                              <div style={{ display: "grid", gap: 8 }}>
                                <strong>Método</strong>
                                {AVAILABLE_PAYMENT_GATEWAYS.map((gateway) => (
                                  <button
                                    key={gateway.key}
                                    className={`md-btn ${selectedGateway === gateway.key ? "primary" : "outline"} block`}
                                    type="button"
                                    onClick={() => setSelectedGateway(gateway.key)}
                                  >
                                    {gateway.label}
                                  </button>
                                ))}
                              </div>

                              {selectedGateway === "stripe" && (
                                <div style={{ display: "grid", gap: 12 }}>
                                  <label className="field-label">Dados do cartão</label>
                                  <input
                                    className="md-input"
                                    type="text"
                                    placeholder="Nome do titular"
                                    value={cardForm.cardholder_name}
                                    onChange={(e) => setCardForm({ ...cardForm, cardholder_name: e.target.value })}
                                  />
                                  <input
                                    className="md-input"
                                    type="text"
                                    placeholder="Número do cartão"
                                    value={cardForm.card_number}
                                    onChange={(e) => setCardForm({ ...cardForm, card_number: formatCardNumber(e.target.value) })}
                                  />
                                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                                    <input
                                      className="md-input"
                                      type="text"
                                      placeholder="Validade (MM/AA)"
                                      value={cardForm.card_expiry}
                                      onChange={(e) => setCardForm({ ...cardForm, card_expiry: formatCardExpiry(e.target.value) })}
                                    />
                                    <input
                                      className="md-input"
                                      type="text"
                                      placeholder="CVV"
                                      value={cardForm.card_cvv}
                                      onChange={(e) => setCardForm({ ...cardForm, card_cvv: normalizeOnlyDigits(e.target.value, 4) })}
                                    />
                                  </div>
                                  <input
                                    className="md-input"
                                    type="text"
                                    placeholder="CPF do titular (opcional)"
                                    value={cardForm.card_cpf}
                                    onChange={(e) => setCardForm({ ...cardForm, card_cpf: formatCardCpf(e.target.value) })}
                                  />
                                </div>
                              )}

                              {selectedGateway === "paypal" && (
                                <div style={{ display: "grid", gap: 12 }}>
                                  <label className="field-label">Conta PayPal</label>
                                  <input
                                    className="md-input"
                                    type="text"
                                    placeholder="Nome do titular"
                                    value={payPalForm.name}
                                    onChange={(e) => setPayPalForm({ ...payPalForm, name: e.target.value })}
                                  />
                                  <input
                                    className="md-input"
                                    type="email"
                                    placeholder="E-mail do PayPal"
                                    value={payPalForm.email}
                                    onChange={(e) => setPayPalForm({ ...payPalForm, email: e.target.value })}
                                  />
                                  <input
                                    className="md-input"
                                    type="tel"
                                    placeholder="Telefone"
                                    value={payPalForm.phone}
                                    onChange={(e) => setPayPalForm({ ...payPalForm, phone: e.target.value })}
                                  />
                                  <input
                                    className="md-input"
                                    type="password"
                                    placeholder="Senha de segurança"
                                    value={payPalForm.password}
                                    onChange={(e) => setPayPalForm({ ...payPalForm, password: e.target.value })}
                                  />
                                </div>
                              )}

                              {selectedGateway === "pagseguro" && (
                                <div style={{ display: "grid", gap: 12 }}>
                                  <label className="field-label">Dados PagSeguro</label>
                                  <input
                                    className="md-input"
                                    type="text"
                                    placeholder="Nome completo"
                                    value={pagSeguroForm.name}
                                    onChange={(e) => setPagSeguroForm({ ...pagSeguroForm, name: e.target.value })}
                                  />
                                  <input
                                    className="md-input"
                                    type="text"
                                    placeholder="CPF ou CNPJ"
                                    value={pagSeguroForm.cpf_cnpj}
                                    onChange={(e) => setPagSeguroForm({ ...pagSeguroForm, cpf_cnpj: e.target.value })}
                                  />
                                  <input
                                    className="md-input"
                                    type="tel"
                                    placeholder="Telefone"
                                    value={pagSeguroForm.phone}
                                    onChange={(e) => setPagSeguroForm({ ...pagSeguroForm, phone: e.target.value })}
                                  />
                                </div>
                              )}

                              <div style={{ display: "grid", gap: 10 }}>
                                <button
                                  className="md-btn primary block"
                                  type="button"
                                  disabled={isSubmittingCheckout || billingActionLoading.startsWith("checkout:")}
                                  onClick={() => {
                                    if (!saveCardForm()) return;

                                    setCardFormMessage("");
                                    setIsSubmittingCheckout(true);
                                    void startMockCheckout(selectedPlan.code).finally(() => setIsSubmittingCheckout(false));
                                    closeCardDialog();
                                  }}
                                >
                                  {isSubmittingCheckout || billingActionLoading.startsWith("checkout:")
                                    ? "Processando..."
                                    : `Pagar com ${AVAILABLE_PAYMENT_GATEWAYS.find((item) => item.key === selectedGateway)?.label}`}
                                </button>
                                <button className="md-btn outline block" type="button" onClick={closeCardDialog}>
                                  Fechar checkout
                                </button>
                                {cardFormMessage && (
                                  <small
                                    style={{
                                      color:
                                        cardFormMessage.includes("preencha") || cardFormMessage.includes("inválid")
                                          ? "var(--danger-text)"
                                          : "var(--success-text)",
                                    }}
                                  >
                                    {cardFormMessage}
                                  </small>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </dialog>
                    </div>
                  </div>
                </div>

                <div className="card">
                  <div className="card-content">
                    <details className="technical-note" open={false}>
                      <summary>Notas técnicas de integração</summary>
                      <ul style={{ margin: "12px 0 0", paddingLeft: 20, color: "var(--muted-2)" }}>
                        <li>Adicionar credenciais seguras no backend.</li>
                        <li>Gerar sessão de checkout no servidor.</li>
                        <li>Redirecionar usuário para o gateway selecionado.</li>
                        <li>Confirmar pagamento e atualizar plano no usuário.</li>
                      </ul>
                    </details>
                  </div>
                </div>
              </section>
            )}
          </main>
        </div>
      </div>
    </>
  );
}
