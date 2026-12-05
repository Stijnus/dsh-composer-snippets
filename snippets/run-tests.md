---
title: Run tests and summarize failures
description: Run the project test suite and report failures with likely causes
trigger: tests
kind: command
tags: [testing, quality]
aliases: [test]
order: 10
---
Run the project's test suite and summarize the failures.

- Detect the test command from the repository (package.json scripts, Makefile, or project docs). If the repository defines a dedicated test command such as a `tests` script, use it; otherwise use the standard non-interactive test command.
- Run the full suite once. Do not stop at the first failure unless the runner aborts.
- If everything passes, say "All tests pass", and report the command and elapsed time.
- If tests fail, group the failures by test file, then for each failure give the test name, the exact assertion or error, and the most likely cause with the responsible file and line.
- End with one verdict line: PASS, FAIL with the failing-test count, or UNABLE TO RUN with the reason.
- Report only: do not modify code or tests in this pass.
