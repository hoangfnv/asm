import { getActiveProcesses } from "./fetch-source.js";

type CleanupFn = () => Promise<void> | void;

const cleanupHandlers: CleanupFn[] = [];
let isShuttingDown = false;

/**
 * Register a cleanup function to be called on SIGINT/SIGTERM.
 * Returns a function to unregister the handler.
 */
export function registerCleanup(fn: CleanupFn): () => void {
  cleanupHandlers.push(fn);
  return () => {
    const idx = cleanupHandlers.indexOf(fn);
    if (idx >= 0) cleanupHandlers.splice(idx, 1);
  };
}

/**
 * Check if shutdown has been requested (SIGINT/SIGTERM received).
 */
export function isShutdownRequested(): boolean {
  return isShuttingDown;
}

async function handleSignal(signal: string): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;

  process.stderr.write(`\nasm: received ${signal}, cleaning up...\n`);

  // Kill any active child processes
  for (const child of getActiveProcesses()) {
    try {
      child.kill("SIGTERM");
    } catch {
      // Best effort
    }
  }

  // Run registered cleanup handlers in reverse order
  for (const fn of cleanupHandlers.reverse()) {
    try {
      await fn();
    } catch {
      // Best effort cleanup
    }
  }

  // Exit with appropriate code (128 + signal number)
  const exitCode = signal === "SIGINT" ? 130 : 143;
  process.exit(exitCode);
}

let signalHandlersSetup = false;

/**
 * Setup signal handlers for graceful shutdown.
 * Safe to call multiple times (only sets up once).
 */
export function setupSignalHandlers(): void {
  if (signalHandlersSetup) return;
  signalHandlersSetup = true;

  process.on("SIGINT", () => {
    void handleSignal("SIGINT");
  });

  process.on("SIGTERM", () => {
    void handleSignal("SIGTERM");
  });
}
