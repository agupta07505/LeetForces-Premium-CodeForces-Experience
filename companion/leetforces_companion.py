#!/usr/bin/env python3
"""
LeetForces Local Companion Runner & PC Workspace Sync Server
-------------------------------------------------------------
Zero-dependency Python 3 server that lets the LeetForces browser extension:
  1. Compile & run Java, C++, Python, and JavaScript locally with real timing
     (wall-clock ms) and peak RSS memory usage (KB/MB via os.wait4).
  2. Read/write problem files directly to a chosen folder on your PC in real time
     without repeated browser permission prompts.

Usage:
  python3 companion/leetforces_companion.py
  python3 companion/leetforces_companion.py --port 27123 --workspace ~/LeetForces
"""

from __future__ import annotations

import argparse
import json
import os
import platform
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

VERSION = "1.0.0"
IS_POSIX = os.name == "posix"
IS_DARWIN = platform.system() == "Darwin"


def detect_tool(cmd_candidates: List[str], version_args: List[str]) -> Tuple[Optional[str], str]:
    for name in cmd_candidates:
        path = shutil.which(name)
        if not path:
            continue
        try:
            proc = subprocess.run(
                [path, *version_args],
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                timeout=4,
            )
            first_line = (proc.stdout or "").strip().splitlines()[0] if proc.stdout else path
            return path, first_line[:120]
        except Exception:
            return path, path
    return None, ""


def probe_compilers() -> Dict[str, Dict[str, Any]]:
    gpp_path, gpp_ver = detect_tool(["g++", "clang++"], ["--version"])
    javac_path, javac_ver = detect_tool(["javac"], ["-version"])
    java_path, java_ver = detect_tool(["java"], ["-version"])
    py_path, py_ver = detect_tool(["python3", "python"], ["--version"])
    node_path, node_ver = detect_tool(["node"], ["--version"])

    # Also inspect ~/.local/node/bin/node if PATH didn't include it
    if not node_path:
        alt = Path.home() / ".local" / "node" / "bin" / "node"
        if alt.exists():
            node_path = str(alt)
            try:
                out = subprocess.run([node_path, "--version"], capture_output=True, text=True, timeout=3)
                node_ver = (out.stdout or "").strip()
            except Exception:
                node_ver = node_path

    java_ok = bool(javac_path and java_path)
    return {
        "java": {
            "available": java_ok,
            "version": javac_ver or java_ver if java_ok else "",
            "javac": javac_path,
            "java": java_path,
        },
        "cpp": {
            "available": bool(gpp_path),
            "version": gpp_ver if gpp_path else "",
            "path": gpp_path,
        },
        "python": {
            "available": bool(py_path),
            "version": py_ver if py_path else "",
            "path": py_path,
        },
        "javascript": {
            "available": bool(node_path),
            "version": node_ver if node_path else "",
            "path": node_path,
        },
    }


def pick_cpp_std(gpp_ver: str) -> str:
    m = re.search(r"(\d+)\.\d+", gpp_ver)
    if m:
        major = int(m.group(1))
        if major >= 13:
            return "-std=c++23"
        if major >= 11:
            return "-std=c++20"
        if major >= 8:
            return "-std=c++17"
    return "-std=c++17"


