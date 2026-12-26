import type { JavaParamSpec, JavaSignature, JavaTypeName, SupportedLang } from './types';
import {
  buildExecutableJava,
  formatReturnMappingHint,
  formatSignatureSummary,
  generateSolutionTemplate,
} from './javaAdapter.ts';

export function supportsLeetCodeMode(lang: SupportedLang): lang is 'java' | 'cpp' | 'python' {
  return lang === 'java' || lang === 'cpp' || lang === 'python';
}

/* ── Type Mapping ── */

function toCppType(t: JavaTypeName, asParam = false): string {
  switch (t) {
    case 'int':
      return 'int';
    case 'long':
      return 'long long';
    case 'double':
      return 'double';
    case 'boolean':
      return 'bool';
    case 'char':
      return 'char';
    case 'String':
      return asParam ? 'string&' : 'string';
    case 'int[]':
    case 'List<Integer>':
      return asParam ? 'vector<int>&' : 'vector<int>';
    case 'long[]':
    case 'List<Long>':
      return asParam ? 'vector<long long>&' : 'vector<long long>';
    case 'double[]':
      return asParam ? 'vector<double>&' : 'vector<double>';
    case 'String[]':
    case 'List<String>':
      return asParam ? 'vector<string>&' : 'vector<string>';
    case 'char[]':
      return asParam ? 'vector<char>&' : 'vector<char>';
    case 'int[][]':
      return asParam ? 'vector<vector<int>>&' : 'vector<vector<int>>';
    case 'long[][]':
      return asParam ? 'vector<vector<long long>>&' : 'vector<vector<long long>>';
    case 'char[][]':
      return asParam ? 'vector<vector<char>>&' : 'vector<vector<char>>';
    case 'String[][]':
      return asParam ? 'vector<vector<string>>&' : 'vector<vector<string>>';
    case 'void':
      return 'void';
  }
}

function cppDefaultReturn(t: JavaTypeName): string {
  switch (t) {
    case 'int':
    case 'long':
      return '0';
    case 'double':
      return '0.0';
    case 'boolean':
      return 'false';
    case 'char':
      return "' '";
    case 'String':
      return '""';
    case 'void':
      return '';
    default:
      return '{}';
  }
}

function toPythonType(t: JavaTypeName): string {
  switch (t) {
    case 'int':
    case 'long':
      return 'int';
    case 'double':
      return 'float';
    case 'boolean':
      return 'bool';
    case 'char':
    case 'String':
      return 'str';
    case 'int[]':
    case 'long[]':
    case 'List<Integer>':
    case 'List<Long>':
      return 'List[int]';
    case 'double[]':
      return 'List[float]';
    case 'String[]':
    case 'char[]':
    case 'List<String>':
      return 'List[str]';
    case 'int[][]':
    case 'long[][]':
      return 'List[List[int]]';
    case 'char[][]':
    case 'String[][]':
      return 'List[List[str]]';
    case 'void':
      return 'None';
  }
}

function pyDefaultReturn(t: JavaTypeName): string {
  switch (t) {
    case 'int':
    case 'long':
      return '0';
    case 'double':
      return '0.0';
    case 'boolean':
      return 'False';
    case 'char':
    case 'String':
      return '""';
    case 'void':
      return '';
    default:
      return '[]';
  }
}

function inferReadMode(
  p: JavaParamSpec,
  index: number,
  all: JavaParamSpec[]
): NonNullable<JavaParamSpec['readMode']> {
  if (p.readMode) return p.readMode;
  if (p.type.endsWith('[][]')) {
    const prevInts = all.slice(0, index).filter((x) => x.type === 'int' || x.type === 'long');
    return prevInts.length >= 2 ? 'matrix-by-prev-two' : 'scalar';
  }
  if (p.type.endsWith('[]') || p.type.startsWith('List<')) {
    const prevInts = all.slice(0, index).filter((x) => x.type === 'int' || x.type === 'long');
    return prevInts.length > 0 ? 'array-by-prev-param' : 'array-read-len';
  }
  return 'scalar';
}

