import type {
  JavaParamSpec,
  JavaSignature,
  JavaTypeName,
  ProblemData,
  SampleTestCase,
} from './types';

export const JAVA_RETURN_TYPES: JavaTypeName[] = [
  'int',
  'long',
  'double',
  'boolean',
  'char',
  'String',
  'int[]',
  'long[]',
  'double[]',
  'String[]',
  'char[]',
  'int[][]',
  'long[][]',
  'char[][]',
  'String[][]',
  'List<Integer>',
  'List<Long>',
  'List<String>',
  'void',
];

export const JAVA_PARAM_TYPES: Array<Exclude<JavaTypeName, 'void'>> = JAVA_RETURN_TYPES.filter(
  (t): t is Exclude<JavaTypeName, 'void'> => t !== 'void'
);

const INT_REGEX = /^[+-]?\d+$/;
const FLOAT_REGEX = /^[+-]?(?:\d+\.\d+|\d+[eE][+-]?\d+|\d+\.\d+[eE][+-]?\d+)$/;

function isSafeInt32(tok: string): boolean {
  if (!INT_REGEX.test(tok)) return false;
  try {
    const v = BigInt(tok);
    return v >= -2147483648n && v <= 2147483647n;
  } catch {
    return false;
  }
}

function isInt64(tok: string): boolean {
  if (!INT_REGEX.test(tok)) return false;
  try {
    const v = BigInt(tok);
    return v >= -9223372036854775808n && v <= 9223372036854775807n;
  } catch {
    return false;
  }
}

