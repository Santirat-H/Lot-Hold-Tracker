import { spawn } from "node:child_process";

const isWin = process.platform === "win32";

const processes = [
  { name: "server", color: "\x1b[36m", args: ["--prefix", "server", "run", "dev"] },
  { name: "client", color: "\x1b[35m", args: ["--prefix", "client", "run", "dev"] },
];

const RESET = "\x1b[0m";
const children = [];
let shuttingDown = false;

function prefixStream(stream, prefix, target) {
  let buffer = "";
  stream.on("data", (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      target.write(`${prefix} ${line}\n`);
    }
  });
  stream.on("end", () => {
    if (buffer) target.write(`${prefix} ${buffer}\n`);
  });
}

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;

  for (const child of children) {
    if (!child.pid) continue;
    try {
      if (isWin) {
        spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"], {
          stdio: "ignore",
        });
      } else {
        child.kill("SIGTERM");
      }
    } catch {
      // ignore
    }
  }

  setTimeout(() => process.exit(exitCode), 300);
}

console.log("\nStarting Hold Lot Tracker (dev mode)...");
console.log("  Backend API : http://localhost:3456");
console.log("  Frontend UI : http://localhost:5173\n");

for (const proc of processes) {
  const child = spawn(isWin ? "npm.cmd" : "npm", proc.args, {
    stdio: ["ignore", "pipe", "pipe"],
    shell: isWin,
  });

  const label = `${proc.color}[${proc.name}]${RESET}`;
  prefixStream(child.stdout, label, process.stdout);
  prefixStream(child.stderr, label, process.stderr);

  child.on("exit", (code) => {
    if (!shuttingDown && code && code !== 0) {
      console.error(`${label} exited with code ${code}`);
      shutdown(code);
    }
  });

  children.push(child);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
