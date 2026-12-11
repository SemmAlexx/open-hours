import { spawn } from "node:child_process";
import net from "node:net";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
const testing = process.argv.includes("--test");
await mkdir(".artifacts", { recursive: true, mode: 0o700 });
const directory = resolve(
  testing ? await mkdtemp(".artifacts/e2e-") : ".artifacts/runtime",
);
await mkdir(directory, { recursive: true, mode: 0o700 });
for (const port of [8801, 8802, 1026])
  await new Promise((ok, no) => {
    const s = net.createServer();
    s.once("error", () =>
      no(
        Error(
          "A required local port is occupied; existing services are not changed.",
        ),
      ),
    );
    s.listen(port, "127.0.0.1", () => s.close(ok));
  });
if (testing)
  await writeFile(".artifacts/last-test-workspace.txt", directory, {
    mode: 0o600,
  });
const env = {
  ...process.env,
  SLOTHARBOR_WORKSPACE: directory,
  ...(testing ? { SLOTHARBOR_DEMO_TIME: "2027-03-01T12:00:00Z" } : {}),
};
const children = [];
let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  for (const c of [...children].reverse())
    if (c.exitCode === null) c.kill("SIGTERM");
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
const inbox = spawn(process.execPath, ["server/inbox.mjs"], {
  env,
  stdio: "inherit",
});
children.push(inbox);
await new Promise((ok, no) => {
  let n = 0;
  const retry = () => {
    if (inbox.exitCode !== null) {
      no(Error("The owned local inbox exited."));
      return;
    }
    const c = net.connect(8802, "127.0.0.1", () => {
      c.end();
      ok();
    });
    c.once("error", () => {
      if (n++ > 100) no(Error("Local inbox did not start."));
      else setTimeout(retry, 50);
    });
  };
  retry();
});
const app = spawn(process.execPath, ["server/index.mjs"], {
  env,
  stdio: "inherit",
});
children.push(app);
for (const c of children)
  c.on("exit", () => {
    stop();
    if (children.every((c) => c.exitCode !== null))
      process.exit(children.some((c) => c.exitCode !== 0) ? 1 : 0);
  });