def run_single_process(
    cmd: List[str],
    cwd: str,
    stdin_data: str,
    time_limit_ms: int,
    memory_limit_mb: int,
    is_java: bool = False,
) -> Dict[str, Any]:
    timeout_sec = max(0.5, min(time_limit_ms / 1000.0, 15.0))
    # Give Java a modest extra overhead allowance for JVM RSS
    rss_limit_kb = (memory_limit_mb + (192 if is_java else 32)) * 1024

    start = time.perf_counter()
    try:
        with tempfile.TemporaryFile("w+b") as out_f, tempfile.TemporaryFile("w+b") as err_f:
            popen_kwargs: Dict[str, Any] = {
                "cwd": cwd,
                "stdin": subprocess.PIPE,
                "stdout": out_f,
                "stderr": err_f,
            }
            if IS_POSIX:
                popen_kwargs["start_new_session"] = True

            proc = subprocess.Popen(cmd, **popen_kwargs)

            # Write stdin asynchronously in case input is larger than pipe buffer
            stdin_bytes = stdin_data.encode("utf-8", errors="replace")

            def feed_stdin() -> None:
                try:
                    assert proc.stdin is not None
                    proc.stdin.write(stdin_bytes)
                    proc.stdin.close()
                except Exception:
                    pass

            writer = threading.Thread(target=feed_stdin, daemon=True)
            writer.start()

            memory_kb: Optional[int] = None
            exit_code: Optional[int] = None
            timed_out = False

            if IS_POSIX and hasattr(os, "wait4"):
                deadline = start + timeout_sec
                proc_hwm_kb: Optional[int] = None
                status_path = f"/proc/{proc.pid}/status"
                while True:
                    if os.path.exists(status_path):
                        try:
                            with open(status_path, "r", encoding="utf-8") as sf:
                                for line in sf:
                                    if line.startswith("VmHWM:"):
                                        val = int(line.split()[1])
                                        if proc_hwm_kb is None or val > proc_hwm_kb:
                                            proc_hwm_kb = val
                                        break
                        except OSError:
                            pass
                    pid, status, rusage = os.wait4(proc.pid, os.WNOHANG)
                    if pid != 0:
                        elapsed_ms = (time.perf_counter() - start) * 1000.0
                        exit_code = os.waitstatus_to_exitcode(status)
                        # Sync subprocess internal state so it doesn't complain
                        proc.returncode = exit_code
                        rss_raw = rusage.ru_maxrss
                        wait4_kb = int(rss_raw / 1024) if IS_DARWIN else int(rss_raw)
                        memory_kb = proc_hwm_kb if (proc_hwm_kb is not None and proc_hwm_kb > 0) else wait4_kb
                        break
                    if time.perf_counter() >= deadline:
                        timed_out = True
                        try:
                            os.killpg(proc.pid, signal.SIGKILL)
                        except ProcessLookupError:
                            pass
                        try:
                            _, _, rusage = os.wait4(proc.pid, 0)
                            rss_raw = rusage.ru_maxrss
                            wait4_kb = int(rss_raw / 1024) if IS_DARWIN else int(rss_raw)
                            memory_kb = proc_hwm_kb if (proc_hwm_kb is not None and proc_hwm_kb > 0) else wait4_kb
                        except ChildProcessError:
                            pass
                        proc.returncode = -9
                        elapsed_ms = timeout_sec * 1000.0
                        break
                    time.sleep(0.005)
            else:
                try:
                    proc.wait(timeout=timeout_sec)
                    elapsed_ms = (time.perf_counter() - start) * 1000.0
                    exit_code = proc.returncode
                except subprocess.TimeoutExpired:
                    timed_out = True
                    proc.kill()
                    proc.wait()
                    elapsed_ms = timeout_sec * 1000.0
                    exit_code = -9

            writer.join(timeout=0.5)
            out_f.seek(0)
            err_f.seek(0)
            max_bytes = 512 * 1024
            stdout_bytes = out_f.read(max_bytes)
            stderr_bytes = err_f.read(max_bytes)
            stdout_str = stdout_bytes.decode("utf-8", errors="replace")
            stderr_str = stderr_bytes.decode("utf-8", errors="replace")

            if timed_out:
                return {
                    "stdout": stdout_str,
                    "stderr": stderr_str or f"Time limit exceeded ({time_limit_ms} ms)",
                    "exitCode": exit_code,
                    "timeMs": round(elapsed_ms, 1),
                    "memoryKb": memory_kb,
                    "verdictHint": "TLE",
                }
            if memory_kb is not None and memory_kb > rss_limit_kb:
                return {
                    "stdout": stdout_str,
                    "stderr": stderr_str or f"Memory limit exceeded (~{memory_kb / 1024:.1f} MB)",
                    "exitCode": exit_code,
                    "timeMs": round(elapsed_ms, 1),
                    "memoryKb": memory_kb,
                    "verdictHint": "MLE",
                }
            if exit_code != 0:
                return {
                    "stdout": stdout_str,
                    "stderr": stderr_str or f"Exited with status {exit_code}",
                    "exitCode": exit_code,
                    "timeMs": round(elapsed_ms, 1),
                    "memoryKb": memory_kb,
                    "verdictHint": "RE",
                }
            return {
                "stdout": stdout_str,
                "stderr": stderr_str,
                "exitCode": 0,
                "timeMs": round(elapsed_ms, 1),
                "memoryKb": memory_kb,
                "verdictHint": "OK",
            }
    except Exception as exc:
        return {
            "stdout": "",
            "stderr": str(exc),
            "exitCode": 1,
            "timeMs": None,
            "memoryKb": None,
            "verdictHint": "RE",
        }


