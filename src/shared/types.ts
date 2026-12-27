export type SupportedLang = 'java' | 'cpp' | 'python' | 'javascript';

export type ProblemSiteType = 'problemset' | 'contest' | 'gym' | 'acmsguru';

export type DifficultyTier = 'Easy' | 'Medium' | 'Hard' | 'Unrated';

export type AppTheme = 'amoled' | 'light';

export type EditorTheme = 'sync' | 'leetforces-amoled' | 'vs-dark' | 'leetforces-light';

export type JavaEditorMode = 'leetcode' | 'classic';

export type ExecutionBackend = 'auto' | 'companion' | 'godbolt' | 'wandbox' | 'browser-js';

export type CompareMode = 'tokens' | 'exact' | 'float-1e6';

export type VerdictCode =
  | 'AC'
  | 'WA'
  | 'TLE'
  | 'MLE'
  | 'RE'
  | 'CE'
  | 'ILE'
  | 'PE'
  | 'QUEUE'
  | 'TESTING'
  | 'PENDING'
  | 'ERROR'
  | 'UNKNOWN';

export interface SampleTestCase {
  id: string;
  name: string;
  input: string;
  expectedOutput: string;
  isSample: true;
}

export interface TestCase {
  id: string;
  name: string;
  input: string;
  expectedOutput: string;
  isSample: boolean;
}

export interface CompilerOption {
  id: string;
  label: string;
  lang: SupportedLang;
}

export interface ContestMaterial {
  title: string;
  url: string;
}

export interface ProblemData {
  key: string; // e.g., "contest:1950:A" or "gym:104000:B"
  siteType: ProblemSiteType;
  contestId: string;
  index: string;
  title: string;
  slug: string;
  url: string;
  submitUrl: string;
  timeLimitText: string;
  timeLimitMs: number;
  memoryLimitText: string;
  memoryLimitMb: number;
  rating: number | null;
  tags: string[];
  contestMaterials?: ContestMaterial[];
  statementHtml: string; // Sanitized inner HTML of problem statement parts
  inputSpecHtml: string;
  outputSpecHtml: string;
  interactionHtml: string;
  noteHtml: string;
  rawInputSpecText: string;
  rawOutputSpecText: string;
  samples: SampleTestCase[];
  userHandle: string | null;
  csrfToken: string | null;
  compilers: CompilerOption[];
  pageLoadedAt: number;
}

export type JavaTypeName =
  | 'int'
  | 'long'
  | 'double'
  | 'boolean'
  | 'char'
  | 'String'
  | 'int[]'
  | 'long[]'
  | 'double[]'
  | 'String[]'
  | 'char[]'
  | 'int[][]'
  | 'long[][]'
  | 'char[][]'
  | 'String[][]'
  | 'List<Integer>'
  | 'List<Long>'
  | 'List<String>'
  | 'void';

export interface JavaParamSpec {
  name: string;
  type: Exclude<JavaTypeName, 'void'>;
  /** How to read this param from FastScanner when auto-generating main(). */
  readMode?:
    | 'scalar'
    | 'array-by-prev-param'
    | 'array-read-len'
    | 'matrix-by-prev-two'
    | 'matrix-rows-prev-first'
    | 'edge-list-by-prev-two'
    | 'rest-of-line';
  /** Reference param name (e.g., array length param `n`, or rows/cols). */
  lenParam?: string;
  colsParam?: string;
}

export interface JavaSignature {
  methodName: string;
  returnType: JavaTypeName;
  params: JavaParamSpec[];
  hasTestCases: boolean;
  /** Format used when returnType is boolean. */
  booleanTrue: string;
  booleanFalse: string;
  /** Separator when printing arrays/lists. */
  arraySeparator: ' ' | '\n';
  /** Print array length before elements if true. */
  printArrayLength: boolean;
  /** Whether auto-detection was confident or fell back to generic I/O. */
  mode: 'method' | 'io';
  /** Explanation of how the signature was inferred. */
  inferredReason: string;
  /** Extra imports required by user (optional). */
  extraImports?: string;
  /** Optional custom reader snippet override (advanced). */
  isCustom?: boolean;
}

export interface CodeTemplate {
  id: string;
  name: string;
  lang: SupportedLang;
  code: string;
  isBuiltin?: boolean;
}

export interface OracleSourceMeta {
  submissionId: number;
  lang: SupportedLang;
  author?: string;
  url: string;
}

export interface TestCaseResult {
  testcaseId: string;
  name: string;
  verdict: VerdictCode;
  passed: boolean;
  noExpected?: boolean;
  oracleSource?: OracleSourceMeta;
  input: string;
  expectedOutput: string;
  actualOutput: string;
  stderr: string;
  compileError: string;
  timeMs: number | null;
  memoryKb: number | null;
  exitCode: number | null;
  diffIndex?: number | null; // First differing token/line index
  engineUsed: 'companion' | 'godbolt' | 'wandbox' | 'browser-js';
}

