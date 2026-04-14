#!/usr/bin/env node
import { Command } from "commander";
import { add } from "./commands/add/add.js";
import { init } from "./commands/init/init.js";
import { install } from "./commands/install/install.js";
import { remove } from "./commands/remove/remove.js";
import {
  assertKnownTargets,
  collectTargetOption,
  dedupeTargets,
  resolveTargetsForCli,
} from "./core/cli-targets.js";
import { setLogLevel, type LogLevel } from "./core/logger.js";
import { asmPackageVersion } from "./core/pkg-version.js";
import { setupSignalHandlers } from "./core/signals.js";
import { supportedTargetsHelpText } from "./core/supported-targets.js";

// Setup graceful shutdown handlers
setupSignalHandlers();

const program = new Command();

program
  .name("asm")
  .description("AI Settings Manager — install AI IDE settings from ai.json")
  .version(asmPackageVersion(), "-v, --version", "output the version number")
  .option("-q, --quiet", "suppress non-error output")
  .option("--verbose", "show detailed output")
  .option("--debug", "show debug information")
  .hook("preAction", (thisCommand) => {
    const opts = thisCommand.optsWithGlobals() as {
      quiet?: boolean;
      verbose?: boolean;
      debug?: boolean;
    };
    let level: LogLevel = "info";
    if (opts.debug) level = "debug";
    else if (opts.verbose) level = "info";
    else if (opts.quiet) level = "error";
    setLogLevel(level);
  });

program
  .command("init")
  .description(
    'Create a minimal ai.json (version, "readme": "", empty collections)',
  )
  .option("-f, --force", "overwrite existing ai.json")
  .action(async (opts: { force?: boolean }) => {
    const cwd = process.cwd();
    await init({
      projectRoot: cwd,
      force: opts.force,
    });
    console.log("asm: wrote ai.json");
  });

program
  .command("version")
  .description("Print CLI version")
  .action(() => {
    console.log(asmPackageVersion());
  });

program
  .command("install")
  .description("Resolve ai.json, populate ai_source/, wire Cursor, write ai-log.json")
  .option(
    "-t, --target <id>",
    `Target adapter id — repeat or comma-separated for multiple (supported: ${supportedTargetsHelpText()}). Omit in a TTY to choose interactively.`,
    collectTargetOption,
    [],
  )
  .option(
    "-f, --force",
    "re-apply every manifest row even if ai-log already has the same kind, name, and target",
  )
  .option(
    "-n, --dry-run",
    "show what would be done without making changes",
  )
  .action(async (opts: { target?: string[]; force?: boolean; dryRun?: boolean }) => {
    const cwd = process.cwd();
    const targets = await resolveTargetsForCli(opts.target);
    await install({ projectRoot: cwd, targets, force: opts.force, dryRun: opts.dryRun });
    if (!opts.dryRun) {
      console.log("asm: install complete.");
    }
  });