def execute_batch(payload: Dict[str, Any], compilers: Dict[str, Dict[str, Any]]) -> Dict[str, Any]:
    lang = str(payload.get("lang", ""))
    code = str(payload.get("code", ""))
    time_limit_ms = int(payload.get("timeLimitMs", 2000))
    memory_limit_mb = int(payload.get("memoryLimitMb", 256))
    testcases = payload.get("testcases", [])

    if lang not in compilers or not compilers[lang]["available"]:
        return {
            "compileError": f"Compiler/runtime for '{lang}' is not installed on this machine.",
            "results": [],
        }

    with tempfile.TemporaryDirectory(prefix="leetforces_") as tmp:
        run_cmd: List[str]
        is_java = False

        if lang == "cpp":
            src = os.path.join(tmp, "solution.cpp")
            exe = os.path.join(tmp, "solution.exe" if os.name == "nt" else "solution")
            with open(src, "w", encoding="utf-8") as f:
                f.write(code)
            std_flag = pick_cpp_std(compilers["cpp"]["version"])
            comp = subprocess.run(
                [compilers["cpp"]["path"], std_flag, "-O2", "-pipe", "-DLOCAL", src, "-o", exe],
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                timeout=20,
            )
            if comp.returncode != 0:
                return {"compileError": comp.stdout.strip() or "C++ compilation failed.", "results": []}
            run_cmd = [exe]

        elif lang == "java":
            is_java = True
            # Detect public class name; default Main.java
            m = re.search(r"\bpublic\s+class\s+([A-Za-z_][A-Za-z0-9_]*)", code)
            main_class = m.group(1) if m else "Main"
            src = os.path.join(tmp, f"{main_class}.java")
            with open(src, "w", encoding="utf-8") as f:
                f.write(code)
            comp = subprocess.run(
                [compilers["java"]["javac"], "-encoding", "UTF-8", src],
                cwd=tmp,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                timeout=25,
            )
            if comp.returncode != 0:
                return {"compileError": comp.stdout.strip() or "Java compilation failed.", "results": []}
            heap_mb = max(64, min(memory_limit_mb, 1024))
            run_cmd = [
                compilers["java"]["java"],
                f"-Xmx{heap_mb}m",
                "-Xss64m",
                "-Dfile.encoding=UTF-8",
                "-cp",
                tmp,
                main_class,
            ]

        elif lang == "python":
            src = os.path.join(tmp, "solution.py")
            with open(src, "w", encoding="utf-8") as f:
                f.write(code)
            run_cmd = [compilers["python"]["path"], src]

        elif lang == "javascript":
            src = os.path.join(tmp, "solution.js")
            with open(src, "w", encoding="utf-8") as f:
                f.write(code)
            run_cmd = [compilers["javascript"]["path"], src]

        else:
            return {"compileError": f"Unsupported language: {lang}", "results": []}

        results = []
        for tc in testcases:
            tc_id = str(tc.get("id", ""))
            tc_input = str(tc.get("input", ""))
            res = run_single_process(
                run_cmd,
                cwd=tmp,
                stdin_data=tc_input,
                time_limit_ms=time_limit_ms,
                memory_limit_mb=memory_limit_mb,
                is_java=is_java,
            )
            res["id"] = tc_id
            results.append(res)

        return {"compileError": "", "results": results}


def safe_resolve_inside(root: Path, rel: str) -> Path:
    if not rel or os.path.isabs(rel) or ".." in Path(rel).parts:
        raise ValueError("Invalid relative path")
    target = (root / rel).resolve()
    root_resolved = root.resolve()
    if target != root_resolved and root_resolved not in target.parents:
        raise ValueError("Path escapes workspace root")
    return target


