import assert from 'node:assert/strict';
import {
  buildExecutableCpp,
  buildExecutablePython,
  generateCppSolutionTemplate,
  generatePythonSolutionTemplate,
  formatReturnMappingHintForLang,
  formatSignatureSummaryForLang,
} from '../src/shared/solutionAdapter.ts';
import { inferJavaSignature } from '../src/shared/javaAdapter.ts';
import type { ProblemData } from '../src/shared/types.ts';

function makeProblem(partial: Partial<ProblemData>): ProblemData {
  return {
    key: 'contest:1950:A',
    siteType: 'contest',
    contestId: '1950',
    index: 'A',
    title: 'A. Test Problem',
    slug: 'Test_Problem',
    url: 'https://codeforces.com/contest/1950/problem/A',
    submitUrl: 'https://codeforces.com/contest/1950/submit',
    timeLimitText: '1 second',
    timeLimitMs: 1000,
    memoryLimitText: '256 megabytes',
    memoryLimitMb: 256,
    rating: 800,
    tags: [],
    statementHtml: '',
    inputSpecHtml: '',
    outputSpecHtml: '',
    interactionHtml: '',
    noteHtml: '',
    rawInputSpecText: '',
    rawOutputSpecText: '',
    samples: [],
    userHandle: null,
    csrfToken: null,
    compilers: [],
    pageLoadedAt: 0,
    ...partial,
  };
}

