import init, { run } from "./pkg/arc.js";

const ready = init().then(
    () => postMessage({ type: "ready" }),
    () => postMessage({ type: "failed" }),
);

onmessage = async (event) => {
    await ready;
    const result = run(event.data.source, event.data.debug);
    postMessage({
        type: "result",
        ok: result.ok,
        stdout: result.stdout,
        stderr: result.stderr,
        debug: result.debug,
    });
};