export interface RunBatchResult {
  results: TestCaseResult[];
  compileError: string;
  engineUsed: 'companion' | 'godbolt' | 'wandbox' | 'browser-js';
  maxTimeMs: number | null;
  maxMemoryKb: number | null;
  passedCount: number;
  verifiedCount: number;
  totalCount: number;
  oracleError?: string;
  ranAt: number;
}

export interface SubmissionRecord {
  id: string; // Local unique ID or "cf:<submissionId>"
  cfSubmissionId: number | null;
  problemKey: string;
  contestId: string;
  problemIndex: string;
  lang: SupportedLang;
  compilerId: string;
  compilerLabel: string;
  verdict: VerdictCode;
  rawVerdict: string;
  passedTestCount: number | null;
  timeMs: number | null;
  memoryKb: number | null;
  submittedAt: number;
  code: string;
  submittedCode: string; // Full code sent to CF (includes generated Main wrapper if Java LeetCode mode)
  javaMode?: JavaEditorMode;
  directUrl: string | null;
  source: 'local' | 'codeforces';
  errorMessage?: string;
}

export interface TimerState {
  elapsedSec: number;
  running: boolean;
  startedAt: number | null; // timestamp ms when last resumed
  mode: 'stopwatch' | 'countdown';
  targetSec: number;
}

export interface ProblemState {
  problemKey: string;
  title: string;
  contestId: string;
  index: string;
  url: string;
  rating: number | null;
  lastVerdict: VerdictCode | null;
  lang: SupportedLang;
  selectedCompiler: Record<SupportedLang, string>;
  selectedTemplate: Record<SupportedLang, string>;
  code: Record<SupportedLang, string>;
  javaMode: JavaEditorMode;
  javaSolutionCode: string;
  javaClassicCode: string;
  javaSignature: JavaSignature | null;
  cppMode?: JavaEditorMode;
  cppSolutionCode?: string;
  cppClassicCode?: string;
  pythonMode?: JavaEditorMode;
  pythonSolutionCode?: string;
  pythonClassicCode?: string;
  testcases: TestCase[];
  history: SubmissionRecord[];
  notes: string;
  timer: TimerState;
  lastSavedCode?: Partial<Record<SupportedLang, string>>;
  updatedAt: number;
}

export interface UserSettings {
  theme: AppTheme;
  editorTheme: EditorTheme;
  fontSize: number;
  fontFamily: string;
  tabSize: 2 | 4;
  minimap: boolean;
  wordWrap: boolean;
  lineNumbers: 'on' | 'off';
  autoOpenOnCF: boolean;
  showRatingBadge: boolean;
  showTags: boolean;
  compareMode: CompareMode;
  executionBackend: ExecutionBackend;
  companionUrl: string;
  companionToken: string;
  wandboxUrl: string;
  cfHandle: string;
  defaultLang: SupportedLang;
  defaultJavaMode: JavaEditorMode;
  defaultCppMode?: JavaEditorMode;
  defaultPythonMode?: JavaEditorMode;
  fsSyncEnabled: boolean;
  fsSyncMode: 'browser-fs' | 'companion-fs';
  customTemplates: CodeTemplate[];
  splitLeftPct: number;
  splitConsolePct: number;
  hideProblemPane: boolean;
  hideRightPane?: boolean;
  hideConsolePane: boolean;
  autoPauseTimerOnAC: boolean;
  showTimer: boolean;
  showOpenInCFButton: boolean;
  showToggleCFButton?: boolean;
  simpleMode?: boolean;
  showOriginalCFOnProblemset: boolean;
  githubEnabled: boolean;
  githubToken: string;
  githubOwner: string;
  githubRepo: string;
  githubBranch: string;
  githubAutoCreateRepo: boolean;
  githubRepoPrivate: boolean;
  githubOnlyAC: boolean;
  themeDefaultedLightV2?: boolean;
  classicDefaultedV21?: boolean;
}

export type SyncStatus =
  | { state: 'idle'; label: string; folderName?: string; lastSavedAt?: number }
  | { state: 'saving'; label: string; folderName?: string }
  | { state: 'saved'; label: string; folderName: string; lastSavedAt: number }
  | { state: 'permission-needed'; label: string; folderName: string }
  | { state: 'error'; label: string; folderName?: string };

export interface CompanionHealth {
  ok: boolean;
  version?: string;
  compilers: Record<SupportedLang, { available: boolean; version: string }>;
  workspacePath?: string | null;
  error?: string;
}

export interface CfSubmitResult {
  ok: boolean;
  needsVerification?: boolean;
  needsLogin?: boolean;
  error?: string;
  statusUrl?: string;
  previousMaxSubmissionId?: number | null;
}

export interface FsDirMeta {
  name: string;
  updatedAt: number;
}