// 1. Multi-testcase YES/NO with 3 ints per line (C++ & Python)
{
  const p = makeProblem({
    rawInputSpecText:
      'The first line contains a single integer t (1 <= t <= 1000) — the number of test cases. Each test case contains three integers a, b, c.',
    samples: [
      {
        id: 's1',
        name: 'Sample 1',
        input: '3\n1 2 3\n3 2 1\n1 2 1',
        expectedOutput: 'YES\nNO\nYES',
        isSample: true,
      },
    ],
  });
  const sig = inferJavaSignature(p);

  const cppTpl = generateCppSolutionTemplate(sig);
  assert.match(cppTpl, /class Solution/);
  assert.match(cppTpl, /bool solve\(int a, int b, int c\)/);
  assert.match(cppTpl, /Output mapping: true -> "YES", false -> "NO"/);
  const cppFull = buildExecutableCpp(cppTpl, sig);
  assert.match(cppFull, /#include <bits\/stdc\+\+\.h>/);
  assert.match(cppFull, /int main\(\)/);
  assert.match(cppFull, /while \(__t--\)/);
  assert.match(cppFull, /\? "YES" : "NO"/);
  assert.match(formatSignatureSummaryForLang(sig, 'cpp'), /^t × bool solve\(/);

  const pyTpl = generatePythonSolutionTemplate(sig);
  assert.match(pyTpl, /class Solution:/);
  assert.match(pyTpl, /def solve\(self, a: int, b: int, c: int\) -> bool:/);
  assert.match(pyTpl, /Output mapping: True -> "YES", False -> "NO"/);
  const pyFull = buildExecutablePython(pyTpl, sig);
  assert.match(pyFull, /if __name__ == "__main__":/);
  assert.match(pyFull, /__t = int\(next\(__it\)\)/);
  assert.match(pyFull, /"YES" if __sol\.solve\(a, b, c\) else "NO"/);
  assert.match(formatSignatureSummaryForLang(sig, 'python'), /^t × def solve\(/);
}

// 2. Multi-testcase n + array[n] returning int
{
  const p = makeProblem({
    rawInputSpecText:
      'The first line contains the number of test cases t. Each test case starts with n followed by n integers a_i.',
    samples: [
      {
        id: 's1',
        name: 'Sample 1',
        input: '2\n4\n1 2 3 4\n3\n5 6 7',
        expectedOutput: '10\n18',
        isSample: true,
      },
    ],
  });
  const sig = inferJavaSignature(p);

  const cppTpl = generateCppSolutionTemplate(sig);
  assert.match(cppTpl, /int solve\(int n, vector<int>& nums\)/);
  const cppFull = buildExecutableCpp(
    `class Solution {\npublic:\n    int solve(int n, vector<int>& nums) { int s=0; for(int x:nums) s+=x; return s; }\n};`,
    sig
  );
  assert.match(cppFull, /vector<int> nums\(__len_1\);/);
  assert.match(cppFull, /sol\.solve\(n, nums\)/);

  const pyTpl = generatePythonSolutionTemplate(sig);
  assert.match(pyTpl, /def solve\(self, n: int, nums: List\[int\]\) -> int:/);
  const pyFull = buildExecutablePython(
    `class Solution:\n    def solve(self, n: int, nums: List[int]) -> int:\n        return sum(nums)\n`,
    sig
  );
  assert.match(pyFull, /nums = \[int\(next\(__it\)\) for _ in range\(__len_1\)\]/);
  assert.match(pyFull, /__sol\.solve\(n, nums\)/);
}

// 3. Preserves custom main() / __main__ programs untouched
{
  const p = makeProblem({
    samples: [{ id: 's1', name: 'S1', input: '4', expectedOutput: 'YES', isSample: true }],
  });
  const sig = inferJavaSignature(p);
  const customCpp = `#include <iostream>\nint main() { std::cout << "custom"; return 0; }`;
  assert.equal(buildExecutableCpp(customCpp, sig), customCpp);

  const customPy = `if __name__ == "__main__":\n    print("custom")`;
  assert.equal(buildExecutablePython(customPy, sig), customPy);
}

// 4. Boolean true/false emits directly with no hint
{
  const p = makeProblem({
    samples: [
      { id: 's1', name: 'S1', input: '4', expectedOutput: 'true', isSample: true },
      { id: 's2', name: 'S2', input: '5', expectedOutput: 'false', isSample: true },
    ],
  });
  const sig = inferJavaSignature(p);
  assert.equal(formatReturnMappingHintForLang(sig, 'cpp'), null);
  assert.equal(formatReturnMappingHintForLang(sig, 'python'), null);
  assert.match(buildExecutableCpp(generateCppSolutionTemplate(sig), sig), /\? "true" : "false"/);
  assert.match(buildExecutablePython(generatePythonSolutionTemplate(sig), sig), /"true" if __sol\.solve\(n\) else "false"/);
}

// 5. Matrix / grid and double[] formatting
{
  const pGrid = makeProblem({
    rawInputSpecText: 'First line contains n and m. Next n lines contain m integers each.',
    samples: [
      { id: 's1', name: 'S1', input: '2 3\n1 2 3\n4 5 6', expectedOutput: '5000000000', isSample: true },
    ],
  });
  const sigGrid = inferJavaSignature(pGrid);
  assert.match(generateCppSolutionTemplate(sigGrid), /long long solve\(int n, int m, vector<vector<int>>& grid\)/);
  assert.match(generatePythonSolutionTemplate(sigGrid), /def solve\(self, n: int, m: int, grid: List\[List\[int\]\]\) -> int:/);

  const pDouble = makeProblem({
    samples: [{ id: 's1', name: 'S1', input: '2\n1 2', expectedOutput: '1.5 2.5', isSample: true }],
  });
  const sigDouble = inferJavaSignature(pDouble);
  assert.match(generateCppSolutionTemplate(sigDouble), /vector<double> solve\(/);
  assert.match(buildExecutableCpp(generateCppSolutionTemplate(sigDouble), sigDouble), /setprecision\(12\)/);
  assert.match(generatePythonSolutionTemplate(sigDouble), /-> List\[float\]:/);
}

// Regression: C++ signed main() passthrough, long[][] edge list, void solve() override
{
  const baseSig = {
    methodName: 'solve',
    returnType: 'int' as const,
    params: [{ name: 'n', type: 'int' as const, readMode: 'scalar' as const }],
    hasTestCases: false,
    booleanTrue: 'YES',
    booleanFalse: 'NO',
    arraySeparator: ' ' as const,
    printArrayLength: false,
    mode: 'method' as const,
    inferredReason: 'test',
  };
  const cppSignedMain = `#include <bits/stdc++.h>\n#define int long long\nsigned main() { cout << 42; }`;
  assert.equal(buildExecutableCpp(cppSignedMain, baseSig), cppSignedMain);

  const cppIoOverride = buildExecutableCpp(`class Solution { public: void solve() { cout << "OK"; } };`, baseSig);
  assert.match(cppIoOverride, /sol\.solve\(\);/);
  assert.equal((cppIoOverride.match(/int main\(/g) || []).length, 1);

  const sigLongEdges = {
    ...baseSig,
    returnType: 'void' as const,
    params: [
      { name: 'n', type: 'int' as const, readMode: 'scalar' as const },
      { name: 'm', type: 'int' as const, readMode: 'scalar' as const },
      { name: 'edges', type: 'long[][]' as const, readMode: 'edge-list-by-prev-two' as const, lenParam: 'm' },
    ],
  };
  assert.match(
    buildExecutableCpp(generateCppSolutionTemplate(sigLongEdges), sigLongEdges),
    /vector<vector<long long>> edges/
  );
}

// Regression: Python __future__ hoisting, recursion limit, def solve(self, data) override
{
  const baseSig = {
    methodName: 'solve',
    returnType: 'int' as const,
    params: [{ name: 'n', type: 'int' as const, readMode: 'scalar' as const }],
    hasTestCases: false,
    booleanTrue: 'YES',
    booleanFalse: 'NO',
    arraySeparator: ' ' as const,
    printArrayLength: false,
    mode: 'method' as const,
    inferredReason: 'test',
  };
  const pyCode = `from __future__ import annotations\nclass Solution:\n    def solve(self, data: List[str]) -> None:\n        print("YES")\n`;
  const wrapped = buildExecutablePython(pyCode, baseSig);
  assert.ok(wrapped.startsWith('from __future__ import annotations\n'));
  assert.match(wrapped, /sys\.setrecursionlimit\(300000\)/);
  assert.match(wrapped, /Solution\(\)\.solve\(__data\)/);
}

console.log('ALL solutionAdapter (C++ & Python) tests passed!');
