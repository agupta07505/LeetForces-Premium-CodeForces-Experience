import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import tsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker';

let configured = false;

export function setupMonaco() {
  if (configured) return;
  configured = true;

  (self as unknown as { MonacoEnvironment: monaco.Environment }).MonacoEnvironment = {
    getWorker(_moduleId: string, label: string) {
      if (label === 'typescript' || label === 'javascript') {
        return new tsWorker();
      }
      return new editorWorker();
    },
  };

  // True AMOLED Black theme
  monaco.editor.defineTheme('leetforces-amoled', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '636675', fontStyle: 'italic' },
      { token: 'keyword', foreground: 'c084fc', fontStyle: 'bold' },
      { token: 'type', foreground: '38bdf8' },
      { token: 'type.identifier', foreground: '38bdf8' },
      { token: 'string', foreground: '4ade80' },
      { token: 'number', foreground: 'fbbf24' },
      { token: 'delimiter', foreground: 'd4d4d8' },
      { token: 'identifier', foreground: 'f4f4f6' },
      { token: 'annotation', foreground: 'fb923c' },
    ],
    colors: {
      'editor.background': '#000000',
      'editor.foreground': '#f4f4f6',
      'editor.lineHighlightBackground': '#0e0e14',
      'editor.lineHighlightBorder': '#181822',
      'editor.selectionBackground': '#1e3a5f99',
      'editor.inactiveSelectionBackground': '#1e293b66',
      'editorCursor.foreground': '#38bdf8',
      'editorLineNumber.foreground': '#454554',
      'editorLineNumber.activeForeground': '#e4e4e7',
      'editorIndentGuide.background1': '#181820',
      'editorIndentGuide.activeBackground1': '#323242',
      'editorWidget.background': '#0c0c10',
      'editorWidget.border': '#262630',
      'editorSuggestWidget.background': '#0c0c10',
      'editorSuggestWidget.border': '#262630',
      'editorSuggestWidget.selectedBackground': '#1f2937',
      'editorBracketMatch.background': '#38bdf822',
      'editorBracketMatch.border': '#38bdf888',
      'scrollbarSlider.background': '#27273080',
      'scrollbarSlider.hoverBackground': '#3f3f4eaa',
      'minimap.background': '#000000',
    },
  });

  // Crisp Light theme
  monaco.editor.defineTheme('leetforces-light', {
    base: 'vs',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '6b7280', fontStyle: 'italic' },
      { token: 'keyword', foreground: '1d4ed8', fontStyle: 'bold' },
      { token: 'type', foreground: '0f766e' },
      { token: 'type.identifier', foreground: '0f766e' },
      { token: 'string', foreground: '15803d' },
      { token: 'number', foreground: 'b45309' },
    ],
    colors: {
      'editor.background': '#ffffff',
      'editor.foreground': '#1f2937',
      'editor.lineHighlightBackground': '#f5f6f8',
      'editor.selectionBackground': '#dbeafe',
      'editorCursor.foreground': '#1a1a1a',
      'editorLineNumber.foreground': '#b0b7c3',
      'editorLineNumber.activeForeground': '#262626',
    },
  });

  // Register helpful competitive programming snippets
  registerSnippets();
}

function registerSnippets() {
  const mk = (
    label: string,
    insertText: string,
    detail: string,
    doc: string
  ): monaco.languages.CompletionItem => ({
    label,
    kind: monaco.languages.CompletionItemKind.Snippet,
    insertText,
    insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
    detail,
    documentation: doc,
    range: undefined as unknown as monaco.IRange,
  });

  monaco.languages.registerCompletionItemProvider('java', {
    provideCompletionItems: (model, position) => {
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn,
      };
      const items = [
        mk('fori', 'for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n\t$0\n}', 'For loop', 'Indexed for loop'),
        mk('sout', 'System.out.println(${1:ans});$0', 'Print line', 'System.out.println'),
        mk('hashmap', 'Map<${1:Integer}, ${2:Integer}> ${3:map} = new HashMap<>();$0', 'HashMap', 'Java HashMap'),
        mk('list', 'List<${1:Integer}> ${2:list} = new ArrayList<>();$0', 'ArrayList', 'Java ArrayList'),
        mk('pq', 'PriorityQueue<${1:Integer}> ${2:pq} = new PriorityQueue<>();$0', 'Min-heap', 'Java PriorityQueue'),
        mk('sort', 'Arrays.sort(${1:nums});$0', 'Sort array', 'Arrays.sort'),
        mk('gcd', 'private long gcd(long a, long b) {\n\twhile (b != 0) {\n\t\tlong t = a % b;\n\t\ta = b;\n\t\tb = t;\n\t}\n\treturn a;\n}$0', 'GCD helper', 'Euclidean GCD'),
        mk('modpow', 'private long modPow(long base, long exp, long mod) {\n\tlong res = 1;\n\tbase %= mod;\n\twhile (exp > 0) {\n\t\tif ((exp & 1) == 1) res = (res * base) % mod;\n\t\tbase = (base * base) % mod;\n\t\texp >>= 1;\n\t}\n\treturn res;\n}$0', 'Modular exponentiation', 'Binary exponentiation'),
      ].map((it) => ({ ...it, range }));
      return { suggestions: items };
    },
  });

  monaco.languages.registerCompletionItemProvider('cpp', {
    provideCompletionItems: (model, position) => {
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn,
      };
      const items = [
        mk('fori', 'for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n\t$0\n}', 'For loop', 'Indexed for loop'),
        mk('vi', 'vector<int> ${1:a}(${2:n});\nfor (auto& x : ${1:a}) cin >> x;$0', 'Read vector<int>', 'Read int vector'),
        mk('vl', 'vector<long long> ${1:a}(${2:n});\nfor (auto& x : ${1:a}) cin >> x;$0', 'Read vector<ll>', 'Read ll vector'),
        mk('yn', 'cout << (${1:ok} ? "YES" : "NO") << "\\n";$0', 'Print YES/NO', 'Conditional YES/NO'),
        mk('all', 'sort(${1:a}.begin(), ${1:a}.end());$0', 'Sort vector', 'std::sort'),
      ].map((it) => ({ ...it, range }));
      return { suggestions: items };
    },
  });

  monaco.languages.registerCompletionItemProvider('python', {
    provideCompletionItems: (model, position) => {
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn,
      };
      const items = [
        mk('rint', 'int(sys.stdin.readline())$0', 'Read int', 'Read single integer'),
        mk('rints', 'list(map(int, sys.stdin.readline().split()))$0', 'Read ints', 'Read integer list'),
        mk('yn', 'print("YES" if ${1:ok} else "NO")$0', 'Print YES/NO', 'Conditional YES/NO'),
        mk('dd', 'from collections import defaultdict, deque, Counter$0', 'Collections', 'Common CP imports'),
      ].map((it) => ({ ...it, range }));
      return { suggestions: items };
    },
  });
}

export { monaco };
