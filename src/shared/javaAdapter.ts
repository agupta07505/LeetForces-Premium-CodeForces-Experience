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
const LEADING_ZERO_REGEX = /^[+-]?0\d+$/;
const FLOAT_REGEX = /^[+-]?(?:\d+\.\d+|\d+[eE][+-]?\d+|\d+\.\d+[eE][+-]?\d+)$/;

interface InputSpecHints {
  preferLong: boolean;
  expectsHugeIntString: boolean;
  expectsSingleString: boolean;
  expectsTwoStrings: boolean;
  expectsNAndString: boolean;
  expectsNStrings: boolean;
  expectsTwoIntegers: boolean;
  expectsChar: boolean;
  expectsDouble: boolean;
}

function hasLeadingZeroDigits(tok: string): boolean {
  return LEADING_ZERO_REGEX.test(tok);
}

function isPlainInt64(tok: string): boolean {
  return INT_REGEX.test(tok) && !hasLeadingZeroDigits(tok) && isInt64(tok);
}

function inputMentionsHugeInt(inputSpecText: string): boolean {
  const text = inputSpecText.replace(/\s+/g, ' ');
  return /10\s*\^?\s*\{?\s*(?:[2-9]\d|\d{3,})\s*\}?/.test(text);
}

function analyzeInputSpecHints(inputSpecText: string): InputSpecHints {
  const lower = inputSpecText.replace(/\s+/g, ' ').toLowerCase();
  const expectsTwoIntegers =
    /\btwo\s+(?:positive\s+|non-negative\s+)?integers?\b/.test(lower) ||
    /\bsecond\s+line\s+contains\s+(?:a\s+|an\s+|one\s+|the\s+)?(?:single\s+|positive\s+)?integer\b/.test(
      lower
    );
  const expectsTwoStrings =
    /\btwo\s+(?:non-empty\s+|binary\s+)?strings?\b/.test(lower) ||
    /\bstrings?\s+\$?[a-z]\$?\s+and\s+\$?[a-z]\$?\b/.test(lower) ||
    (/\btwo\s+lines\b/.test(lower) && /\b(?:binary|digits?|zeros?\s+and\s+ones?|'0'\s+and\s+'1')\b/.test(lower));
  const expectsNStrings =
    /\b\$?n\$?\s+(?:lines?|strings?|words?|names?)\b/.test(lower) &&
    /\b(?:strings?|words?|team|names?)\b/.test(lower);
  const expectsNAndString =
    !expectsNStrings &&
    !expectsTwoIntegers &&
    /\binteger\s+\$?n\$?\b/.test(lower) &&
    /\b(?:binary\s+string|digit\s+string|string\s+(?:of\s+length\s+\$?n\$?|consisting|composed|made|containing)|length\s+\$?n\$?\s+string|string\s+\$?s\$?)\b/.test(
      lower
    );
  const mentionsStringType =
    /\b(?:binary\s+string|digit\s+string|non-empty\s+string|single\s+string|a\s+string|the\s+string|string\s+\$?[a-z]\$?|sequence\s+of\s+characters|word|consisting\s+of\s+(?:characters|digits|zeros|ones|letters)|characters?\s*['"‘’“”]?[01]['"‘’“”]?\s*(?:and|or|,)\s*['"‘’“”]?[01]['"‘’“”]?)\b/.test(
      lower
    );
  const expectsSingleString =
    !expectsTwoStrings && !expectsNStrings && !expectsNAndString && mentionsStringType;
  const expectsChar = /\bsingle\s+character\b/.test(lower) && !mentionsStringType;
  const expectsDouble =
    /\breal\s+numbers?\b|\bfloating[- ]?point\b|\bdecimal\s+numbers?\b/.test(lower);

  return {
    preferLong: inputMentionsLongNumbers(inputSpecText),
    expectsHugeIntString: inputMentionsHugeInt(inputSpecText),
    expectsSingleString,
    expectsTwoStrings,
    expectsNAndString,
    expectsNStrings,
    expectsTwoIntegers,
    expectsChar,
    expectsDouble,
  };
}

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

  // Sanity check across all samples: every non-empty sample should start with a valid count t >= 1
  if (samples.length === 0) return true;
  for (const sample of samples) {
    const lines = splitNonEmptyLines(sample.input);
    if (lines.length < 2) return false;
    const firstTokens = splitTokens(lines[0]);
    if (firstTokens.length !== 1 || !isPlainInt64(firstTokens[0])) return false;
    const t = Number(firstTokens[0]);
    if (!Number.isInteger(t) || t < 1 || t > 10000) return false;
    const remainingLines = lines.length - 1;
    if (remainingLines < t) return false;

    const outLines = splitNonEmptyLines(sample.expectedOutput);
    if (outLines.length > 0 && outLines.length < t) return false;
  }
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
        const lowerOut = outputSpecText.toLowerCase();
        const outMentionsString =
          /\b(?:binary\s+string|string\s+of\s+digits|corresponding\s+answer|without\s+spaces|digits?\s*['"‘’“”]?[01]['"‘’“”]?\s*(?:and|or|,)\s*['"‘’“”]?[01]['"‘’“”]?|leading\s+zeros?)\b/.test(
            lowerOut
          );
        const hasLeadingZero = allTokens.some(hasLeadingZeroDigits);
        const needsLong = allTokens.some((tok) => !isSafeInt32(tok));
        const validInt64 = allTokens.every((tok) => isInt64(tok));
        if (!hasLeadingZero && !outMentionsString && validInt64) {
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
    if (allTokens.every((tok) => isPlainInt64(tok))) {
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

  // Multi-line output for single testcase — inspect ALL samples (not just outputs[0])
  if (!hasTestCases && outputs.length > 0) {
    const allOutLines = outputs.flatMap((o) => splitNonEmptyLines(o));
    if (allOutLines.length > 0 && allOutLines.every((l) => splitTokens(l).length === 1)) {
      const allToks = allOutLines.flatMap(splitTokens);
      if (allToks.every((t) => isPlainInt64(t))) {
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

  // Multi-testcase with inconsistent line counts per case -> fall back to io instead of corrupting output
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

function widenScalarType(a: JavaTypeName, b: JavaTypeName): JavaTypeName | null {
  if (a === b) return a;
  const pair = new Set([a, b]);
  if (pair.has('int') && pair.has('long')) return 'long';
  if ((pair.has('int') || pair.has('long')) && pair.has('double')) return 'double';
  if (
    pair.has('String') &&
    (pair.has('int') || pair.has('long') || pair.has('double') || pair.has('char'))
  ) {
    return 'String';
  }
  if (pair.has('char') && pair.has('String')) return 'String';
  if (pair.has('int[]') && pair.has('long[]')) return 'long[]';
  if ((pair.has('int[]') || pair.has('long[]')) && pair.has('double[]')) return 'double[]';
  if (
    pair.has('String[]') &&
    (pair.has('int[]') || pair.has('long[]') || pair.has('double[]') || pair.has('char[]'))
  ) {
    return 'String[]';
  }
  if (pair.has('int[][]') && pair.has('long[][]')) return 'long[][]';
  return null;
}

function unifyParamSpecs(base: JavaParamSpec[], next: JavaParamSpec[]): JavaParamSpec[] | null {
  if (base.length !== next.length) return null;
  const merged: JavaParamSpec[] = [];
  for (let i = 0; i < base.length; i++) {
    const a = base[i];
    const b = next[i];
    if (a.type === b.type && a.readMode === b.readMode) {
      merged.push(a);
      continue;
    }
    // Special cross-sample case (e.g., 43A Football): Sample 1 has n=1 with 1 string ("ABC"),
    // Sample 2 has n=5 with 5 strings ("A", "ABA", ...). Promote scalar -> array-by-prev-param!
    if (
      i > 0 &&
      (a.type === 'int' || a.type === 'long' || a.type === 'String' || a.type === 'double') &&
      b.readMode === 'array-by-prev-param' &&
      b.type === `${a.type}[]`
    ) {
      merged.push(b);
      continue;
    }
    if (
      i > 0 &&
      (b.type === 'int' || b.type === 'long' || b.type === 'String' || b.type === 'double') &&
      a.readMode === 'array-by-prev-param' &&
      a.type === `${b.type}[]`
    ) {
      merged.push(a);
      continue;
    }
    if (a.readMode !== b.readMode) return null;
    const widened = widenScalarType(a.type, b.type);
    if (!widened) return null;
    merged.push({ ...a, type: widened as Exclude<JavaTypeName, 'void'> });
  }
  return merged;
}

function inferCaseParams(
  caseLines: string[],
  hints: InputSpecHints
): { params: JavaParamSpec[]; reason: string } | null {
  if (caseLines.length === 0) return null;
  const tokRows = caseLines.map(splitTokens);
  const intType = (toks: string[]): 'int' | 'long' => {
    if (toks.some((t) => !isSafeInt32(t))) return 'long';
    return hints.preferLong ? 'long' : 'int';
  };
  const arrType = (toks: string[]): 'int[]' | 'long[]' =>
    intType(toks) === 'long' ? 'long[]' : 'int[]';

  // Pattern 1: Single line
  if (tokRows.length === 1) {
    const row = tokRows[0];
    if (row.length === 1) {
      const tok = row[0];
      // Statement explicitly says string, huge int (>= 10^20), or leading zero (e.g. 96A "001001"), never parse as int!
      if (hints.expectsSingleString || hints.expectsHugeIntString || hasLeadingZeroDigits(tok)) {
        return {
          params: [{ name: 's', type: 'String', readMode: 'scalar' }],
          reason: hasLeadingZeroDigits(tok)
            ? 'Detected digit/binary string with leading zeros.'
            : hints.expectsHugeIntString
            ? 'Detected huge integer constraint (>= 10^20) — using String.'
            : 'Detected single string input from statement.',
        };
      }
      if (hints.expectsChar && tok.length === 1) {
        return {
          params: [{ name: 'c', type: 'char', readMode: 'scalar' }],
          reason: 'Detected single character input.',
        };
      }
      if (isPlainInt64(tok) && !hints.expectsDouble) {
        return {
          params: [{ name: 'n', type: intType(row), readMode: 'scalar' }],
          reason: 'Detected single integer input per test case.',
        };
      }
      if (FLOAT_REGEX.test(tok) || (hints.expectsDouble && isPlainInt64(tok))) {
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
    if (row.length === 2 && (hints.expectsTwoStrings || row.every((t) => !isPlainInt64(t)))) {
      return {
        params: [
          { name: 's', type: 'String', readMode: 'scalar' },
          { name: 't', type: 'String', readMode: 'scalar' },
        ],
        reason: 'Detected two string inputs on a single line.',
      };
    }
    if (row.length >= 2 && row.length <= 4 && row.every((t) => isPlainInt64(t))) {
      const names = ['a', 'b', 'c', 'd'];
      return {
        params: row.map((_, i) => ({
          name: names[i],
          type: hints.expectsDouble ? 'double' : intType([row[i]]),
          readMode: 'scalar' as const,
        })),
        reason: `Detected ${row.length} numeric values on a single line.`,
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

    // 2e (checked first!): two strings on separate lines — e.g. binary/digit strings "1010\n0101" or 61A "1010100\n0100101"
    const bothEqualLengthBinary =
      r0.length === 1 &&
      r1.length === 1 &&
      r0[0].length >= 2 &&
      r0[0].length === r1[0].length &&
      /^[01]+$/.test(r0[0]) &&
      /^[01]+$/.test(r1[0]) &&
      !hints.expectsTwoIntegers;
    if (
      r0.length === 1 &&
      r1.length === 1 &&
      (hints.expectsTwoStrings ||
        bothEqualLengthBinary ||
        hints.expectsHugeIntString ||
        (!isPlainInt64(r0[0]) && !isPlainInt64(r1[0])))
    ) {
      return {
        params: [
          { name: 's', type: 'String', readMode: 'scalar' },
          { name: 't', type: 'String', readMode: 'scalar' },
        ],
        reason: 'Detected two string inputs on separate lines.',
      };
    }

    // 2a: n \n a1 a2 ... an
    if (r0.length === 1 && isPlainInt64(r0[0])) {
      const n = Number(r0[0]);
      if (n === r1.length && n >= 1 && r1.every((t) => isPlainInt64(t)) && !hints.expectsNStrings && !hints.expectsNAndString) {
        return {
          params: [
            { name: 'n', type: 'int', readMode: 'scalar' },
            { name: 'nums', type: arrType(r1), readMode: 'array-by-prev-param', lenParam: 'n' },
          ],
          reason: 'Detected length n followed by an integer array.',
        };
      }
      // 2a-str: n=1 followed by a single string when statement says n strings (e.g., 43A Football sample 1)
      if (hints.expectsNStrings && n === 1 && r1.length === 1) {
        return {
          params: [
            { name: 'n', type: 'int', readMode: 'scalar' },
            { name: 'items', type: 'String[]', readMode: 'array-by-prev-param', lenParam: 'n' },
          ],
          reason: 'Detected n followed by n string lines.',
        };
      }
      // 2b: n \n string (common CF string problems, including binary/digit strings & leading zeros!)
      if (r1.length === 1) {
        const tok1 = r1[0];
        const isDigitString =
          hasLeadingZeroDigits(tok1) ||
          hints.expectsNAndString ||
          (!hints.expectsTwoIntegers && r1[0].length === n && n > 1 && /^[01]+$/.test(tok1)) ||
          (hints.expectsSingleString && !isPlainInt64(tok1));
        if (!isPlainInt64(tok1) || isDigitString) {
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
      if (r1.length === 1 && isPlainInt64(r1[0])) {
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
    if (r0.length === 2 && r0.every((t) => isPlainInt64(t))) {
      const n = Number(r0[0]);
      if (n === r1.length && n >= 1 && r1.every((t) => isPlainInt64(t))) {
        return {
          params: [
            { name: 'n', type: 'int', readMode: 'scalar' },
            { name: 'k', type: intType([r0[1]]), readMode: 'scalar' },
            { name: 'nums', type: arrType(r1), readMode: 'array-by-prev-param', lenParam: 'n' },
          ],
          reason: 'Detected n, k followed by an integer array of length n.',
        };
      }
      if (r1.length === 1 && (!isPlainInt64(r1[0]) || hasLeadingZeroDigits(r1[0]) || hints.expectsNAndString)) {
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

    // 2f: 3 ints header (n m k) + array of length n
    if (r0.length === 3 && r0.every((t) => isPlainInt64(t))) {
      const n = Number(r0[0]);
      if (n === r1.length && n >= 1 && r1.every((t) => isPlainInt64(t))) {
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
  if (tokRows.length === 3 && tokRows[0].length === 1 && isPlainInt64(tokRows[0][0])) {
    const n = Number(tokRows[0][0]);
    if (
      n >= 1 &&
      tokRows[1].length === n &&
      tokRows[2].length === n &&
      tokRows[1].every((t) => isPlainInt64(t)) &&
      tokRows[2].every((t) => isPlainInt64(t))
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
  if (tokRows.length >= 3 && tokRows[0].length === 2 && tokRows[0].every((t) => isPlainInt64(t))) {
    const n = Number(tokRows[0][0]);
    const m = Number(tokRows[0][1]);
    if (n >= 1 && m >= 1 && tokRows.length === n + 1) {
      const body = tokRows.slice(1);
      if (body.every((r) => r.length === m && r.every((t) => isPlainInt64(t)))) {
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
      if (body.every((r) => r.length === 2 && r.every((t) => isPlainInt64(t)))) {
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
  if (tokRows.length >= 2 && tokRows[0].length === 1 && isPlainInt64(tokRows[0][0])) {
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

function extractSampleCases(sampleInput: string, hasTestCases: boolean): string[][] {
  const lines = splitNonEmptyLines(sampleInput);
  if (lines.length === 0) return [];
  if (!hasTestCases || lines.length < 2) return [lines];

  const t = Number(splitTokens(lines[0])[0]);
  const rest = lines.slice(1);
  if (t > 0 && rest.length % t === 0) {
    const chunk = rest.length / t;
    const cases: string[][] = [];
    for (let i = 0; i < Math.min(t, 20); i++) {
      cases.push(rest.slice(i * chunk, (i + 1) * chunk));
    }
    return cases;
  }

  // Variable-length testcases: walk ALL t slices when possible so sample case 2+ also gets checked!
  if (t > 0 && rest.length > 0) {
    const cases: string[][] = [];
    let pos = 0;
    while (pos < rest.length && cases.length < Math.min(t, 20)) {
      const r0 = splitTokens(rest[pos]);
      if (r0.length === 1 && isPlainInt64(r0[0]) && pos + 1 < rest.length) {
        const n = Number(r0[0]);
        const r1 = splitTokens(rest[pos + 1]);
        if (r1.length === n || (r1.length === 1 && (!isPlainInt64(r1[0]) || r1[0].length === n))) {
          cases.push(rest.slice(pos, pos + 2));
          pos += 2;
          continue;
        }
        if (pos + n < rest.length) {
          cases.push(rest.slice(pos, pos + n + 1));
          pos += n + 1;
          continue;
        }
      } else if (r0.length === 2 && r0.every((x) => isPlainInt64(x)) && pos + 1 < rest.length) {
        const n = Number(r0[0]);
        const r1 = splitTokens(rest[pos + 1]);
        if (r1.length === n) {
          cases.push(rest.slice(pos, pos + 2));
          pos += 2;
          continue;
        }
      }
      return [];
    }
    if (cases.length === Math.min(t, 20) && (t > 20 || pos === rest.length)) {
      return cases;
    }
  }
  return [];
}

/**
 * Automatically infers a LeetCode-style Java `class Solution` method signature
 * from a Codeforces problem's statement & ALL sample testcases.
 * Falls back safely to generic FastScanner `io` mode when samples disagree or are irregular.
 */
export function inferJavaSignature(problem: ProblemData): JavaSignature {
  const hasTestCases = detectMultiTestCases(problem.rawInputSpecText, problem.samples);
  const hints = analyzeInputSpecHints(problem.rawInputSpecText);

  const outputInfo = inferOutputType(
    problem.samples.map((s) => s.expectedOutput),
    hasTestCases,
    problem.rawOutputSpecText
  );

  // Check ALL samples (and all uniform testcases inside multi-testcase samples) and unify types
  if (problem.samples.length > 0) {
    let unifiedParams: JavaParamSpec[] | null = null;
    let reason = '';
    let incompatible = false;

    for (const sample of problem.samples) {
      const caseSlices = extractSampleCases(sample.input, hasTestCases);
      if (caseSlices.length === 0) {
        incompatible = true;
        break;
      }
      for (const caseLines of caseSlices) {
        const inferred = inferCaseParams(caseLines, hints);
        if (!inferred) {
          incompatible = true;
          break;
        }
        if (!unifiedParams) {
          unifiedParams = inferred.params;
          reason = inferred.reason;
        } else {
          const merged = unifyParamSpecs(unifiedParams, inferred.params);
          if (!merged) {
            incompatible = true;
            break;
          }
          unifiedParams = merged;
        }
      }
      if (incompatible) break;
    }

    if (!incompatible && unifiedParams) {
      // Safety guard: multi-testcase sample whose output line count doesn't match t -> fall back to io!
      const multiOutMismatch =
        hasTestCases &&
        problem.samples.some((s) => {
          const inLines = splitNonEmptyLines(s.input);
          const outLines = splitNonEmptyLines(s.expectedOutput);
          if (inLines.length === 0 || outLines.length === 0) return false;
          const t = Number(splitTokens(inLines[0])[0]);
          return Number.isInteger(t) && t > 0 && outLines.length !== t;
        });
      if (!multiOutMismatch) {
        // Cross-check: binary-string inputs with multi-digit 0/1 output (e.g. 61A "1110001") -> return String!
        let finalReturnType = outputInfo.returnType;
        if (
          (finalReturnType === 'int' || finalReturnType === 'long') &&
          unifiedParams.some((p) => p.type === 'String')
        ) {
          const allOutToks = problem.samples
            .flatMap((s) => splitNonEmptyLines(s.expectedOutput))
            .flatMap(splitTokens);
          const inAllBinary = problem.samples.every((s) =>
            splitNonEmptyLines(s.input)
              .flatMap(splitTokens)
              .every((tok) => /^[01]+$/.test(tok))
          );
          if (
            inAllBinary &&
            allOutToks.length > 0 &&
            allOutToks.every((tok) => /^[01]{2,}$/.test(tok))
          ) {
            finalReturnType = 'String';
          }
        }
        return {
          methodName: 'solve',
          returnType: finalReturnType,
          params: unifiedParams,
          hasTestCases,
          booleanTrue: outputInfo.booleanTrue,
          booleanFalse: outputInfo.booleanFalse,
          arraySeparator: outputInfo.arraySeparator,
          printArrayLength: false,
          mode: 'method',
          inferredReason: `${hasTestCases ? 'Multi-testcase (t). ' : 'Single-testcase. '}${reason}`,
        };
      }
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
