//! Routes interpreter output either to the process's stdout/stderr (default)
//! or into a thread-local capture buffer (used by the wasm playground).
//!
//! Debug output (bytecode listings and the execution trace) is on in native
//! debug builds. The playground turns it on when the reader asks for it.

use std::cell::{Cell, RefCell};

/// Everything a captured program wrote.
#[derive(Default)]
pub(crate) struct Captured {
    pub(crate) out: String,
    pub(crate) err: String,
    pub(crate) debug: String,
}

/// Longest debug output kept while capturing: a loop can trace forever.
const DEBUG_MAX: usize = 200_000;

thread_local! {
    static CAPTURE: RefCell<Option<Captured>> = const { RefCell::new(None) };
    static DEBUG: Cell<bool> = const {
        Cell::new(cfg!(all(debug_assertions, not(target_arch = "wasm32"))))
    };
}

#[cfg(any(test, target_arch = "wasm32"))]
pub(crate) fn start_capture(debug: bool) {
    CAPTURE.with(|capture| *capture.borrow_mut() = Some(Captured::default()));
    DEBUG.set(debug);
}

#[cfg(any(test, target_arch = "wasm32"))]
pub(crate) fn take_capture() -> Captured {
    CAPTURE
        .with(|capture| capture.borrow_mut().take())
        .unwrap_or_default()
}

pub(crate) fn out(text: &str) {
    CAPTURE.with(|capture| match capture.borrow_mut().as_mut() {
        Some(captured) => captured.out.push_str(text),
        None => print!("{}", text),
    });
}

pub(crate) fn err(text: &str) {
    CAPTURE.with(|capture| match capture.borrow_mut().as_mut() {
        Some(captured) => captured.err.push_str(text),
        None => eprint!("{}", text),
    });
}

/// Whether debug output is wanted. Always false in native release builds, so
/// they pay nothing for it.
pub(crate) fn debugging() -> bool {
    cfg!(any(debug_assertions, target_arch = "wasm32")) && DEBUG.get()
}

pub(crate) fn debug(text: &str) {
    CAPTURE.with(|capture| match capture.borrow_mut().as_mut() {
        Some(captured) => {
            captured.debug.push_str(text);
            if captured.debug.len() > DEBUG_MAX && text.ends_with('\n') {
                captured.debug.push_str("... the rest is not shown\n");
                DEBUG.set(false);
            }
        }
        None => print!("{}", text),
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::VM;

    #[test]
    fn captures_print_output() {
        start_capture(false);
        let mut vm = VM::new();
        vm.interpret("print(\"hello\");").unwrap();
        let Captured { out, err, debug } = take_capture();
        assert_eq!(out, "hello\n");
        assert_eq!(err, "");
        assert_eq!(debug, "");
    }

    #[test]
    fn captures_runtime_error_output() {
        start_capture(false);
        let mut vm = VM::new();
        assert!(vm.interpret("1 + true;").is_err());
        let err = take_capture().err;
        assert!(err.contains("Operands must be two numbers or two strings."));
    }

    #[test]
    fn captures_compile_error_output() {
        start_capture(false);
        let mut vm = VM::new();
        assert!(vm.interpret("var 1 = 2;").is_err());
        let err = take_capture().err;
        assert!(err.contains("Error"));
    }

    #[test]
    fn captures_debug_output_apart_from_program_output() {
        start_capture(true);
        let mut vm = VM::new();
        vm.interpret("print(1 + 2);").unwrap();
        let Captured { out, debug, .. } = take_capture();
        assert_eq!(out, "3\n");
        assert!(debug.starts_with("== BEGIN <script> =="));
        assert!(debug.contains("OP_ADD"));
        assert!(debug.contains("[ Number(1) ][ Number(2) ]"));
    }

    #[test]
    fn long_debug_output_is_cut_off() {
        start_capture(true);
        let mut vm = VM::new();
        vm.interpret("for (var i = 0; i < 5000; i = i + 1) {} print(\"done\");")
            .unwrap();
        let Captured { out, debug, .. } = take_capture();
        assert_eq!(out, "done\n");
        assert!(debug.len() < DEBUG_MAX + 1_000);
        assert!(debug.ends_with("... the rest is not shown\n"));
    }

    #[test]
    fn jump_targets_are_right_in_long_programs() {
        start_capture(true);
        let mut vm = VM::new();
        let body = "1;".repeat(100);
        vm.interpret(&format!("if (true) {{ {} }}", body)).unwrap();
        assert!(
            take_capture()
                .debug
                .contains("OP_JUMPIFFALSE      1 -> 204")
        );
    }
}
