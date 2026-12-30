// Runs Arc programs through the built WebAssembly. Used in CI: node smoke-test.mjs
import assert from "node:assert";
import { copyFileSync, readFileSync, rmSync } from "node:fs";

const pkg = new URL("./web/pkg/", import.meta.url);
const copy = new URL("arc.mjs", pkg); // Node needs the .mjs ending to treat it as a module
copyFileSync(new URL("arc.js", pkg), copy);
const { initSync, run } = await import(copy);
rmSync(copy);
initSync({ module: readFileSync(new URL("arc_bg.wasm", pkg)) });

const plain = run('print("hello");', false);
assert.deepEqual([plain.ok, plain.stdout, plain.stderr, plain.debug], [true, "hello\n", "", ""]);

const traced = run("print(1 + 2);", true);
assert.equal(traced.stdout, "3\n");
assert.match(traced.debug, /== BEGIN <script> ==[\s\S]*OP_ADD[\s\S]*\[ Number\(1\) \]\[ Number\(2\) \]/);

const failed = run("print(1 + true);", false);
assert.equal(failed.ok, false);
assert.match(failed.stderr, /Operands must be/);

const long = run("for (var i = 0; i < 20000; i = i + 1) {}", true);
assert.ok(long.ok && long.debug.length < 201_000 && long.debug.endsWith("not shown\n"));

console.log("ok");