class CompanionHandler(BaseHTTPRequestHandler):
    server_version = f"LeetForcesCompanion/{VERSION}"
    compilers: Dict[str, Dict[str, Any]] = {}
    workspace_root: Path = Path.home() / "LeetForces"
    auth_token: Optional[str] = None

    def log_message(self, format: str, *args: Any) -> None:
        sys.stderr.write(f"[LeetForces] {format % args}\n")

    def _cors_origin(self) -> Optional[str]:
        origin = self.headers.get("Origin", "")
        if (
            origin.startswith("chrome-extension://")
            or origin.startswith("moz-extension://")
            or origin.startswith("http://127.0.0.1")
            or origin.startswith("http://localhost")
        ):
            return origin
        return None

    def _send_json(self, status: int, body: Dict[str, Any]) -> None:
        raw = json.dumps(body).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        origin = self._cors_origin()
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-LeetForces-Token")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.end_headers()
        self.wfile.write(raw)

    def _check_auth(self) -> bool:
        if not self.auth_token:
            return True
        provided = self.headers.get("X-LeetForces-Token", "")
        if provided != self.auth_token:
            self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Invalid X-LeetForces-Token"})
            return False
        return True

    def do_OPTIONS(self) -> None:
        self.send_response(HTTPStatus.NO_CONTENT)
        origin = self._cors_origin()
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-LeetForces-Token")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.end_headers()

    def _read_json(self) -> Dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0"))
        if length > 20 * 1024 * 1024:
            raise ValueError("Payload too large")
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_GET(self) -> None:
        if self.path.startswith("/health"):
            self._send_json(
                HTTPStatus.OK,
                {
                    "ok": True,
                    "version": VERSION,
                    "workspacePath": str(self.workspace_root),
                    "compilers": {
                        k: {"available": v["available"], "version": v["version"]}
                        for k, v in self.compilers.items()
                    },
                },
            )
            return
        if self.path.startswith("/workspace/list"):
            if not self._check_auth():
                return
            self.workspace_root.mkdir(parents=True, exist_ok=True)
            entries = sorted(p.name for p in self.workspace_root.iterdir() if p.is_dir())
            self._send_json(HTTPStatus.OK, {"workspacePath": str(self.workspace_root), "folders": entries})
            return
        self._send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})

    def do_POST(self) -> None:
        if not self._check_auth():
            return
        try:
            payload = self._read_json()
        except Exception as exc:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
            return

        if self.path == "/run":
            try:
                result = execute_batch(payload, self.compilers)
                self._send_json(HTTPStatus.OK, result)
            except subprocess.TimeoutExpired:
                self._send_json(HTTPStatus.OK, {"compileError": "Compilation timed out.", "results": []})
            except Exception as exc:
                self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": str(exc)})
            return

        if self.path == "/workspace/write":
            try:
                folder = str(payload.get("folder", "")).strip()
                files = payload.get("files", {})
                index_json = payload.get("indexJson")

                if not isinstance(files, dict):
                    raise ValueError("'files' must be an object")

                self.workspace_root.mkdir(parents=True, exist_ok=True)
                target_dir = safe_resolve_inside(self.workspace_root, folder)
                target_dir.mkdir(parents=True, exist_ok=True)

                for name, content in files.items():
                    file_path = safe_resolve_inside(target_dir, str(name))
                    file_path.parent.mkdir(parents=True, exist_ok=True)
                    file_path.write_text(str(content), encoding="utf-8")

                if index_json is not None:
                    (self.workspace_root / "index.json").write_text(str(index_json), encoding="utf-8")

                self._send_json(
                    HTTPStatus.OK,
                    {"ok": True, "workspacePath": str(self.workspace_root), "folder": str(target_dir)},
                )
            except Exception as exc:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
            return

        self._send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})


def main() -> None:
    parser = argparse.ArgumentParser(description="LeetForces Local Companion Runner")
    parser.add_argument("--port", type=int, default=27123, help="Local port (default: 27123)")
    parser.add_argument(
        "--workspace",
        type=str,
        default=str(Path.home() / "LeetForces"),
        help="Folder on your PC to sync problem files in real time (default: ~/LeetForces)",
    )
    parser.add_argument("--token", type=str, default=None, help="Optional auth token (X-LeetForces-Token)")
    args = parser.parse_args()

    compilers = probe_compilers()
    workspace = Path(args.workspace).expanduser().resolve()
    workspace.mkdir(parents=True, exist_ok=True)

    CompanionHandler.compilers = compilers
    CompanionHandler.workspace_root = workspace
    CompanionHandler.auth_token = args.token

    server = ThreadingHTTPServer(("127.0.0.1", args.port), CompanionHandler)
    print(f"LeetForces Companion v{VERSION} listening on http://127.0.0.1:{args.port}")
    print(f"Workspace folder: {workspace}")
    print("Detected compilers/runtimes:")
    for lang, info in compilers.items():
        status = f"OK ({info['version']})" if info["available"] else "NOT FOUND"
        print(f"  - {lang:<10} : {status}")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping LeetForces Companion.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