program
  .command("add")
  .description("Add one entry to ai.json and apply it to the target(s) (override)")
  .option(
    "-t, --target <id>",
    `Target adapter id — repeat or comma-separated for multiple (supported: ${supportedTargetsHelpText()}). Omit in a TTY to choose interactively.`,
    collectTargetOption,
    [],
  )
  .option("-a, --agent", "add an agent")
  .option("-s, --skill", "add a skill")
  .option("-r, --rule", "add a rule")
  .option("-c, --commands", "add to the commands array (Cursor slash commands)")
  .option("-w, --workflow", "add a workflow")
  .option("-m, --mcp", "add an MCP server to mcps")
  .option("--readme", "set manifest readme (--source path or URL; no --name)")
  .option("-n, --name <name>", "logical name (MCP server id when using --mcp)")
  .option("--source <ref>", "source path or URL to .md / .mdc")
  .option(
    "--package <name>",
    "npm package name for skills only (npx skills add; mutually exclusive with --source)",
  )
  .option("--url <url>", "with --mcp: MCP server URL (shorthand for { \"url\": ... })")
  .option("--mcp-config <json>", 'with --mcp: full JSON object (e.g. {"command":"npx","args":["..."]})')
  .option(
    "-f, --force",
    "re-apply even if ai-log already has the same kind, name, and target (non-interactive replace)",
  )
  .option(
    "--dry-run",
    "show what would be done without making changes",
  )
  .action(
    async (opts: {
      target?: string[];
      readme?: boolean;
      agent?: boolean;
      skill?: boolean;
      rule?: boolean;
      commands?: boolean;
      workflow?: boolean;
      mcp?: boolean;
      name?: string;
      source?: string;
      package?: string;
      url?: string;
      mcpConfig?: string;
      force?: boolean;
      dryRun?: boolean;
    }) => {
      const kinds = [
        opts.readme && "readme",
        opts.agent && "agent",
        opts.skill && "skill",
        opts.rule && "rule",
        opts.commands && "command",
        opts.workflow && "workflow",
        opts.mcp && "mcp",
      ].filter(Boolean) as (
        | "readme"
        | "agent"
        | "skill"
        | "rule"
        | "command"
        | "workflow"
        | "mcp"
      )[];
      if (kinds.length > 1) {
        throw new Error(
          "Specify at most one of --readme, -a/--agent, -s/--skill, -r/--rule, -c/--commands, -w/--workflow, -m/--mcp",
        );
      }
      const cwd = process.cwd();
      const targets = await resolveTargetsForCli(opts.target);
      await add({
        projectRoot: cwd,
        targets,
        kind: kinds[0],
        name: opts.name,
        source: opts.source,
        package: opts.package,
        url: opts.url,
        mcpConfig: opts.mcpConfig,
        force: opts.force,
        dryRun: opts.dryRun,
      });
    },
  );

program
  .command("remove")
  .description(
    "Remove one manifest entry from target adapter(s), then update ai.json / ai-log.json when no targets remain",
  )
  .option(
    "-t, --target <id>",
    `Target adapter id — repeat or comma-separated; omit to remove from every target in ai-log for this item (supported: ${supportedTargetsHelpText()})`,
    collectTargetOption,
    [],
  )
  .option("-a, --agent", "remove an agent")
  .option("-s, --skill", "remove a skill")
  .option("-r, --rule", "remove a rule")
  .option("-c, --commands", "remove a Cursor slash command")
  .option("-w, --workflow", "remove a workflow")
  .option("-m, --mcp", "remove an MCP server from mcps")
  .option(
    "--readme",
    "remove the project agent readme (manifest readme → AGENTS.md for Cursor)",
  )
  .option("-n, --name <name>", "logical name (MCP server id when using --mcp)")
  .action(
    async (opts: {
      target?: string[];
      readme?: boolean;
      agent?: boolean;
      skill?: boolean;
      rule?: boolean;
      commands?: boolean;
      workflow?: boolean;
      mcp?: boolean;
      name?: string;
    }) => {
      if (opts.readme) {
        const otherKind =
          opts.agent || opts.skill || opts.rule || opts.commands || opts.workflow || opts.mcp;
        if (otherKind) {
          throw new Error("Do not combine --readme with -a/-s/-r/-c/-w/-m.");
        }
        const cwd = process.cwd();
        const t = dedupeTargets(opts.target ?? []);
        if (t.length) assertKnownTargets(t);
        await remove({
          projectRoot: cwd,
          targets: t.length ? t : undefined,
          kind: "readme",
          name: "readme",
        });
        return;
      }
      if (!opts.name?.trim()) {
        throw new Error("required option '-n, --name <name>' not specified");
      }
      const kinds = [
        opts.agent && "agent",
        opts.skill && "skill",
        opts.rule && "rule",
        opts.commands && "command",
        opts.workflow && "workflow",
        opts.mcp && "mcp",
      ].filter(Boolean) as ("agent" | "skill" | "rule" | "command" | "workflow" | "mcp")[];
      if (kinds.length !== 1) {
        throw new Error(
          "Specify exactly one of -a/--agent, -s/--skill, -r/--rule, -c/--commands, -w/--workflow, -m/--mcp, or --readme",
        );
      }
      const cwd = process.cwd();
      const t = dedupeTargets(opts.target ?? []);
      if (t.length) assertKnownTargets(t);
      await remove({
        projectRoot: cwd,
        targets: t.length ? t : undefined,
        kind: kinds[0],
        name: opts.name!,
      });
    },
  );

program.parseAsync(process.argv).catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
