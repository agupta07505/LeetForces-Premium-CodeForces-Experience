import type { CompilerOption, SupportedLang } from './types';

/**
 * Fallback compiler IDs mapped to Codeforces programTypeId values.
 * Whenever the user visits a logged-in Codeforces page, LeetForces
 * dynamically scrapes the live <select name="programTypeId"> options
 * so compiler versions are always accurate.
 */
export const DEFAULT_COMPILERS: CompilerOption[] = [
  // Java (verified against live Codeforces programTypeId dropdown)
  { id: '87', label: 'Java 21 64bit', lang: 'java' },
  { id: '36', label: 'Java 8 32bit', lang: 'java' },
  // C++
  { id: '91', label: 'GNU G++23 14.2 (64 bit, msys2)', lang: 'cpp' },
  { id: '89', label: 'GNU G++20 13.2 (64 bit, winlibs)', lang: 'cpp' },
  { id: '54', label: 'GNU G++17 7.3.0', lang: 'cpp' },
  // Python
  { id: '31', label: 'Python 3.13.2', lang: 'python' },
  { id: '70', label: 'PyPy 3.10 (7.3.15, 64bit)', lang: 'python' },
  { id: '41', label: 'PyPy 3.6.9 (7.3.0)', lang: 'python' },
  // JavaScript
  { id: '55', label: 'Node.js 15.8.0 (64bit)', lang: 'javascript' },
  { id: '34', label: 'JavaScript V8 4.8.0', lang: 'javascript' },
];

export const LANG_META: Record<
  SupportedLang,
  { label: string; shortLabel: string; monacoLang: string; extension: string; fileName: string }
> = {
  java: {
    label: 'Java',
    shortLabel: 'Java',
    monacoLang: 'java',
    extension: 'java',
    fileName: 'Main.java',
  },
  cpp: {
    label: 'C++',
    shortLabel: 'C++',
    monacoLang: 'cpp',
    extension: 'cpp',
    fileName: 'solution.cpp',
  },
  python: {
    label: 'Python',
    shortLabel: 'Python',
    monacoLang: 'python',
    extension: 'py',
    fileName: 'solution.py',
  },
  javascript: {
    label: 'JavaScript',
    shortLabel: 'JS',
    monacoLang: 'javascript',
    extension: 'js',
    fileName: 'solution.js',
  },
};

export function classifyCompilerLang(label: string): SupportedLang | null {
  const lower = label.toLowerCase();
  if (lower.includes('javascript') || lower.includes('node.js') || lower.includes('nodejs')) {
    return 'javascript';
  }
  if (lower.includes('java') && !lower.includes('javascript')) {
    return 'java';
  }
  if (lower.includes('g++') || lower.includes('c++') || lower.includes('clang++')) {
    return 'cpp';
  }
  if (lower.includes('python 3') || lower.includes('pypy 3')) {
    return 'python';
  }
  return null;
}

export function getCompilersForLang(
  lang: SupportedLang,
  scraped: CompilerOption[]
): CompilerOption[] {
  const filtered = scraped.filter((c) => c.lang === lang);
  if (filtered.length > 0) return filtered;
  return DEFAULT_COMPILERS.filter((c) => c.lang === lang);
}

export function getPreferredCompilerId(
  lang: SupportedLang,
  scraped: CompilerOption[]
): string {
  const list = getCompilersForLang(lang, scraped);
  if (lang === 'cpp') {
    const g23 = list.find((c) => /g\+\+23/i.test(c.label));
    if (g23) return g23.id;
    const g20 = list.find((c) => /g\+\+20/i.test(c.label));
    if (g20) return g20.id;
  }
  if (lang === 'java') {
    const j21 = list.find((c) => /java\s*21/i.test(c.label));
    if (j21) return j21.id;
    const j17 = list.find((c) => /java\s*17/i.test(c.label));
    if (j17) return j17.id;
  }
  if (lang === 'python') {
    const pypy = list.find((c) => /pypy\s*3/i.test(c.label));
    const py3 = list.find((c) => /python\s*3/i.test(c.label));
    if (py3) return py3.id;
    if (pypy) return pypy.id;
  }
  if (lang === 'javascript') {
    const node = list.find((c) => /node\.js/i.test(c.label));
    if (node) return node.id;
  }
  return list[0]?.id ?? '';
}

export function detectLangFromCFName(programmingLanguage: string): SupportedLang {
  return classifyCompilerLang(programmingLanguage) ?? 'cpp';
}
