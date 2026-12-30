use crate::{VM, output};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct RunResult {
    ok: bool,
    stdout: String,
    stderr: String,
    debug: String,
}

#[wasm_bindgen]
impl RunResult {
    #[wasm_bindgen(getter)]
    pub fn ok(&self) -> bool {
        self.ok
    }

    #[wasm_bindgen(getter)]
    pub fn stdout(&self) -> String {
        self.stdout.clone()
    }

    #[wasm_bindgen(getter)]
    pub fn stderr(&self) -> String {
        self.stderr.clone()
    }

    #[wasm_bindgen(getter)]
    pub fn debug(&self) -> String {
        self.debug.clone()
    }
}

/// Compiles and runs an Arc program in a fresh VM, returning captured output.
/// With `debug`, that includes the bytecode and a trace of every instruction.
#[wasm_bindgen]
pub fn run(source: &str, debug: bool) -> RunResult {
    output::start_capture(debug);
    let mut vm = VM::new();
    let ok = vm.interpret(source).is_ok();
    let captured = output::take_capture();
    RunResult {
        ok,
        stdout: captured.out,
        stderr: captured.err,
        debug: captured.debug,
    }
}
