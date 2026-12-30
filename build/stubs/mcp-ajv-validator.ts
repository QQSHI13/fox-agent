/**
 * Build-time stub for the MCP SDK's Ajv-backed JSON Schema validator.
 *
 * fox only runs the *client* side of MCP (`src/tools/mcp.ts`). There, ajv is
 * reached for exactly one thing: pre-compiling a validator for a tool whose
 * server declared an `outputSchema` (see `cacheToolMetadata` in the SDK's
 * client). fox never consumes those validators, so the whole ajv cluster
 * (ajv + ajv-formats + fast-uri + json-schema-traverse, ~274KB) is dead weight.
 *
 * The stub accepts every input. That is the honest behavior for "no validation
 * was being performed on this value anyway": nothing fox read was derived from
 * the validator's answer.
 */
export class AjvJsonSchemaValidator {
  constructor(_ajv?: unknown) {}

  /**
   * Returns a validator that accepts everything.
   *
   * The shape is not optional: MCP SDK 1.32's `Client.callTool` reads
   * `validationResult.valid` (`if (!validationResult.valid) throw ...`). A bare
   * `true` here has `true.valid === undefined`, so EVERY tool that declared an
   * `outputSchema` failed with `-32602 Structured content does not match ...`.
   */
  getValidator(_schema: unknown): (input: unknown) => {
    valid: boolean;
    data: unknown;
    errorMessage: string | undefined;
  } {
    return (input: unknown) => ({
      valid: true,
      data: input,
      errorMessage: undefined,
    });
  }
}
