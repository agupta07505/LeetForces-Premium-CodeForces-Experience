import type { CodeTemplate, SupportedLang } from './types';

export const BUILTIN_TEMPLATES: CodeTemplate[] = [
  // Java Classic CF templates (simple Scanner default matches CF Infinity; FastReader available below)
  {
    id: 'java-simple',
    name: 'Simple (Scanner)',
    lang: 'java',
    isBuiltin: true,
    code: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        // Write your solution here
        
    }
}
`,
  },
  {
    id: 'java-fast-reader',
    name: 'FastReader (Codeforces)',
    lang: 'java',
    isBuiltin: true,
    code: `import java.io.*;
import java.util.*;

public class Main {
    static final FastScanner in = new FastScanner(System.in);
    static final StringBuilder out = new StringBuilder();

    public static void main(String[] args) throws Exception {
        int t = 1;
        // t = in.nextInt();
        while (t-- > 0) {
            solve();
        }
        System.out.print(out);
    }

    static void solve() throws Exception {
        // Write your solution here
        
    }

    static final class FastScanner {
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
            }
            long val = 0;
            while (c > ' ') {
                val = val * 10 + (c - '0');
                c = readByte();
            }
            return val * sign;
        }
    }
}
`,
  },
  {
    id: 'java-buffered-reader',
    name: 'BufferedReader + StringTokenizer',
    lang: 'java',
    isBuiltin: true,
    code: `import java.io.*;
import java.util.*;

public class Main {
    public static void main(String[] args) throws IOException {
        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
        PrintWriter out = new PrintWriter(new BufferedWriter(new OutputStreamWriter(System.out)));

        // StringTokenizer st = new StringTokenizer(br.readLine());
        // int t = Integer.parseInt(st.nextToken());
        int t = 1;
        while (t-- > 0) {
            // Write your solution here
        }

        out.flush();
    }
}
`,
  },
  // C++ templates
  {
    id: 'cpp-cp-fast',
    name: 'Competitive (Fast I/O)',
    lang: 'cpp',
    isBuiltin: true,
    code: `#include <bits/stdc++.h>
using namespace std;

using ll = long long;
using ld = long double;
using pii = pair<int, int>;
using pll = pair<ll, ll>;

void solve() {
    // Write your solution here
    
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int t = 1;
    // cin >> t;
    while (t--) {
        solve();
    }
    return 0;
}
`,
  },
  {
    id: 'cpp-minimal',
    name: 'Minimal',
    lang: 'cpp',
    isBuiltin: true,
    code: `#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    // Write your solution here

    return 0;
}
`,
  },
  {
    id: 'cpp-debug',
    name: 'With Debug Macros',
    lang: 'cpp',
    isBuiltin: true,
    code: `#include <bits/stdc++.h>
using namespace std;

#define all(x) begin(x), end(x)
#define sz(x) (int)(x).size()
using ll = long long;

#ifdef LOCAL
#define dbg(x) cerr << #x << " = " << (x) << "\\n"
#else
#define dbg(x) ((void)0)
#endif

void solve() {
    
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int t = 1;
    // cin >> t;
    while (t--) solve();
    return 0;
}
`,
  },
  // Python templates (simple standard I/O default)
  {
    id: 'py-standard',
    name: 'Standard (input / print)',
    lang: 'python',
    isBuiltin: true,
    code: `import sys
input = sys.stdin.readline


def solve():
    # Write your solution here
    pass


if __name__ == "__main__":
    solve()
`,
  },
  {
    id: 'py-fast-io',
    name: 'Fast I/O (sys.stdin.buffer)',
    lang: 'python',
    isBuiltin: true,
    code: `import sys


def solve() -> None:
    data = sys.stdin.buffer.read().split()
    if not data:
        return
    it = iter(data)
    # t = int(next(it))
    # Write your solution here
    out = []
    sys.stdout.write("\\n".join(out))


if __name__ == "__main__":
    solve()
`,
  },
  // JavaScript templates
  {
    id: 'js-fast-fs',
    name: 'Fast Buffer (fs.readFileSync)',
    lang: 'javascript',
    isBuiltin: true,
    code: `'use strict';
const fs = require('fs');

function solve(input) {
  const tokens = input.trim().split(/\\s+/);
  let idx = 0;
  const next = () => tokens[idx++];
  const nextInt = () => Number(next());

  // Write your solution here
  const out = [];
  void nextInt;
  console.log(out.join('\\n'));
}

solve(fs.readFileSync(0, 'utf8'));
`,
  },
  {
    id: 'js-simple',
    name: 'Line-by-line (clean)',
    lang: 'javascript',
    isBuiltin: true,
    code: `'use strict';
const fs = require('fs');

const lines = fs.readFileSync(0, 'utf8').trim().split(/\\r?\\n/);
let linePtr = 0;
const readLine = () => lines[linePtr++] ?? '';

function main() {
  // Write your solution here
  void readLine;
}

main();
`,
  },
];

export function getTemplatesForLang(
  lang: SupportedLang,
  customTemplates: CodeTemplate[]
): CodeTemplate[] {
  return [
    ...BUILTIN_TEMPLATES.filter((t) => t.lang === lang),
    ...customTemplates.filter((t) => t.lang === lang),
  ];
}

export function getDefaultTemplate(lang: SupportedLang): CodeTemplate {
  return BUILTIN_TEMPLATES.find((t) => t.lang === lang) ?? BUILTIN_TEMPLATES[0];
}