function splitNonEmptyLines(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

function splitTokens(line: string): string[] {
  return line.trim().split(/\s+/).filter(Boolean);
}

function detectMultiTestCases(inputSpecText: string, samples: SampleTestCase[]): boolean {
  const lower = inputSpecText.toLowerCase();
  const explicitMulti =
    /\bnumber of test\s*cases?\b/.test(lower) ||
    /\bcontains\s+(?:a single\s+)?integer\s+t\b/.test(lower) ||
    /\bfirst line\b[^.]{0,80}\b(?:test\s*cases?|integer\s+\$?t\$?)\b/.test(lower) ||
    /\beach test\s*case\b/.test(lower) ||
    /\bdescription of (?:the )?test\s*cases?\b/.test(lower);

  if (!explicitMulti) return false;

  // Sanity check against sample 1: first line should be a positive integer t >= 1
  if (samples.length === 0) return true;
  const s1Lines = splitNonEmptyLines(samples[0].input);
  if (s1Lines.length < 2) return false;
  const firstTokens = splitTokens(s1Lines[0]);
  if (firstTokens.length !== 1 || !INT_REGEX.test(firstTokens[0])) return false;
  const t = Number(firstTokens[0]);
  if (!Number.isInteger(t) || t < 1 || t > 10000) return false;
  const remainingLines = s1Lines.length - 1;
  if (remainingLines < t) return false;

  // Check if output also looks compatible with t testcases (at least t lines, or t outputs)
  const outLines = splitNonEmptyLines(samples[0].expectedOutput);
  if (outLines.length > 0 && outLines.length < t) return false;
  return true;
}

function inputMentionsLongNumbers(inputSpecText: string): boolean {
  const text = inputSpecText.replace(/\s+/g, ' ');
  return (
    /10\s*\^?\s*\{?\s*1[0-9]\s*\}?/.test(text) ||
    /10\s*\^?\s*\{?\s*9\s*\}?\s*<\s*/.test(text) ||
    /2\s*[·*×x]\s*10\s*\^?\s*\{?\s*9/.test(text) ||
    /10\s*\^\s*\{?\s*18/.test(text)
  );
}

function inferOutputType(
  outputs: string[],
  hasTestCases: boolean,
  outputSpecText = ''
): {
  returnType: JavaTypeName;
  booleanTrue: string;
  booleanFalse: string;
  arraySeparator: ' ' | '\n';
} {
  if (outputs.length === 0) {
    return {
      returnType: 'int',
      booleanTrue: 'true',
      booleanFalse: 'false',
      arraySeparator: ' ',
    };
  }

  const allLines = outputs.flatMap((o) => splitNonEmptyLines(o));
  if (allLines.length === 0) {
    return {
      returnType: 'void',
      booleanTrue: 'true',
      booleanFalse: 'false',
      arraySeparator: ' ',
    };
  }

  const boolFmt = detectBooleanOutputFormat(allLines, outputSpecText);
  if (boolFmt) {
    return {
      returnType: 'boolean',
      booleanTrue: boolFmt.trueToken,
      booleanFalse: boolFmt.falseToken,
      arraySeparator: ' ',
    };
  }

  // For single testcase, if every sample output has a single line
  const perCaseLines = hasTestCases ? allLines : outputs.map((o) => splitNonEmptyLines(o)[0] ?? '');
  const singleLinePerCase = hasTestCases
    ? true
    : outputs.every((o) => splitNonEmptyLines(o).length === 1);

  if (singleLinePerCase && perCaseLines.every(Boolean)) {
    const tokenCounts = perCaseLines.map((l) => splitTokens(l).length);
    const allSingleToken = tokenCounts.every((c) => c === 1);
    const allTokens = perCaseLines.flatMap((l) => splitTokens(l));

    if (allSingleToken) {
      if (allTokens.every((tok) => INT_REGEX.test(tok))) {
        const needsLong = allTokens.some((tok) => !isSafeInt32(tok));
        const validInt64 = allTokens.every((tok) => isInt64(tok));
        if (validInt64) {
          return {
            returnType: needsLong ? 'long' : 'int',
            booleanTrue: 'true',
            booleanFalse: 'false',
            arraySeparator: ' ',
          };
        }
        return {
          returnType: 'String',
          booleanTrue: 'true',
          booleanFalse: 'false',
          arraySeparator: ' ',
        };
      }
      if (allTokens.every((tok) => FLOAT_REGEX.test(tok) || INT_REGEX.test(tok))) {
        const hasDecimal = allTokens.some((tok) => FLOAT_REGEX.test(tok));
        if (hasDecimal) {
          return {
            returnType: 'double',
            booleanTrue: 'true',
            booleanFalse: 'false',
            arraySeparator: ' ',
          };
        }
      }
      if (allTokens.every((tok) => tok.length === 1 && !INT_REGEX.test(tok))) {
        return {
          returnType: 'char',
          booleanTrue: 'true',
          booleanFalse: 'false',
          arraySeparator: ' ',
        };
      }
      return {
        returnType: 'String',
        booleanTrue: 'true',
        booleanFalse: 'false',
        arraySeparator: ' ',
      };
    }

    // Multiple tokens on a single line -> array or String
    if (allTokens.every((tok) => INT_REGEX.test(tok) && isInt64(tok))) {
      const needsLong = allTokens.some((tok) => !isSafeInt32(tok));
      return {
        returnType: needsLong ? 'long[]' : 'int[]',
        booleanTrue: 'true',
        booleanFalse: 'false',
        arraySeparator: ' ',
      };
    }
    if (allTokens.every((tok) => FLOAT_REGEX.test(tok) || INT_REGEX.test(tok))) {
      if (allTokens.some((tok) => FLOAT_REGEX.test(tok))) {
        return {
          returnType: 'double[]',
          booleanTrue: 'true',
          booleanFalse: 'false',
          arraySeparator: ' ',
        };
      }
    }

    return {
      returnType: 'String',
      booleanTrue: 'true',
      booleanFalse: 'false',
      arraySeparator: ' ',
    };
  }

  // Multi-line output for single testcase
  if (!hasTestCases && outputs.length > 0) {
    const out1Lines = splitNonEmptyLines(outputs[0]);
    if (out1Lines.every((l) => splitTokens(l).length === 1)) {
      const allToks = out1Lines.flatMap(splitTokens);
      if (allToks.every((t) => INT_REGEX.test(t) && isInt64(t))) {
        return {
          returnType: allToks.some((t) => !isSafeInt32(t)) ? 'long[]' : 'int[]',
          booleanTrue: 'true',
          booleanFalse: 'false',
          arraySeparator: '\n',
        };
      }
      return {
        returnType: 'String[]',
        booleanTrue: 'true',
        booleanFalse: 'false',
        arraySeparator: '\n',
      };
    }
  }

  return {
    returnType: 'String',
    booleanTrue: 'true',
    booleanFalse: 'false',
    arraySeparator: ' ',
  };
}

export function detectBooleanOutputFormat(
  sampleLines: string[],
  outputSpecText = ''
): { trueToken: string; falseToken: string } | null {
  const cleaned = sampleLines.map((l) => l.trim()).filter(Boolean);
  if (cleaned.length > 0) {
    if (cleaned.every((l) => l === 'YES' || l === 'NO')) {
      return { trueToken: 'YES', falseToken: 'NO' };
    }
    if (cleaned.every((l) => l === 'Yes' || l === 'No')) {
      return { trueToken: 'Yes', falseToken: 'No' };
    }
    if (cleaned.every((l) => l === 'yes' || l === 'no')) {
      return { trueToken: 'yes', falseToken: 'no' };
    }
    if (cleaned.every((l) => l === 'true' || l === 'false')) {
      return { trueToken: 'true', falseToken: 'false' };
    }
    if (cleaned.every((l) => l === 'True' || l === 'False')) {
      return { trueToken: 'True', falseToken: 'False' };
    }
    if (cleaned.every((l) => l === 'TRUE' || l === 'FALSE')) {
      return { trueToken: 'TRUE', falseToken: 'FALSE' };
    }
    if (cleaned.every((l) => /^(yes|no)$/i.test(l))) {
      return {
        trueToken: cleaned.find((l) => /^yes$/i.test(l)) ?? 'YES',
        falseToken: cleaned.find((l) => /^no$/i.test(l)) ?? 'NO',
      };
    }
    if (cleaned.every((l) => /^(true|false)$/i.test(l))) {
      return {
        trueToken: cleaned.find((l) => /^true$/i.test(l)) ?? 'true',
        falseToken: cleaned.find((l) => /^false$/i.test(l)) ?? 'false',
      };
    }
  }
  if (cleaned.length === 0 && outputSpecText) {
    if (/\bYES\b/.test(outputSpecText) && /\bNO\b/.test(outputSpecText)) {
      return { trueToken: 'YES', falseToken: 'NO' };
    }
    if (/\bYes\b/.test(outputSpecText) && /\bNo\b/.test(outputSpecText)) {
      return { trueToken: 'Yes', falseToken: 'No' };
    }
    if (/\btrue\b/.test(outputSpecText) && /\bfalse\b/.test(outputSpecText)) {
      return { trueToken: 'true', falseToken: 'false' };
    }
  }
  return null;
}

function inferCaseParams(
  caseLines: string[],
  preferLongValues: boolean
): { params: JavaParamSpec[]; reason: string } | null {
  if (caseLines.length === 0) return null;
  const tokRows = caseLines.map(splitTokens);
  const intType = (toks: string[]): 'int' | 'long' => {
    if (toks.some((t) => !isSafeInt32(t))) return 'long';
    return preferLongValues ? 'long' : 'int';
  };
  const arrType = (toks: string[]): 'int[]' | 'long[]' =>
    intType(toks) === 'long' ? 'long[]' : 'int[]';

  // Pattern 1: Single line
  if (tokRows.length === 1) {
    const row = tokRows[0];
    if (row.length === 1) {
      if (INT_REGEX.test(row[0]) && isInt64(row[0])) {
        return {
          params: [{ name: 'n', type: intType(row), readMode: 'scalar' }],
          reason: 'Detected single integer input per test case.',
        };
      }
      if (FLOAT_REGEX.test(row[0])) {
        return {
          params: [{ name: 'x', type: 'double', readMode: 'scalar' }],
          reason: 'Detected single floating-point input per test case.',
        };
      }
      return {
        params: [{ name: 's', type: 'String', readMode: 'scalar' }],
        reason: 'Detected single string token per test case.',
      };
    }
    if (row.length >= 2 && row.length <= 4 && row.every((t) => INT_REGEX.test(t) && isInt64(t))) {
      const names = ['a', 'b', 'c', 'd'];
      return {
        params: row.map((_, i) => ({
          name: names[i],
          type: intType([row[i]]),
          readMode: 'scalar' as const,
        })),
        reason: `Detected ${row.length} integers on a single line.`,
      };
    }
    if (row.length === 2 && row.every((t) => !INT_REGEX.test(t))) {
      return {
        params: [
          { name: 's', type: 'String', readMode: 'scalar' },
          { name: 't', type: 'String', readMode: 'scalar' },
        ],
        reason: 'Detected two string inputs on a single line.',
      };
    }
    return {
      params: [{ name: 'line', type: 'String', readMode: 'rest-of-line' }],
      reason: 'Detected a single line input.',
    };
  }

  // Pattern 2: Two lines
  if (tokRows.length === 2) {
    const r0 = tokRows[0];
    const r1 = tokRows[1];

    // 2a: n \n a1 a2 ... an
    if (r0.length === 1 && INT_REGEX.test(r0[0])) {
      const n = Number(r0[0]);
      if (n === r1.length && n >= 1 && r1.every((t) => INT_REGEX.test(t) && isInt64(t))) {
        return {
          params: [
            { name: 'n', type: 'int', readMode: 'scalar' },
            { name: 'nums', type: arrType(r1), readMode: 'array-by-prev-param', lenParam: 'n' },
          ],
          reason: 'Detected length n followed by an integer array.',
        };
      }
      // 2b: n \n string (common CF string problems!)
      if (r1.length === 1 && (!INT_REGEX.test(r1[0]) || r1[0].length === n)) {
        if (!INT_REGEX.test(r1[0]) || (n > 1 && /^[01]+$/.test(r1[0]) && r1[0].length === n)) {
          return {
            params: [
              { name: 'n', type: 'int', readMode: 'scalar' },
              { name: 's', type: 'String', readMode: 'scalar' },
            ],
            reason: 'Detected length n followed by a string s.',
          };
        }
      }
      // 2c: n \n m (two scalars on separate lines)
      if (r1.length === 1 && INT_REGEX.test(r1[0]) && isInt64(r1[0])) {
        return {
          params: [
            { name: 'n', type: intType(r0), readMode: 'scalar' },
            { name: 'm', type: intType(r1), readMode: 'scalar' },
          ],
          reason: 'Detected two scalar integers on separate lines.',
        };
      }
    }

    // 2d: n k \n a1 a2 ... an
    if (r0.length === 2 && r0.every((t) => INT_REGEX.test(t) && isInt64(t))) {
      const n = Number(r0[0]);
      if (n === r1.length && n >= 1 && r1.every((t) => INT_REGEX.test(t) && isInt64(t))) {
        return {
          params: [
            { name: 'n', type: 'int', readMode: 'scalar' },
            { name: 'k', type: intType([r0[1]]), readMode: 'scalar' },
            { name: 'nums', type: arrType(r1), readMode: 'array-by-prev-param', lenParam: 'n' },
          ],
          reason: 'Detected n, k followed by an integer array of length n.',
        };
      }
      if (r1.length === 1 && !INT_REGEX.test(r1[0])) {
        return {
          params: [
            { name: 'n', type: 'int', readMode: 'scalar' },
            { name: 'k', type: intType([r0[1]]), readMode: 'scalar' },
            { name: 's', type: 'String', readMode: 'scalar' },
          ],
          reason: 'Detected n, k followed by a string s.',
        };
      }
    }

    // 2e: two strings on separate lines
    if (r0.length === 1 && r1.length === 1 && !INT_REGEX.test(r0[0]) && !INT_REGEX.test(r1[0])) {
      return {
        params: [
          { name: 's', type: 'String', readMode: 'scalar' },
          { name: 't', type: 'String', readMode: 'scalar' },
        ],
        reason: 'Detected two string inputs on separate lines.',
      };
    }

    // 2f: 3 ints header (n m k) + array of length n
    if (r0.length === 3 && r0.every((t) => INT_REGEX.test(t) && isInt64(t))) {
      const n = Number(r0[0]);
      if (n === r1.length && n >= 1 && r1.every((t) => INT_REGEX.test(t) && isInt64(t))) {
        return {
          params: [
            { name: 'n', type: 'int', readMode: 'scalar' },
            { name: 'm', type: intType([r0[1]]), readMode: 'scalar' },
            { name: 'k', type: intType([r0[2]]), readMode: 'scalar' },
            { name: 'nums', type: arrType(r1), readMode: 'array-by-prev-param', lenParam: 'n' },
          ],
          reason: 'Detected n, m, k followed by an array of length n.',
        };
      }
    }
  }

  // Pattern 3: Three lines -> n \n a[n] \n b[n]
  if (tokRows.length === 3 && tokRows[0].length === 1 && INT_REGEX.test(tokRows[0][0])) {
    const n = Number(tokRows[0][0]);
    if (
      n >= 1 &&
      tokRows[1].length === n &&
      tokRows[2].length === n &&
      tokRows[1].every((t) => INT_REGEX.test(t) && isInt64(t)) &&
      tokRows[2].every((t) => INT_REGEX.test(t) && isInt64(t))
    ) {
      return {
        params: [
          { name: 'n', type: 'int', readMode: 'scalar' },
          { name: 'a', type: arrType(tokRows[1]), readMode: 'array-by-prev-param', lenParam: 'n' },
          { name: 'b', type: arrType(tokRows[2]), readMode: 'array-by-prev-param', lenParam: 'n' },
        ],
        reason: 'Detected n followed by two integer arrays a and b.',
      };
    }
  }

  // Pattern 4: Matrix / grid -> n m \n n rows of m ints (or char grid)
  if (tokRows.length >= 3 && tokRows[0].length === 2 && tokRows[0].every((t) => INT_REGEX.test(t))) {
    const n = Number(tokRows[0][0]);
    const m = Number(tokRows[0][1]);
    if (n >= 1 && m >= 1 && tokRows.length === n + 1) {
      const body = tokRows.slice(1);
      if (body.every((r) => r.length === m && r.every((t) => INT_REGEX.test(t) && isInt64(t)))) {
        const allBody = body.flat();
        return {
          params: [
            { name: 'n', type: 'int', readMode: 'scalar' },
            { name: 'm', type: 'int', readMode: 'scalar' },
            {
              name: 'grid',
              type: allBody.some((t) => !isSafeInt32(t)) ? 'long[][]' : 'int[][]',
              readMode: 'matrix-by-prev-two',
              lenParam: 'n',
              colsParam: 'm',
            },
          ],
          reason: 'Detected n × m integer grid.',
        };
      }
      if (body.every((r) => r.length === 1 && r[0].length === m)) {
        return {
          params: [
            { name: 'n', type: 'int', readMode: 'scalar' },
            { name: 'm', type: 'int', readMode: 'scalar' },
            {
              name: 'grid',
              type: 'String[]',
              readMode: 'matrix-rows-prev-first',
              lenParam: 'n',
            },
          ],
          reason: 'Detected n × m character grid (as String[]).',
        };
      }
    }
    // Graph edge list: n m \n m lines of (u, v)
    if (n >= 1 && m >= 1 && tokRows.length === m + 1) {
      const body = tokRows.slice(1);
      if (body.every((r) => r.length === 2 && r.every((t) => INT_REGEX.test(t)))) {
        return {
          params: [
            { name: 'n', type: 'int', readMode: 'scalar' },
            { name: 'm', type: 'int', readMode: 'scalar' },
            {
              name: 'edges',
              type: 'int[][]',
              readMode: 'edge-list-by-prev-two',
              lenParam: 'm',
            },
          ],
          reason: 'Detected graph with n vertices and m edges.',
        };
      }
    }
  }

  // Pattern 5: n followed by n strings
  if (tokRows.length >= 2 && tokRows[0].length === 1 && INT_REGEX.test(tokRows[0][0])) {
    const n = Number(tokRows[0][0]);
    if (n >= 1 && tokRows.length === n + 1 && tokRows.slice(1).every((r) => r.length === 1)) {
      return {
        params: [
          { name: 'n', type: 'int', readMode: 'scalar' },
          { name: 'items', type: 'String[]', readMode: 'array-by-prev-param', lenParam: 'n' },
        ],
        reason: 'Detected n followed by n string lines.',
      };
    }
  }

  return null;
}

/**
 * Automatically infers a LeetCode-style Java `class Solution` method signature
 * from a Codeforces problem's statement & sample testcases.
 */
export function inferJavaSignature(problem: ProblemData): JavaSignature {
  const hasTestCases = detectMultiTestCases(problem.rawInputSpecText, problem.samples);
  const preferLong = inputMentionsLongNumbers(problem.rawInputSpecText);

  const outputInfo = inferOutputType(
    problem.samples.map((s) => s.expectedOutput),
    hasTestCases,
    problem.rawOutputSpecText
  );

  // Extract first test case lines from sample 1
  if (problem.samples.length > 0) {
    const s1Lines = splitNonEmptyLines(problem.samples[0].input);
    let caseLines = s1Lines;

    if (hasTestCases && s1Lines.length >= 2) {
      const t = Number(splitTokens(s1Lines[0])[0]);
      const rest = s1Lines.slice(1);
      if (t > 0 && rest.length % t === 0) {
        caseLines = rest.slice(0, rest.length / t);
      } else if (t > 0 && rest.length > 0) {
        // Variable-length testcases (e.g., n followed by array of length n)
        const r0 = splitTokens(rest[0]);
        if (r0.length === 1 && INT_REGEX.test(r0[0]) && rest.length >= 2) {
          const n = Number(r0[0]);
          const r1 = splitTokens(rest[1]);
          if (r1.length === n) {
            caseLines = rest.slice(0, 2);
          } else if (r1.length === 1 && (!INT_REGEX.test(r1[0]) || r1[0].length === n)) {
            caseLines = rest.slice(0, 2);
          } else if (rest.length >= n + 1) {
            caseLines = rest.slice(0, n + 1);
          }
        } else if (r0.length === 2 && r0.every((x) => INT_REGEX.test(x)) && rest.length >= 2) {
          const n = Number(r0[0]);
          const r1 = splitTokens(rest[1]);
          if (r1.length === n) {
            caseLines = rest.slice(0, 2);
          }
        }
      }
    }

    const inferred = inferCaseParams(caseLines, preferLong);
    if (inferred) {
      return {
        methodName: 'solve',
        returnType: outputInfo.returnType,
        params: inferred.params,
        hasTestCases,
        booleanTrue: outputInfo.booleanTrue,
        booleanFalse: outputInfo.booleanFalse,
        arraySeparator: outputInfo.arraySeparator,
        printArrayLength: false,
        mode: 'method',
        inferredReason: `${hasTestCases ? 'Multi-testcase (t). ' : 'Single-testcase. '}${inferred.reason}`,
      };
    }
  }

  // Fallback: generic I/O signature still inside class Solution
  return {
    methodName: 'solve',
    returnType: 'void',
    params: [],
    hasTestCases: false,
    booleanTrue: 'YES',
    booleanFalse: 'NO',
    arraySeparator: ' ',
    printArrayLength: false,
    mode: 'io',
    inferredReason:
      'Input format is complex or irregular — using generic FastScanner method template. Click "Signature" to customize.',
  };
}

function defaultReturnLiteral(type: JavaTypeName): string {
  switch (type) {
    case 'int':
      return '0';
    case 'long':
      return '0L';
    case 'double':
      return '0.0';
    case 'boolean':
      return 'false';
    case 'char':
      return "' '";
    case 'String':
      return '""';
    case 'int[]':
      return 'new int[0]';
    case 'long[]':
      return 'new long[0]';
    case 'double[]':
      return 'new double[0]';
    case 'String[]':
      return 'new String[0]';
    case 'char[]':
      return 'new char[0]';
    case 'int[][]':
      return 'new int[0][0]';
    case 'long[][]':
      return 'new long[0][0]';
    case 'char[][]':
      return 'new char[0][0]';
    case 'String[][]':
      return 'new String[0][0]';
    case 'List<Integer>':
    case 'List<Long>':
    case 'List<String>':
      return 'new ArrayList<>()';
    case 'void':
      return '';
  }
}

/**
 * Generates the clean LeetCode-style `class Solution` source shown in Monaco.
 * Zero FastScanner / main() boilerplate is exposed here!
 */
export function generateSolutionTemplate(sig: JavaSignature): string {
  if (sig.mode === 'io') {
    return `class Solution {
    public void solve(FastScanner in, StringBuilder out) throws Exception {
        // Write your solution here using in.nextInt(), in.nextLong(), in.next()
        // Append answers to out (e.g., out.append(ans).append('\\n'))
        
    }
}
`;
  }

  const paramList = sig.params.map((p) => `${p.type} ${p.name}`).join(', ');
  const ret = sig.returnType;
  const hint = formatReturnMappingHint(sig);
  const commentLine = hint ? `    // ${hint}\n` : '';
  const body =
    ret === 'void'
      ? `        // Write your solution here\n        `
      : `        // Write your solution here\n        return ${defaultReturnLiteral(ret)};`;

  return `class Solution {
${commentLine}    public ${ret} ${sig.methodName}(${paramList}) {
${body}
    }
}
`;
}

export function formatReturnMappingHint(sig: JavaSignature | null): string | null {
  if (!sig || sig.mode === 'io') return null;
  if (sig.returnType === 'boolean') {
    if (sig.booleanTrue === 'true' && sig.booleanFalse === 'false') return null;
    return `Output mapping: true -> "${sig.booleanTrue}", false -> "${sig.booleanFalse}"`;
  }
  if (
    (sig.returnType.endsWith('[]') || sig.returnType.startsWith('List<')) &&
    !sig.returnType.endsWith('[][]')
  ) {
    const sepName = sig.arraySeparator === '\n' ? 'newline' : 'space';
    const lenNote = sig.printArrayLength ? ' (length line first)' : '';
    return `Output format: ${sig.returnType} printed ${sepName}-separated${lenNote}`;
  }
  return null;
}

function generateParamReadLines(params: JavaParamSpec[]): string[] {
  const lines: string[] = [];
  let prevIntVar: string | null = null;
  const intVars: string[] = [];

  for (let i = 0; i < params.length; i++) {
    const p = params[i];
    const mode = p.readMode ?? inferReadModeForParam(p, i, params);

    if (p.type === 'int') {
      lines.push(`int ${p.name} = in.nextInt();`);
      prevIntVar = p.name;
      intVars.push(p.name);
      continue;
    }
    if (p.type === 'long') {
      lines.push(`long ${p.name} = in.nextLong();`);
      prevIntVar = p.name;
      intVars.push(p.name);
      continue;
    }
    if (p.type === 'double') {
      lines.push(`double ${p.name} = in.nextDouble();`);
      continue;
    }
    if (p.type === 'boolean') {
      lines.push(`boolean ${p.name} = Boolean.parseBoolean(in.next());`);
      continue;
    }
    if (p.type === 'char') {
      lines.push(`char ${p.name} = in.next().charAt(0);`);
      continue;
    }
    if (p.type === 'String') {
      if (mode === 'rest-of-line') {
        lines.push(`String ${p.name} = in.nextLine();`);
      } else {
        lines.push(`String ${p.name} = in.next();`);
      }
      continue;
    }

    // 1D arrays & Lists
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
        lines.push(`char[] ${p.name} = in.next().toCharArray();`);
        continue;
      }

      const lenExpr =
        p.lenParam ||
        (mode === 'array-by-prev-param' && prevIntVar ? prevIntVar : null) ||
        intVars[0] ||
        null;

      const sizeVar = `__len_${i}`;
      if (lenExpr && (mode === 'array-by-prev-param' || mode === 'matrix-rows-prev-first' || p.lenParam)) {
        lines.push(`int ${sizeVar} = (int) ${lenExpr};`);
      } else {
        lines.push(`int ${sizeVar} = in.nextInt();`);
      }

      if (p.type === 'int[]') {
        lines.push(`int[] ${p.name} = new int[${sizeVar}];`);
        lines.push(`for (int __i = 0; __i < ${sizeVar}; __i++) ${p.name}[__i] = in.nextInt();`);
      } else if (p.type === 'long[]') {
        lines.push(`long[] ${p.name} = new long[${sizeVar}];`);
        lines.push(`for (int __i = 0; __i < ${sizeVar}; __i++) ${p.name}[__i] = in.nextLong();`);
      } else if (p.type === 'double[]') {
        lines.push(`double[] ${p.name} = new double[${sizeVar}];`);
        lines.push(`for (int __i = 0; __i < ${sizeVar}; __i++) ${p.name}[__i] = in.nextDouble();`);
      } else if (p.type === 'String[]') {
        lines.push(`String[] ${p.name} = new String[${sizeVar}];`);
        lines.push(`for (int __i = 0; __i < ${sizeVar}; __i++) ${p.name}[__i] = in.next();`);
      } else if (p.type === 'List<Integer>') {
        lines.push(`List<Integer> ${p.name} = new ArrayList<>(${sizeVar});`);
        lines.push(`for (int __i = 0; __i < ${sizeVar}; __i++) ${p.name}.add(in.nextInt());`);
      } else if (p.type === 'List<Long>') {
        lines.push(`List<Long> ${p.name} = new ArrayList<>(${sizeVar});`);
        lines.push(`for (int __i = 0; __i < ${sizeVar}; __i++) ${p.name}.add(in.nextLong());`);
      } else if (p.type === 'List<String>') {
        lines.push(`List<String> ${p.name} = new ArrayList<>(${sizeVar});`);
        lines.push(`for (int __i = 0; __i < ${sizeVar}; __i++) ${p.name}.add(in.next());`);
      }
      continue;
    }

    // 2D matrices
    if (
      p.type === 'int[][]' ||
      p.type === 'long[][]' ||
      p.type === 'char[][]' ||
      p.type === 'String[][]'
    ) {
      if (mode === 'edge-list-by-prev-two') {
        const edgeRows = p.lenParam || intVars[1] || intVars[0] || `in.nextInt()`;
        const edgeElem = p.type === 'long[][]' ? 'long' : 'int';
        lines.push(`int __rows_${i} = (int) (${edgeRows});`);
        lines.push(`${edgeElem}[][] ${p.name} = new ${edgeElem}[__rows_${i}][2];`);
        lines.push(
          edgeElem === 'long'
            ? `for (int __r = 0; __r < __rows_${i}; __r++) { ${p.name}[__r][0] = in.nextLong(); ${p.name}[__r][1] = in.nextLong(); }`
            : `for (int __r = 0; __r < __rows_${i}; __r++) { ${p.name}[__r][0] = in.nextInt(); ${p.name}[__r][1] = in.nextInt(); }`
        );
        continue;
      }

      const rExpr = p.lenParam || intVars[0] || null;
      const cExpr = p.colsParam || intVars[1] || null;
      lines.push(
        rExpr ? `int __rows_${i} = (int) ${rExpr};` : `int __rows_${i} = in.nextInt();`
      );
      lines.push(
        cExpr ? `int __cols_${i} = (int) ${cExpr};` : `int __cols_${i} = in.nextInt();`
      );

      if (p.type === 'int[][]') {
        lines.push(`int[][] ${p.name} = new int[__rows_${i}][__cols_${i}];`);
        lines.push(
          `for (int __r = 0; __r < __rows_${i}; __r++) for (int __c = 0; __c < __cols_${i}; __c++) ${p.name}[__r][__c] = in.nextInt();`
        );
      } else if (p.type === 'long[][]') {
        lines.push(`long[][] ${p.name} = new long[__rows_${i}][__cols_${i}];`);
        lines.push(
          `for (int __r = 0; __r < __rows_${i}; __r++) for (int __c = 0; __c < __cols_${i}; __c++) ${p.name}[__r][__c] = in.nextLong();`
        );
      } else if (p.type === 'char[][]') {
        lines.push(`char[][] ${p.name} = new char[__rows_${i}][];`);
        lines.push(
          `for (int __r = 0; __r < __rows_${i}; __r++) ${p.name}[__r] = in.next().toCharArray();`
        );
      } else {
        lines.push(`String[][] ${p.name} = new String[__rows_${i}][__cols_${i}];`);
        lines.push(
          `for (int __r = 0; __r < __rows_${i}; __r++) for (int __c = 0; __c < __cols_${i}; __c++) ${p.name}[__r][__c] = in.next();`
        );
      }
    }
  }

  return lines;
}

function inferReadModeForParam(
  p: JavaParamSpec,
  index: number,
  all: JavaParamSpec[]
): NonNullable<JavaParamSpec['readMode']> {
  if (p.type.endsWith('[][]')) {
    const prevInts = all.slice(0, index).filter((x) => x.type === 'int' || x.type === 'long');
    if (prevInts.length >= 2) return 'matrix-by-prev-two';
    return 'scalar';
  }
  if (p.type.endsWith('[]') || p.type.startsWith('List<')) {
    const prevInts = all.slice(0, index).filter((x) => x.type === 'int' || x.type === 'long');
    if (prevInts.length > 0) return 'array-by-prev-param';
    return 'array-read-len';
  }
  return 'scalar';
}

function escapeJavaString(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function generateReturnPrintLines(sig: JavaSignature): string[] {
  const sep = sig.arraySeparator === '\n' ? '\\n' : ' ';
  const callArgs = sig.params.map((p) => p.name).join(', ');
  const call = `sol.${sig.methodName}(${callArgs})`;

  switch (sig.returnType) {
    case 'void':
      return [`${call};`];
    case 'boolean':
      if (sig.booleanTrue === 'true' && sig.booleanFalse === 'false') {
        return [`out.append(${call}).append('\\n');`];
      }
      return [
        `out.append(${call} ? "${escapeJavaString(sig.booleanTrue)}" : "${escapeJavaString(sig.booleanFalse)}").append('\\n');`,
      ];
    case 'int':
    case 'long':
    case 'double':
    case 'char':
    case 'String':
      return [`out.append(${call}).append('\\n');`];
    case 'int[]':
    case 'long[]':
    case 'double[]':
    case 'String[]':
    case 'char[]': {
      const lines = [`${sig.returnType} __ans = ${call};`];
      if (sig.printArrayLength) {
        lines.push(`out.append(__ans.length).append('\\n');`);
      }
      lines.push(
        `for (int __i = 0; __i < __ans.length; __i++) { if (__i > 0) out.append("${sep}"); out.append(__ans[__i]); }`
      );
      lines.push(`out.append('\\n');`);
      return lines;
    }
    case 'List<Integer>':
    case 'List<Long>':
    case 'List<String>': {
      const lines = [`${sig.returnType} __ans = ${call};`];
      if (sig.printArrayLength) {
        lines.push(`out.append(__ans.size()).append('\\n');`);
      }
      lines.push(
        `for (int __i = 0; __i < __ans.size(); __i++) { if (__i > 0) out.append("${sep}"); out.append(__ans.get(__i)); }`
      );
      lines.push(`out.append('\\n');`);
      return lines;
    }
    case 'int[][]':
    case 'long[][]':
    case 'char[][]':
    case 'String[][]': {
      const lines = [`${sig.returnType} __ans = ${call};`];
      if (sig.returnType === 'char[][]') {
        lines.push(`for (char[] __row : __ans) { out.append(__row).append('\\n'); }`);
      } else {
        lines.push(
          `for (int __r = 0; __r < __ans.length; __r++) { for (int __c = 0; __c < __ans[__r].length; __c++) { if (__c > 0) out.append(' '); out.append(__ans[__r][__c]); } out.append('\\n'); }`
        );
      }
      return lines;
    }
  }
}

const FAST_SCANNER_JAVA = `final class FastScanner {
    private final InputStream stream;
    private final byte[] buffer = new byte[1 << 16];
    private int ptr = 0, len = 0;

    FastScanner(InputStream stream) {
        this.stream = stream;
    }

    private int readByte() throws IOException {
        if (ptr >= len) {
            len = stream.read(buffer);
            ptr = 0;
            if (len <= 0) return -1;
        }
        return buffer[ptr++];
    }

    boolean hasNext() throws IOException {
        int c;
        while ((c = readByte()) <= ' ') {
            if (c == -1) return false;
        }
        ptr--;
        return true;
    }

    String next() throws IOException {
        int c;
        while ((c = readByte()) <= ' ') {
            if (c == -1) return null;
        }
        StringBuilder sb = new StringBuilder();
        while (c > ' ') {
            sb.append((char) c);
            c = readByte();
        }
        return sb.toString();
    }

    String nextLine() throws IOException {
        int c = readByte();
        while (c == '\\n' || c == '\\r') c = readByte();
        if (c == -1) return "";
        StringBuilder sb = new StringBuilder();
        while (c != -1 && c != '\\n' && c != '\\r') {
            sb.append((char) c);
            c = readByte();
        }
        return sb.toString();
    }

    int nextInt() throws IOException {
        return (int) nextLong();
    }

    long nextLong() throws IOException {
        int c;
        while ((c = readByte()) <= ' ') {
            if (c == -1) throw new EOFException();
        }
        int sign = 1;
        if (c == '-') {
            sign = -1;
            c = readByte();
        } else if (c == '+') {
            c = readByte();
        }
        long val = 0;
        while (c > ' ') {
            val = val * 10 + (c - '0');
            c = readByte();
        }
        return val * sign;
    }

    double nextDouble() throws IOException {
        return Double.parseDouble(next());
    }

    int[] nextIntArray(int n) throws IOException {
        int[] a = new int[n];
        for (int i = 0; i < n; i++) a[i] = nextInt();
        return a;
    }

    long[] nextLongArray(int n) throws IOException {
        long[] a = new long[n];
        for (int i = 0; i < n; i++) a[i] = nextLong();
        return a;
    }
}`;

/**
 * Wraps the user's clean `class Solution` code into a complete, standalone,
 * Codeforces-submittable `public class Main` Java file.
 * FastScanner is emitted at top-level so Solution and any helper classes can access it directly.
 */
export function buildExecutableJava(solutionCode: string, sig: JavaSignature): string {
  // If user manually wrote `class Main`, preserve it as-is!
  if (/\b(?:public\s+)?class\s+Main\b/.test(solutionCode)) {
    return solutionCode.replace(/^\s*package\s+[^;]+;\s*/m, '');
  }

  // Extract any user imports & strip package declarations
  const importSet = new Set<string>([
    'import java.io.*;',
    'import java.math.*;',
    'import java.util.*;',
  ]);
  if (sig.extraImports) {
    for (const line of sig.extraImports.split('\n')) {
      const trimmed = line.trim();
      if (trimmed.startsWith('import ') && trimmed.endsWith(';')) {
        importSet.add(trimmed);
      }
    }
  }

  let cleanedSolution = solutionCode
    .replace(/^\s*package\s+[^;]+;\s*/gm, '')
    .replace(/^\s*import\s+[^;]+;\s*/gm, (match) => {
      importSet.add(match.trim());
      return '';
    })
    .replace(/\bpublic\s+class\s+Solution\b/g, 'class Solution')
    .replace(/\bMain\.FastScanner\b/g, 'FastScanner')
    .trim();

  // If the user edited without wrapping in class Solution, wrap politely
  if (!/\bclass\s+Solution\b/.test(cleanedSolution)) {
    cleanedSolution = `class Solution {\n${cleanedSolution}\n}`;
  }

  const importsBlock = Array.from(importSet).join('\n');
  const definesOwnFastScanner = /\bclass\s+FastScanner\b/.test(cleanedSolution);
  const scannerBlock = definesOwnFastScanner ? '' : `\n${FAST_SCANNER_JAVA}\n`;
  const usesIoSignature =
    sig.mode === 'io' ||
    /\bvoid\s+solve\s*\(\s*FastScanner\b/.test(cleanedSolution);

  if (usesIoSignature) {
    return `${importsBlock}

public class Main {
    public static void main(String[] args) throws Exception {
        FastScanner in = new FastScanner(System.in);
        StringBuilder out = new StringBuilder();
        Solution sol = new Solution();
        sol.solve(in, out);
        System.out.print(out);
    }
}
${scannerBlock}
${cleanedSolution}
`;
  }

  const readLines = generateParamReadLines(sig.params);
  const printLines = generateReturnPrintLines(sig);
  const bodyIndent = sig.hasTestCases ? '            ' : '        ';
  const bodyLines = [...readLines, ...printLines].map((l) => `${bodyIndent}${l}`).join('\n');

  const mainBody = sig.hasTestCases
    ? `        if (!in.hasNext()) return;
        int __t = in.nextInt();
        for (int __tc = 0; __tc < __t; __tc++) {
${bodyLines}
        }`
    : bodyLines;

  return `${importsBlock}

public class Main {
    public static void main(String[] args) throws Exception {
        FastScanner in = new FastScanner(System.in);
        StringBuilder out = new StringBuilder();
        Solution sol = new Solution();
${mainBody}
        System.out.print(out);
    }
}
${scannerBlock}
${cleanedSolution}
`;
}

/**
 * Generates a human-readable one-line signature preview for UI badges.
 */
export function formatSignatureSummary(sig: JavaSignature): string {
  if (sig.mode === 'io') {
    return 'public void solve(FastScanner in, StringBuilder out)';
  }
  const params = sig.params.map((p) => `${p.type} ${p.name}`).join(', ');
  const prefix = sig.hasTestCases ? 't × ' : '';
  return `${prefix}public ${sig.returnType} ${sig.methodName}(${params})`;
}
