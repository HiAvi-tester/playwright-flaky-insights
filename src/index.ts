// Placeholder entry point. It only proves the toolchain (tsx + strict TS + ESM) works.
// It will be replaced by the real CLI in M9.

const TOOL_NAME = "playwright-flaky-insights";

function main(): void {
  console.log(`${TOOL_NAME}: toolchain OK (Node ${process.version})`);
}

main();
