import { parentPort, workerData } from "node:worker_threads";
import { Store } from "../server/store.mjs";
const s = new Store(workerData.directory, () => workerData.now),
  shared = new Int32Array(workerData.barrier);
parentPort.postMessage({ ready: true });
Atomics.wait(shared, 0, 0, 5000);
try {
  const b = s.book(
    {
      service: "intro",
      start: workerData.start,
      name: "Race Guest",
      email: "race@example.invalid",
      notes: "Synthetic contention test",
      zone: "UTC",
    },
    workerData.key,
  );
  parentPort.postMessage({ status: 201, id: b.booking.id });
} catch (e) {
  parentPort.postMessage({ status: e.status ?? 500 });
} finally {
  s.close();
}
