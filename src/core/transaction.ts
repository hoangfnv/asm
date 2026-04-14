import { logger } from "./logger.js";

export interface TransactionStep {
  name: string;
  execute: () => Promise<void>;
  rollback: () => Promise<void>;
}

/**
 * A simple transaction-like mechanism for multi-step operations.
 * If any step fails, all previously executed steps are rolled back in reverse order.
 */
export class Transaction {
  private steps: TransactionStep[] = [];
  private executedSteps: TransactionStep[] = [];

  /**
   * Add a step to the transaction.
   */
  add(step: TransactionStep): void {
    this.steps.push(step);
  }

  /**
   * Execute all steps in order. If any step fails, roll back all previously executed steps.
   */
  async execute(): Promise<void> {
    for (const step of this.steps) {
      try {
        logger.debug(`executing step: ${step.name}`);
        await step.execute();
        this.executedSteps.push(step);
      } catch (e) {
        logger.debug(`step failed: ${step.name}, rolling back...`);
        await this.rollback();
        throw e;
      }
    }
  }

  /**
   * Roll back all executed steps in reverse order.
   * Errors during rollback are logged but don't stop the rollback process.
   */
  private async rollback(): Promise<void> {
    const errors: { step: string; error: Error }[] = [];

    for (const step of this.executedSteps.reverse()) {
      try {
        logger.debug(`rolling back step: ${step.name}`);
        await step.rollback();
      } catch (e) {
        const error = e instanceof Error ? e : new Error(String(e));
        errors.push({ step: step.name, error });
      }
    }

    if (errors.length > 0) {
      logger.warn(`Rollback completed with ${errors.length} error(s):`);
      for (const { step, error } of errors) {
        logger.warn(`  - ${step}: ${error.message}`);
      }
    }
  }

  /**
   * Get the number of steps in the transaction.
   */
  get stepCount(): number {
    return this.steps.length;
  }

  /**
   * Get the number of executed steps.
   */
  get executedCount(): number {
    return this.executedSteps.length;
  }
}

/**
 * Create a new transaction.
 */
export function createTransaction(): Transaction {
  return new Transaction();
}
