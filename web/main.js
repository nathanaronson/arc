const EXAMPLES = {
    Hello: `var greeting = "hello" + ", " + "world";
print(greeting);
print(type_of(greeting));
`,
    Fibonacci: `fun fib(n) {
    if (n < 2) return n;
    return fib(n - 1) + fib(n - 2);
}

var start = clock();
print(fib(20));
print("elapsed milliseconds:");
print(clock() - start);
`,
    Loops: `for (var i = 1; i <= 5; i = i + 1) {
    print(i * i);
}

var countdown = 3;
while (countdown > 0) {
    print(countdown);
    countdown = countdown - 1;
}
print("liftoff");
`,
    Functions: `// Functions are values, so they can be passed around.
fun twice(action, value) {
    return action(action(value));
}

fun double(n) {
    return n * 2;
}

print(twice(double, 5));

// Blocks have their own scope.
var place = "outside";
{
    var place = "inside";
    print(place);
}
print(place);
`,
    Errors: `// Errors say what went wrong and on which line.
print("before the error");
print(1 + true);
`,
};

const $ = (id) => document.getElementById(id);
const sourceEl = $("source");
const gutterEl = $("gutter");
const colorsEl = $("colors");
const runEl = $("run");
const examplesEl = $("examples");
const stdoutEl = $("stdout");
const stderrEl = $("stderr");
const traceEl = $("trace");
const debugEl = $("debug");
const statusEl = $("status");
const themeEl = $("theme");

/* ---- editor ---- */

const TOKENS =
    /(\/\/[^\n]*)|("[^"]*"?)|\b(and|class|else|false|for|fun|if|nil|or|return|super|this|true|var|while)\b|\b(print|clock|type_of)\b|\b(\d+(?:\.\d+)?)\b/g;
const CLASSES = ["com", "str", "kw", "fn", "num"];

function refresh() {
    const code = sourceEl.value;
    colorsEl.textContent = "";
    let at = 0;
    for (const match of code.matchAll(TOKENS)) {
        const span = document.createElement("span");
        span.className = CLASSES[match.slice(1).findIndex((group) => group !== undefined)];
        span.textContent = match[0];
        colorsEl.append(code.slice(at, match.index), span);
        at = match.index + match[0].length;
    }
    // the last newline keeps the colored copy as tall as the text being typed
    colorsEl.append(code.slice(at) + "\n");
    gutterEl.textContent = code.split("\n").map((_, i) => i + 1).join("\n") + "\n";
    followScroll();
}

function followScroll() {
    gutterEl.scrollTop = colorsEl.scrollTop = sourceEl.scrollTop;
    colorsEl.scrollLeft = sourceEl.scrollLeft;
}

function setStatus(text, bad = false) {
    statusEl.textContent = text;
    statusEl.classList.toggle("bad", bad);
}

function clearOutput() {
    stdoutEl.textContent = "";
    stderrEl.textContent = "";
    traceEl.hidden = true;
}

function openExample(name) {
    if (running) stop();
    sourceEl.value = EXAMPLES[name];
    sourceEl.scrollTo(0, 0);
    for (const button of examplesEl.children) {
        button.setAttribute("aria-pressed", button.textContent === name);
    }
    clearOutput();
    if (!runEl.disabled) setStatus("Output");
    refresh();
}

sourceEl.addEventListener("input", refresh);
sourceEl.addEventListener("scroll", followScroll);

// Tab indents; Escape then Tab leaves the editor, so the keyboard is never trapped
let leaving = false;
sourceEl.addEventListener("keydown", (event) => {
    if (event.key === "Tab" && !event.shiftKey && !leaving) {
        event.preventDefault();
        sourceEl.setRangeText("    ", sourceEl.selectionStart, sourceEl.selectionEnd, "end");
        refresh();
    }
    leaving = event.key === "Escape";
});

/* ---- theme ---- */

const SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/></svg>';
const systemDark = matchMedia("(prefers-color-scheme: dark)");
const isDark = () => (document.documentElement.dataset.theme || (systemDark.matches ? "dark" : "light")) === "dark";

function showTheme() {
    themeEl.innerHTML = isDark() ? SUN : MOON;
    themeEl.setAttribute("aria-label", isDark() ? "Switch to light mode" : "Switch to dark mode");
}

themeEl.addEventListener("click", () => {
    const next = isDark() ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
        localStorage.setItem("theme", next);
    } catch {}
    showTheme();
});
systemDark.addEventListener("change", showTheme);

/* ---- running programs ---- */

let worker = null;
let running = false;
let debugging = false;
let startedAt = 0;

function spawnWorker() {
    runEl.disabled = true;
    worker = new Worker("worker.js", { type: "module" });
    worker.addEventListener("error", () => {
        running = false;
        runEl.disabled = true;
        setStatus("Arc couldn't load. Refresh the page to try again.", true);
    });
    worker.addEventListener("message", (event) => {
        const message = event.data;
        if (message.type === "ready") {
            runEl.disabled = false;
            if (statusEl.textContent === "Loading") setStatus("Output");
            return;
        }
        if (message.type === "failed") {
            showRunning(false);
            runEl.disabled = true;
            setStatus("Arc couldn't load. Refresh the page to try again.", true);
            return;
        }
        showRunning(false);
        const elapsed = Math.max(1, Math.round(performance.now() - startedAt));
        stdoutEl.textContent = message.stdout;
        stderrEl.textContent = message.stderr;
        traceEl.textContent = message.debug;
        traceEl.hidden = !message.debug;
        setStatus(message.ok ? `Finished in ${elapsed} ms` : "Error", !message.ok);
    });
}

function showRunning(on) {
    running = on;
    runEl.textContent = on ? "Stop" : "Run";
    runEl.classList.toggle("stop", on);
}

function stop() {
    worker.terminate();
    showRunning(false);
    setStatus("Stopped");
    spawnWorker();
}

function runProgram() {
    if (running) return stop();
    showRunning(true);
    setStatus("Running");
    clearOutput();
    startedAt = performance.now();
    worker.postMessage({ source: sourceEl.value, debug: debugging });
}

// Debug also shows the bytecode and every step the virtual machine takes
debugEl.addEventListener("click", () => {
    debugging = !debugging;
    debugEl.setAttribute("aria-pressed", debugging);
    if (!debugging) traceEl.hidden = true;
    else if (!running && !runEl.disabled) runProgram();
});

runEl.title = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ Return" : "Ctrl + Enter";
runEl.addEventListener("click", runProgram);
document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && !runEl.disabled) {
        event.preventDefault();
        runProgram();
    }
});

/* ---- start ---- */

for (const name of Object.keys(EXAMPLES)) {
    const button = document.createElement("button");
    button.textContent = name;
    button.addEventListener("click", () => openExample(name));
    examplesEl.append(button);
}
showTheme();
spawnWorker();
openExample("Hello");
