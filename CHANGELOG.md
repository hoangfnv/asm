# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-04-14

### Added

- Initial release
- Commands: `init`, `install`, `add`, `remove`, `version`
- Cursor adapter support with layout for rules, skills, agents, commands, workflows
- MCP server configuration merging into `.cursor/mcp.json`
- `ai.json` manifest format for declarative AI settings
- `ai-log.json` audit trail for installed settings
- `ai_source/` canonical storage with symlinks to target-specific locations
- Support for `source` (file/URL) and `package` (npm) based skills
- Interactive TTY prompts for target selection and duplicate handling
- `--force` flag to override existing installations
- `--dry-run` / `-n` flag for `install` and `add` commands to preview changes without applying them
- `--quiet` / `-q` flag to suppress non-error output
- `--verbose` flag for detailed output
- `--debug` flag for debug information
- HTTP request timeout (30 seconds default) to prevent hanging on slow/unresponsive servers
- Signal handling (SIGINT/SIGTERM) for graceful shutdown and cleanup
- Transaction module for safer multi-step operations with rollback support
- Test coverage configuration with `@vitest/coverage-v8`
