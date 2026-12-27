import assert from 'node:assert/strict';
import {
  buildExecutableJava,
  generateSolutionTemplate,
  inferJavaSignature,
} from '../src/shared/javaAdapter.ts';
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

// 1. Multi-testcase YES/NO with 3 ints per line (like Stair, Peak, or Neither)
{
  const p = makeProblem({
    rawInputSpecText: 'The first line contains a single integer t (1 <= t <= 1000) — the number of test cases. Each test case contains three integers a, b, c.',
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
  assert.equal(sig.mode, 'method');
  assert.equal(sig.hasTestCases, true);
  assert.equal(sig.returnType, 'boolean');
  assert.equal(sig.booleanTrue, 'YES');
  assert.equal(sig.booleanFalse, 'NO');
  assert.equal(sig.params.length, 3);
  const sol = generateSolutionTemplate(sig);
  assert.match(sol, /public boolean solve\(int a, int b, int c\)/);
  const full = buildExecutableJava(sol, sig);
  assert.match(full, /public class Main/);
  assert.match(full, /class Solution/);
  assert.ok(!/public class Solution/.test(full), 'Solution must not be public in Main.java');
  assert.match(full, /int __t = in\.nextInt\(\);/);
}

// 2. Multi-testcase n + array[n] returning int
{
  const p = makeProblem({
    rawInputSpecText: 'The first line contains the number of test cases t. Each test case starts with n followed by n integers a_i.',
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
  assert.equal(sig.mode, 'method');
  assert.equal(sig.hasTestCases, true);
  assert.equal(sig.returnType, 'int');
  assert.deepEqual(
    sig.params.map((x) => x.type),
    ['int', 'int[]']
  );
  const full = buildExecutableJava(
    `import java.util.*;\npublic class Solution {\n  public int solve(int n, int[] nums) { int s=0; for(int x:nums) s+=x; return s; }\n}`,
    sig
  );
  assert.match(full, /sol\.solve\(n, nums\)/);
  assert.ok(!/public class Solution/.test(full));
}

// 3. Single testcase n m + grid returning long
{
  const p = makeProblem({
    rawInputSpecText: 'First line contains n and m. Next n lines contain m integers each.',
    samples: [
      {
        id: 's1',
        name: 'Sample 1',
        input: '2 3\n1 2 3\n4 5 6',
        expectedOutput: '5000000000',
        isSample: true,
      },
    ],
  });
  const sig = inferJavaSignature(p);
  assert.equal(sig.mode, 'method');
  assert.equal(sig.hasTestCases, false);
  assert.equal(sig.returnType, 'long');
  assert.deepEqual(
    sig.params.map((x) => x.type),
    ['int', 'int', 'int[][]']
  );
}

// 4. Single integer Watermelon-style (boolean Yes/No)
{
  const p = makeProblem({
    rawInputSpecText: 'The first (and the only) input line contains integer number w (1 <= w <= 100).',
    samples: [
      {
        id: 's1',
        name: 'Sample 1',
        input: '8',
        expectedOutput: 'Yes',
        isSample: true,
      },
    ],
  });
  const sig = inferJavaSignature(p);
  assert.equal(sig.mode, 'method');
  assert.equal(sig.hasTestCases, false);
  assert.equal(sig.returnType, 'boolean');
  assert.equal(sig.booleanTrue, 'Yes');
  assert.equal(sig.booleanFalse, 'No');
  assert.deepEqual(
    sig.params.map((x) => x.type),
    ['int']
  );
}

// 5. Real CF 1950A: Stair, Peak, or Neither? (t testcases, 3 ints, String output)
{
  const p = makeProblem({
    rawInputSpecText:
      'The first line contains a single integer t (1 <= t <= 1000) — the number of test cases. The only line of each test case contains three integers a, b, and c (0 <= a, b, c <= 9).',
    samples: [
      {
        id: 's1',
        name: 'Sample 1',
        input: '7\n1 2 3\n3 2 1\n1 5 3\n3 4 1\n0 0 0\n4 1 7\n4 5 7',
        expectedOutput: 'STAIR\nNONE\nPEAK\nPEAK\nNONE\nNONE\nSTAIR',
        isSample: true,
      },
    ],
  });
  const sig = inferJavaSignature(p);
  assert.equal(sig.mode, 'method');
  assert.equal(sig.hasTestCases, true);
  assert.equal(sig.returnType, 'String');
  assert.deepEqual(
    sig.params.map((x) => x.type),
    ['int', 'int', 'int']
  );
}

// 6. true/false boolean output emits directly without YES/NO mapping
{
  const p = makeProblem({
    rawInputSpecText: 'Single integer n.',
    samples: [
      {
        id: 's1',
        name: 'Sample 1',
        input: '4',
        expectedOutput: 'true',
        isSample: true,
      },
      {
        id: 's2',
        name: 'Sample 2',
        input: '5',
        expectedOutput: 'false',
        isSample: true,
      },
    ],
  });
  const sig = inferJavaSignature(p);
  assert.equal(sig.returnType, 'boolean');
  assert.equal(sig.booleanTrue, 'true');
  assert.equal(sig.booleanFalse, 'false');
  const full = buildExecutableJava(generateSolutionTemplate(sig), sig);
  assert.match(full, /out\.append\(sol\.solve\(n\)\)\.append\('\\n'\);/);
  assert.ok(!full.includes('"YES"'), 'Must not map true/false samples to YES/NO');
}

// 7. Single-char and double[] output inference
{
  const pChar = makeProblem({
    samples: [{ id: 's1', name: 'S1', input: '1', expectedOutput: 'A', isSample: true }],
  });
  assert.equal(inferJavaSignature(pChar).returnType, 'char');

  const pDoubleArr = makeProblem({
    samples: [{ id: 's1', name: 'S1', input: '2\n1 2', expectedOutput: '1.5 2.5', isSample: true }],
  });
  assert.equal(inferJavaSignature(pDoubleArr).returnType, 'double[]');
}

// 8. 69A Young Physicist regression: FastScanner MUST be top-level (accessible from class Solution!)
{
  const p69 = makeProblem({
    contestId: '69',
    index: 'A',
    title: 'A. Young Physicist',
    samples: [
      { id: 's1', name: 'S1', input: '3\n4 1 7\n-2 4 -1\n1 -5 -3', expectedOutput: 'NO', isSample: true },
      { id: 's2', name: 'S2', input: '3\n3 -1 7\n-5 2 -4\n2 -1 -3', expectedOutput: 'YES', isSample: true },
    ],
  });
  const sig = inferJavaSignature(p69);
  assert.equal(sig.mode, 'io');
  const userCode = `class Solution {
    public void solve(FastScanner in, StringBuilder out) throws Exception {
        int n = in.nextInt();
        int X = 0, Y = 0, Z = 0;
        while (n-- > 0) {
            X += in.nextInt();
            Y += in.nextInt();
            Z += in.nextInt();
        }
        out.append(X == 0 && Y == 0 && Z == 0 ? "YES" : "NO");
    }
}`;
  const full = buildExecutableJava(userCode, sig);
  // Top-level FastScanner (not static nested inside Main!)
  assert.match(full, /^final class FastScanner \{/m);
  assert.ok(!/static final class FastScanner/.test(full));
  assert.match(full, /import java\.math\.\*;/);

  // Even if sig.mode was 'method', writing solve(FastScanner in, StringBuilder out) auto-dispatches io!
  const forcedMethodSig = { ...sig, mode: 'method' as const, params: [{ name: 'n', type: 'int' as const }] };
  const full2 = buildExecutableJava(userCode.replace('FastScanner', 'Main.FastScanner'), forcedMethodSig);
  assert.match(full2, /sol\.solve\(in, out\);/);
  assert.ok(!full2.includes('Main.FastScanner'));
}

// 9. long[][] edge list uses long[][] instead of hardcoded int[][]
{
  const sigLongEdges = {
    methodName: 'solve',
    returnType: 'long' as const,
    params: [
      { name: 'n', type: 'int' as const, readMode: 'scalar' as const },
      { name: 'm', type: 'int' as const, readMode: 'scalar' as const },
      { name: 'edges', type: 'long[][]' as const, readMode: 'edge-list-by-prev-two' as const, lenParam: 'm' },
    ],
    hasTestCases: false,
    booleanTrue: 'YES',
    booleanFalse: 'NO',
    arraySeparator: ' ' as const,
    printArrayLength: false,
    mode: 'method' as const,
    inferredReason: 'test',
  };
  const full = buildExecutableJava(generateSolutionTemplate(sigLongEdges), sigLongEdges);
  assert.match(full, /long\[\]\[\] edges = new long\[__rows_2\]\[2\];/);
  assert.match(full, /in\.nextLong\(\)/);
}

// 10. 96A Football (binary string with digits only — MUST be String, never int/long!)
{
  const p96 = makeProblem({
    contestId: '96',
    index: 'A',
    title: 'A. Football',
    rawInputSpecText:
      "The first input line contains a non-empty string consisting of characters '0' and '1', which represents players.",
    samples: [
      { id: 's1', name: 'S1', input: '001001', expectedOutput: 'NO', isSample: true },
      { id: 's2', name: 'S2', input: '1000000001', expectedOutput: 'YES', isSample: true },
    ],
  });
  const sig = inferJavaSignature(p96);
  assert.equal(sig.mode, 'method');
  assert.deepEqual(sig.params.map((x) => x.type), ['String']);
  assert.equal(sig.returnType, 'boolean');
  assert.equal(sig.booleanTrue, 'YES');

  // Even without statement text, leading-zero sample 1 unifies sample 2 -> String!
  const p96NoSpec = makeProblem({
    samples: [
      { id: 's1', name: 'S1', input: '001001', expectedOutput: 'NO', isSample: true },
      { id: 's2', name: 'S2', input: '1000000001', expectedOutput: 'YES', isSample: true },
    ],
  });
  assert.deepEqual(inferJavaSignature(p96NoSpec).params.map((x) => x.type), ['String']);
}

// 11. 43A Football (Sample 1 has n=1 string, Sample 2 has n=5 strings -> MUST unify to int, String[])
{
  const p43 = makeProblem({
    contestId: '43',
    index: 'A',
    title: 'A. Football',
    rawInputSpecText:
      'The first line contains an integer n (1 <= n <= 100) — the number of lines in the description. Then follow n lines.',
    samples: [
      { id: 's1', name: 'S1', input: '1\nABC', expectedOutput: 'ABC', isSample: true },
      { id: 's2', name: 'S2', input: '5\nA\nABA\nABA\nA\nA', expectedOutput: 'A', isSample: true },
    ],
  });
  const sig = inferJavaSignature(p43);
  assert.equal(sig.mode, 'method');
  assert.deepEqual(sig.params.map((x) => x.type), ['int', 'String[]']);
  assert.equal(sig.returnType, 'String');
}

// 12. Cross-sample widening: int -> long and leading-zero binary output -> String
{
  const pWidenLong = makeProblem({
    samples: [
      { id: 's1', name: 'S1', input: '5', expectedOutput: '0010', isSample: true },
      { id: 's2', name: 'S2', input: '1000000000000', expectedOutput: '0101', isSample: true },
    ],
  });
  const sig = inferJavaSignature(pWidenLong);
  assert.deepEqual(sig.params.map((x) => x.type), ['long']);
  assert.equal(sig.returnType, 'String');
}

// 13. n + digit string & two binary strings on separate lines
{
  const pNS = makeProblem({
    rawInputSpecText: 'The first line contains integer n. The second line contains a binary string s of length n.',
    samples: [
      { id: 's1', name: 'S1', input: '1\n0', expectedOutput: '0', isSample: true },
      { id: 's2', name: 'S2', input: '5\n10110', expectedOutput: '1', isSample: true },
    ],
  });
  assert.deepEqual(inferJavaSignature(pNS).params.map((x) => x.type), ['int', 'String']);

  const pTwoStr = makeProblem({
    rawInputSpecText: 'Input consists of two strings s and t.',
    samples: [
      { id: 's1', name: 'S1', input: '1010\n0101', expectedOutput: '1111', isSample: true },
    ],
  });
  assert.deepEqual(inferJavaSignature(pTwoStr).params.map((x) => x.type), ['String', 'String']);
}

// 14. Incompatible samples safely fall back to generic io mode instead of wrong signature
{
  const pWeird = makeProblem({
    samples: [
      { id: 's1', name: 'S1', input: '3', expectedOutput: '1', isSample: true },
      { id: 's2', name: 'S2', input: '3 4\n1 2\n3 4\n5 6', expectedOutput: '2', isSample: true },
    ],
  });
  assert.equal(inferJavaSignature(pWeird).mode, 'io');
}

// 15. 61A Ultra-Fast Mathematician, two ints guard (2 \n 11), huge int (10^100), variable-length t widening, multi-line output mismatch
{
  // 61A: two equal-length binary strings without explicit "two strings" phrasing
  const p61 = makeProblem({
    rawInputSpecText: 'There are two lines in each input. Each of them contains a single number.',
    samples: [{ id: 's1', name: 'S1', input: '1010100\n0100101', expectedOutput: '1110001', isSample: true }],
  });
  const sig61 = inferJavaSignature(p61);
  assert.deepEqual(sig61.params.map((x) => x.type), ['String', 'String']);
  assert.equal(sig61.returnType, 'String');

  // Statement explicitly says "two integers" -> 2 \n 11 MUST stay (int, int), not (int, String)
  const pTwoInts = makeProblem({
    rawInputSpecText: 'The input contains two integers n and m on separate lines.',
    samples: [{ id: 's1', name: 'S1', input: '2\n11', expectedOutput: '13', isSample: true }],
  });
  assert.deepEqual(inferJavaSignature(pTwoInts).params.map((x) => x.type), ['int', 'int']);

  // Huge integer constraint (1 <= n <= 10^100) -> String instead of overflowing int/long
  const pHuge = makeProblem({
    rawInputSpecText: 'Single integer n (1 <= n <= 10^{100}).',
    samples: [{ id: 's1', name: 'S1', input: '123', expectedOutput: '6', isSample: true }],
  });
  assert.deepEqual(inferJavaSignature(pHuge).params.map((x) => x.type), ['String']);

  // Multi-testcase variable-length: testcase 2 forces long[] widening!
  const pVarLong = makeProblem({
    rawInputSpecText: 'The first line contains the number of test cases t. Each test case has n followed by n integers.',
    samples: [
      {
        id: 's1',
        name: 'S1',
        input: '2\n3\n1 2 3\n2\n1000000000000 5',
        expectedOutput: '6\n1000000000005',
        isSample: true,
      },
    ],
  });
  assert.deepEqual(inferJavaSignature(pVarLong).params.map((x) => x.type), ['int', 'long[]']);

  // Multi-testcase where output line count != t -> safe fallback to io mode
  const pOutMismatch = makeProblem({
    rawInputSpecText: 'The first line contains the number of test cases t. Each test case has an integer n.',
    samples: [{ id: 's1', name: 'S1', input: '2\n1\n2', expectedOutput: 'a\nb\nc', isSample: true }],
  });
  assert.equal(inferJavaSignature(pOutMismatch).mode, 'io');

  // Single-testcase multi-line output where Sample 2 has 2 tokens on a line -> must NOT assume int[]
  const pOutShape = makeProblem({
    samples: [
      { id: 's1', name: 'S1', input: '1', expectedOutput: '1\n2', isSample: true },
      { id: 's2', name: 'S2', input: '2', expectedOutput: '1 2\n3 4', isSample: true },
    ],
  });
  assert.equal(inferJavaSignature(pOutShape).returnType, 'String');
}

console.log('ALL javaAdapter tests passed!');