function escapeStr(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

/* ── C++ Adapter ── */

export function generateCppSolutionTemplate(sig: JavaSignature): string {
  if (sig.mode === 'io') {
    return `class Solution {
public:
    void solve() {
        // Write your solution here using cin / cout
        
    }
};
`;
  }

  const params = sig.params.map((p) => `${toCppType(p.type, true)} ${p.name}`).join(', ');
  const ret = toCppType(sig.returnType, false);
  const hint = formatReturnMappingHintForLang(sig, 'cpp');
  const commentLine = hint ? `    // ${hint}\n` : '';
  const body =
    sig.returnType === 'void'
      ? `        // Write your solution here\n        `
      : `        // Write your solution here\n        return ${cppDefaultReturn(sig.returnType)};`;

  return `class Solution {
public:
${commentLine}    ${ret} ${sig.methodName}(${params}) {
${body}
    }
};
`;
}

function generateCppReadLines(params: JavaParamSpec[]): string[] {
  const lines: string[] = [];
  let prevIntVar: string | null = null;
  const intVars: string[] = [];

  for (let i = 0; i < params.length; i++) {
    const p = params[i];
    const mode = inferReadMode(p, i, params);

    if (p.type === 'int' || p.type === 'long') {
      lines.push(`${toCppType(p.type)} ${p.name}; cin >> ${p.name};`);
      prevIntVar = p.name;
      intVars.push(p.name);
      continue;
    }
    if (p.type === 'double' || p.type === 'char') {
      lines.push(`${toCppType(p.type)} ${p.name}; cin >> ${p.name};`);
      continue;
    }
    if (p.type === 'boolean') {
      lines.push(`string __b_${i}; cin >> __b_${i};`);
      lines.push(`bool ${p.name} = (__b_${i} == "true" || __b_${i} == "1" || __b_${i} == "YES" || __b_${i} == "Yes");`);
      continue;
    }
    if (p.type === 'String') {
      if (mode === 'rest-of-line') {
        lines.push(`string ${p.name}; getline(cin >> ws, ${p.name});`);
      } else {
        lines.push(`string ${p.name}; cin >> ${p.name};`);
      }
      continue;
    }

    if (
      p.type === 'int[]' ||
      p.type === 'long[]' ||
      p.type === 'double[]' ||
      p.type === 'String[]' ||
      p.type === 'char[]' ||
      p.type === 'List<Integer>' ||
      p.type === 'List<Long>' ||
      p.type === 'List<String>'
    ) {
      if (p.type === 'char[]') {
        lines.push(`string __tok_${i}; cin >> __tok_${i};`);
        lines.push(`vector<char> ${p.name}(__tok_${i}.begin(), __tok_${i}.end());`);
        continue;
      }
      const lenExpr =
        p.lenParam ||
        (mode === 'array-by-prev-param' && prevIntVar ? prevIntVar : null) ||
        intVars[0] ||
        null;
      const sizeVar = `__len_${i}`;
      if (lenExpr && (mode === 'array-by-prev-param' || mode === 'matrix-rows-prev-first' || p.lenParam)) {
        lines.push(`int ${sizeVar} = (int)(${lenExpr});`);
      } else {
        lines.push(`int ${sizeVar}; cin >> ${sizeVar};`);
      }
      const vecType = toCppType(p.type);
      lines.push(`${vecType} ${p.name}(${sizeVar});`);
      lines.push(`for (int __i = 0; __i < ${sizeVar}; ++__i) cin >> ${p.name}[__i];`);
      continue;
    }

    if (
      p.type === 'int[][]' ||
      p.type === 'long[][]' ||
      p.type === 'char[][]' ||
      p.type === 'String[][]'
    ) {
      if (mode === 'edge-list-by-prev-two') {
        const edgeRows = p.lenParam || intVars[1] || intVars[0] || null;
        const edgeElem = p.type === 'long[][]' ? 'long long' : 'int';
        lines.push(edgeRows ? `int __rows_${i} = (int)(${edgeRows});` : `int __rows_${i}; cin >> __rows_${i};`);
        lines.push(`vector<vector<${edgeElem}>> ${p.name}(__rows_${i}, vector<${edgeElem}>(2));`);
        lines.push(
          `for (int __r = 0; __r < __rows_${i}; ++__r) cin >> ${p.name}[__r][0] >> ${p.name}[__r][1];`
        );
        continue;
      }
      const rExpr = p.lenParam || intVars[0] || null;
      const cExpr = p.colsParam || intVars[1] || null;
      lines.push(rExpr ? `int __rows_${i} = (int)(${rExpr});` : `int __rows_${i}; cin >> __rows_${i};`);
      lines.push(cExpr ? `int __cols_${i} = (int)(${cExpr});` : `int __cols_${i}; cin >> __cols_${i};`);

      if (p.type === 'char[][]') {
        lines.push(`vector<vector<char>> ${p.name}(__rows_${i});`);
        lines.push(
          `for (int __r = 0; __r < __rows_${i}; ++__r) { string __row_s; cin >> __row_s; ${p.name}[__r].assign(__row_s.begin(), __row_s.end()); }`
        );
      } else {
        const elemType =
          p.type === 'long[][]' ? 'long long' : p.type === 'String[][]' ? 'string' : 'int';
        lines.push(`vector<vector<${elemType}>> ${p.name}(__rows_${i}, vector<${elemType}>(__cols_${i}));`);
        lines.push(
          `for (int __r = 0; __r < __rows_${i}; ++__r) for (int __c = 0; __c < __cols_${i}; ++__c) cin >> ${p.name}[__r][__c];`
        );
      }
    }
  }

  return lines;
}

function generateCppPrintLines(sig: JavaSignature): string[] {
  const callArgs = sig.params.map((p) => p.name).join(', ');
  const call = `sol.${sig.methodName}(${callArgs})`;
  const sep = sig.arraySeparator === '\n' ? "\\n" : ' ';

  switch (sig.returnType) {
    case 'void':
      return [`${call};`];
    case 'boolean':
      return [
        `cout << (${call} ? "${escapeStr(sig.booleanTrue)}" : "${escapeStr(sig.booleanFalse)}") << '\\n';`,
      ];
    case 'double':
      return [`cout << setprecision(12) << ${call} << '\\n';`];
    case 'int':
    case 'long':
    case 'char':
    case 'String':
      return [`cout << ${call} << '\\n';`];
    case 'int[]':
    case 'long[]':
    case 'double[]':
    case 'String[]':
    case 'char[]':
    case 'List<Integer>':
    case 'List<Long>':
    case 'List<String>': {
      const lines = [`auto __ans = ${call};`];
      if (sig.printArrayLength) {
        lines.push(`cout << __ans.size() << '\\n';`);
      }
      if (sig.returnType === 'double[]') {
        lines.push(`cout << setprecision(12);`);
      }
      lines.push(
        `for (size_t __i = 0; __i < __ans.size(); ++__i) { if (__i > 0) cout << "${sep}"; cout << __ans[__i]; }`
      );
      lines.push(`cout << '\\n';`);
      return lines;
    }
    case 'int[][]':
    case 'long[][]':
    case 'char[][]':
    case 'String[][]': {
      const lines = [`auto __ans = ${call};`];
      if (sig.returnType === 'char[][]') {
        lines.push(`for (const auto& __row : __ans) { for (char __ch : __row) cout << __ch; cout << '\\n'; }`);
      } else {
        lines.push(
          `for (const auto& __row : __ans) { for (size_t __c = 0; __c < __row.size(); ++__c) { if (__c > 0) cout << ' '; cout << __row[__c]; } cout << '\\n'; }`
        );
      }
      return lines;
    }
  }
}

export function buildExecutableCpp(solutionCode: string, sig: JavaSignature): string {
  // Preserve full custom programs untouched (including `signed main()` with `#define int long long`)
  if (/\b(?:int|signed|auto)\s+main\s*\(/.test(solutionCode)) {
    return solutionCode;
  }

  const extraIncludes = new Set<string>();
  let cleaned = solutionCode
    .replace(/^\s*#\s*include\s+[<"][^>"]+[>"]\s*$/gm, (line) => {
      const trimmed = line.trim();
      if (!trimmed.includes('bits/stdc++.h')) {
        extraIncludes.add(trimmed);
      }
      return '';
    })
    .replace(/^\s*using\s+namespace\s+std\s*;\s*$/gm, '')
    .trim();

  if (!/\bclass\s+Solution\b/.test(cleaned)) {
    cleaned = `class Solution {\npublic:\n${cleaned}\n};`;
  }

  const includesBlock = ['#include <bits/stdc++.h>', ...Array.from(extraIncludes)].join('\n');
  const usesIo = sig.mode === 'io' || /\bvoid\s+solve\s*\(\s*\)/.test(cleaned);

  if (usesIo) {
    return `${includesBlock}
using namespace std;

${cleaned}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    Solution sol;
    sol.solve();
    return 0;
}
`;
  }

  const readLines = generateCppReadLines(sig.params);
  const printLines = generateCppPrintLines(sig);
  const indent = sig.hasTestCases ? '        ' : '    ';
  const bodyLines = [...readLines, ...printLines].map((l) => `${indent}${l}`).join('\n');

  const mainBody = sig.hasTestCases
    ? `    int __t;\n    if (!(cin >> __t)) return 0;\n    while (__t--) {\n${bodyLines}\n    }`
    : bodyLines;

  return `${includesBlock}
using namespace std;

${cleaned}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    Solution sol;
${mainBody}
    return 0;
}
`;
}

/* ── Python Adapter ── */

export function generatePythonSolutionTemplate(sig: JavaSignature): string {
  if (sig.mode === 'io') {
    return `class Solution:
    def solve(self, data: List[str]) -> None:
        # Write your solution here using token list \`data\`
        pass
`;
  }

  const params = sig.params.map((p) => `${p.name}: ${toPythonType(p.type)}`).join(', ');
  const ret = toPythonType(sig.returnType);
  const hint = formatReturnMappingHintForLang(sig, 'python');
  const commentLine = hint ? `    # ${hint}\n` : '';
  const body =
    sig.returnType === 'void'
      ? `        # Write your solution here\n        pass`
      : `        # Write your solution here\n        return ${pyDefaultReturn(sig.returnType)}`;

  const argList = params ? `self, ${params}` : 'self';
  return `class Solution:
${commentLine}    def ${sig.methodName}(${argList}) -> ${ret}:
${body}
`;
}

function generatePythonReadLines(params: JavaParamSpec[]): string[] {
  const lines: string[] = [];
  let prevIntVar: string | null = null;
  const intVars: string[] = [];

  for (let i = 0; i < params.length; i++) {
    const p = params[i];
    const mode = inferReadMode(p, i, params);

    if (p.type === 'int' || p.type === 'long') {
      lines.push(`${p.name} = int(next(__it))`);
      prevIntVar = p.name;
      intVars.push(p.name);
      continue;
    }
    if (p.type === 'double') {
      lines.push(`${p.name} = float(next(__it))`);
      continue;
    }
    if (p.type === 'boolean') {
      lines.push(`${p.name} = next(__it).lower() in ("true", "1", "yes")`);
      continue;
    }
    if (p.type === 'char') {
      lines.push(`${p.name} = next(__it)[0]`);
      continue;
    }
    if (p.type === 'String') {
      if (mode === 'rest-of-line') {
        lines.push(`${p.name} = next(__lines)`);
      } else {
        lines.push(`${p.name} = next(__it)`);
      }
      continue;
    }

    if (
      p.type === 'int[]' ||
      p.type === 'long[]' ||
      p.type === 'double[]' ||
      p.type === 'String[]' ||
      p.type === 'char[]' ||
      p.type === 'List<Integer>' ||
      p.type === 'List<Long>' ||
      p.type === 'List<String>'
    ) {
      if (p.type === 'char[]') {
        lines.push(`${p.name} = list(next(__it))`);
        continue;
      }
      const lenExpr =
        p.lenParam ||
        (mode === 'array-by-prev-param' && prevIntVar ? prevIntVar : null) ||
        intVars[0] ||
        null;
      const sizeVar = `__len_${i}`;
      if (lenExpr && (mode === 'array-by-prev-param' || mode === 'matrix-rows-prev-first' || p.lenParam)) {
        lines.push(`${sizeVar} = int(${lenExpr})`);
      } else {
        lines.push(`${sizeVar} = int(next(__it))`);
      }

      if (p.type === 'double[]') {
        lines.push(`${p.name} = [float(next(__it)) for _ in range(${sizeVar})]`);
      } else if (p.type === 'String[]' || p.type === 'List<String>') {
        lines.push(`${p.name} = [next(__it) for _ in range(${sizeVar})]`);
      } else {
        lines.push(`${p.name} = [int(next(__it)) for _ in range(${sizeVar})]`);
      }
      continue;
    }

    if (
      p.type === 'int[][]' ||
      p.type === 'long[][]' ||
      p.type === 'char[][]' ||
      p.type === 'String[][]'
    ) {
      if (mode === 'edge-list-by-prev-two') {
        const edgeRows = p.lenParam || intVars[1] || intVars[0] || null;
        lines.push(edgeRows ? `__rows_${i} = int(${edgeRows})` : `__rows_${i} = int(next(__it))`);
        lines.push(`${p.name} = [[int(next(__it)), int(next(__it))] for _ in range(__rows_${i})]`);
        continue;
      }
      const rExpr = p.lenParam || intVars[0] || null;
      const cExpr = p.colsParam || intVars[1] || null;
      lines.push(rExpr ? `__rows_${i} = int(${rExpr})` : `__rows_${i} = int(next(__it))`);
      lines.push(cExpr ? `__cols_${i} = int(${cExpr})` : `__cols_${i} = int(next(__it))`);

      if (p.type === 'char[][]') {
        lines.push(`${p.name} = [list(next(__it)) for _ in range(__rows_${i})]`);
      } else if (p.type === 'String[][]') {
        lines.push(`${p.name} = [[next(__it) for _ in range(__cols_${i})] for _ in range(__rows_${i})]`);
      } else {
        lines.push(`${p.name} = [[int(next(__it)) for _ in range(__cols_${i})] for _ in range(__rows_${i})]`);
      }
    }
  }

  return lines;
}

function generatePythonPrintLines(sig: JavaSignature): string[] {
  const callArgs = sig.params.map((p) => p.name).join(', ');
  const call = `__sol.${sig.methodName}(${callArgs})`;
  const sep = sig.arraySeparator === '\n' ? '\\n' : ' ';

  switch (sig.returnType) {
    case 'void':
      return [`${call}`];
    case 'boolean':
      return [
        `__out.append("${escapeStr(sig.booleanTrue)}" if ${call} else "${escapeStr(sig.booleanFalse)}")`,
      ];
    case 'int':
    case 'long':
    case 'double':
    case 'char':
    case 'String':
      return [`__out.append(str(${call}))`];
    case 'int[]':
    case 'long[]':
    case 'double[]':
    case 'String[]':
    case 'char[]':
    case 'List<Integer>':
    case 'List<Long>':
    case 'List<String>': {
      const lines = [`__ans = ${call}`];
      if (sig.printArrayLength) {
        lines.push(`__out.append(str(len(__ans)))`);
      }
      lines.push(`__out.append("${sep}".join(map(str, __ans)))`);
      return lines;
    }
    case 'int[][]':
    case 'long[][]':
    case 'char[][]':
    case 'String[][]': {
      const lines = [`__ans = ${call}`];
      if (sig.returnType === 'char[][]') {
        lines.push(`for __row in __ans:`);
        lines.push(`    __out.append("".join(__row))`);
      } else {
        lines.push(`for __row in __ans:`);
        lines.push(`    __out.append(" ".join(map(str, __row)))`);
      }
      return lines;
    }
  }
}

export function buildExecutablePython(solutionCode: string, sig: JavaSignature): string {
  // Preserve full custom scripts untouched
  if (/if\s+__name__\s*==\s*['"]__main__['"]/.test(solutionCode)) {
    return solutionCode;
  }

  const futureImports: string[] = [];
  let cleaned = solutionCode
    .replace(/^\s*from\s+__future__\s+import\s+.+$/gm, (line) => {
      futureImports.push(line.trim());
      return '';
    })
    .trim();

  if (!/\bclass\s+Solution\b/.test(cleaned)) {
    const indented = cleaned
      .split('\n')
      .map((l) => (l.length ? `    ${l}` : l))
      .join('\n');
    cleaned = `class Solution:\n${indented}`;
  }

  const futureBlock = futureImports.length > 0 ? `${futureImports.join('\n')}\n` : '';
  const header = `${futureBlock}import sys\nfrom typing import Any, Dict, List, Optional, Set, Tuple\n\n`;
  const usesIo = sig.mode === 'io' || /\bdef\s+solve\s*\(\s*self\s*,\s*data\b/.test(cleaned);

  if (usesIo) {
    return `${header}${cleaned}


def __main() -> None:
    sys.setrecursionlimit(300000)
    __data = sys.stdin.read().split()
    Solution().solve(__data)


if __name__ == "__main__":
    __main()
`;
  }

  const usesRestOfLine = sig.params.some((p) => p.type === 'String' && p.readMode === 'rest-of-line');
  const readLines = generatePythonReadLines(sig.params);
  const printLines = generatePythonPrintLines(sig);
  const indent = sig.hasTestCases ? '        ' : '    ';
  const bodyLines = [...readLines, ...printLines].map((l) => `${indent}${l}`).join('\n');

  const inputSetup = usesRestOfLine
    ? `    __raw = sys.stdin.read()
    if not __raw.strip():
        return
    __lines = iter([l for l in __raw.splitlines() if l.strip()])
    __it = iter(__raw.split())`
    : `    __data = sys.stdin.read().split()
    if not __data:
        return
    __it = iter(__data)`;

  const mainBody = sig.hasTestCases
    ? `    __t = int(next(__it))\n    for _ in range(__t):\n${bodyLines}`
    : bodyLines;

  return `${header}${cleaned}


def __main() -> None:
    sys.setrecursionlimit(300000)
${inputSetup}
    __sol = Solution()
    __out: List[str] = []
${mainBody}
    if __out:
        sys.stdout.write("\\n".join(__out) + "\\n")


if __name__ == "__main__":
    __main()
`;
}

/* ── Unified Dispatch Helpers ── */

export function generateSolutionTemplateForLang(
  sig: JavaSignature,
  lang: 'java' | 'cpp' | 'python'
): string {
  if (lang === 'cpp') return generateCppSolutionTemplate(sig);
  if (lang === 'python') return generatePythonSolutionTemplate(sig);
  return generateSolutionTemplate(sig);
}

export function buildExecutableForLang(
  code: string,
  sig: JavaSignature,
  lang: 'java' | 'cpp' | 'python'
): string {
  if (lang === 'cpp') return buildExecutableCpp(code, sig);
  if (lang === 'python') return buildExecutablePython(code, sig);
  return buildExecutableJava(code, sig);
}

export function formatReturnMappingHintForLang(
  sig: JavaSignature | null,
  lang: SupportedLang
): string | null {
  if (!sig || sig.mode === 'io') return null;
  if (lang === 'java') return formatReturnMappingHint(sig);
  if (lang !== 'cpp' && lang !== 'python') return null;
  if (sig.returnType === 'boolean') {
    const defTrue = lang === 'python' ? 'True' : 'true';
    const defFalse = lang === 'python' ? 'False' : 'false';
    if (sig.booleanTrue === 'true' && sig.booleanFalse === 'false') return null;
    return `Output mapping: ${defTrue} -> "${sig.booleanTrue}", ${defFalse} -> "${sig.booleanFalse}"`;
  }
  if (
    (sig.returnType.endsWith('[]') || sig.returnType.startsWith('List<')) &&
    !sig.returnType.endsWith('[][]')
  ) {
    const sepName = sig.arraySeparator === '\n' ? 'newline' : 'space';
    const lenNote = sig.printArrayLength ? ' (length line first)' : '';
    const ty = lang === 'python' ? toPythonType(sig.returnType) : toCppType(sig.returnType);
    return `Output format: ${ty} printed ${sepName}-separated${lenNote}`;
  }
  return null;
}

export function formatSignatureSummaryForLang(sig: JavaSignature, lang: SupportedLang): string {
  if (lang === 'java') return formatSignatureSummary(sig);
  if (lang === 'cpp') {
    if (sig.mode === 'io') return 'void solve()';
    const params = sig.params.map((p) => `${toCppType(p.type, true)} ${p.name}`).join(', ');
    const prefix = sig.hasTestCases ? 't × ' : '';
    return `${prefix}${toCppType(sig.returnType)} ${sig.methodName}(${params})`;
  }
  if (lang === 'python') {
    if (sig.mode === 'io') return 'def solve(self, data: List[str]) -> None';
    const params = sig.params.map((p) => `${p.name}: ${toPythonType(p.type)}`).join(', ');
    const argList = params ? `self, ${params}` : 'self';
    const prefix = sig.hasTestCases ? 't × ' : '';
    return `${prefix}def ${sig.methodName}(${argList}) -> ${toPythonType(sig.returnType)}`;
  }
  return formatSignatureSummary(sig);
}
