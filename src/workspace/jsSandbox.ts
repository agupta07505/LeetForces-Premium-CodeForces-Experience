interface SandboxReq {
  reqId: string;
  code: string;
  input: string;
}

window.addEventListener('message', (ev: MessageEvent<SandboxReq>) => {
  const data = ev.data;
  if (!data || !data.reqId || typeof data.code !== 'string') return;

  const stdoutChunks: string[] = [];
  const stderrChunks: string[] = [];
  const input = String(data.input ?? '');
  const inputLines = input.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  let lineIdx = 0;

  const mockConsole = {
    log: (...args: unknown[]) => {
      stdoutChunks.push(
        args
          .map((a) => (typeof a === 'string' ? a : JSON.stringify(a) ?? String(a)))
          .join(' ') + '\n'
      );
    },
    error: (...args: unknown[]) => {
      stderrChunks.push(args.map(String).join(' ') + '\n');
    },
    warn: (...args: unknown[]) => {
      stderrChunks.push(args.map(String).join(' ') + '\n');
    },
  };

  const mockProcess = {
    stdin: { fd: 0, readFileSync: () => input },
    stdout: {
      write: (chunk: unknown) => {
        stdoutChunks.push(String(chunk));
        return true;
      },
    },
    stderr: {
      write: (chunk: unknown) => {
        stderrChunks.push(String(chunk));
        return true;
      },
    },
    exit: (c?: number) => {
      throw new Error(`__LF_EXIT__:${c ?? 0}`);
    },
  };

  const mockFs = {
    readFileSync: (fdOrPath: unknown) => {
      if (fdOrPath === 0 || fdOrPath === '/dev/stdin') return input;
      throw new Error(`File access "${String(fdOrPath)}" is not allowed in browser JS sandbox.`);
    },
  };

  const mockRequire = (mod: string) => {
    if (mod === 'fs' || mod === 'node:fs') return mockFs;
    if (mod === 'process' || mod === 'node:process') return mockProcess;
    throw new Error(
      `Module "${mod}" is not available in browser JS sandbox. Start Local Companion for full Node.js.`
    );
  };

  const readline = () => inputLines[lineIdx++] ?? '';
  const print = (...args: unknown[]) => mockConsole.log(...args);

  const memPerf = performance as Performance & { memory?: { usedJSHeapSize: number } };
  const startMem = memPerf.memory?.usedJSHeapSize ?? null;
  const startTime = performance.now();

  let verdictHint: 'OK' | 'RE' = 'OK';
  try {
    const fn = new Function('require', 'console', 'process', 'readline', 'print', data.code);
    fn(mockRequire, mockConsole, mockProcess, readline, print);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!msg.startsWith('__LF_EXIT__:0')) {
      verdictHint = 'RE';
      stderrChunks.push(err instanceof Error ? err.stack || err.message : String(err));
    }
  }

  const timeMs = Math.round((performance.now() - startTime) * 10) / 10;
  const endMem = memPerf.memory?.usedJSHeapSize ?? null;
  const memoryKb =
    startMem != null && endMem != null ? Math.max(0, Math.round((endMem - startMem) / 1024)) : null;

  (ev.source as Window | null)?.postMessage(
    {
      reqId: data.reqId,
      stdout: stdoutChunks.join(''),
      stderr: stderrChunks.join('').trim(),
      timeMs,
      memoryKb,
      verdictHint,
    },
    '*'
  );
});

// Signal readiness to parent frame
window.parent?.postMessage({ lfSandboxReady: true }, '*');
