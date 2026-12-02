import { type Agent, type AgentInputItem, getDefaultModel, RunContext, run } from '@openai/agents';

import { type LogFields, logger } from '../../logger';
import { summarizeRun } from './runSummary';

/* Upper bound on model calls, handoffs and tool calls in one reply. */
const MAX_TURNS = 8;

export interface AgentRunRequest<TContext> {
  agent: Agent<TContext>;
  input: AgentInputItem[];
  context: TContext;
  /** Log event written when the run finishes, e.g. "chat.reply". */
  event: string;
  /** Fields that identify the request in every log line. */
  logFields: LogFields;
  /** Extra fields written only at debug level. */
  debugFields?: LogFields;
}

export interface AgentReply {
  text: string;
  /** Tokens used across every model call in the run, including handoffs. */
  inputTokens: number;
  outputTokens: number;
}

/**
 * Runs an agent, logs what happened (agent, handoffs, tools, tokens, duration) and
 * returns the reply with the tokens it used.
 * @throws When the run fails, exceeds the turn limit or returns an empty reply
 */
export async function runAgent<TContext>(request: AgentRunRequest<TContext>): Promise<AgentReply> {
  const { agent, input, context, event, logFields } = request;
  const startedAt = Date.now();

  const result = await run(agent, input, { context, maxTurns: MAX_TURNS });
  const text = result.finalOutput?.trim();
  if (!text) throw new Error('The model returned an empty response');

  const summary = summarizeRun(result.newItems, result.lastAgent?.name ?? agent.name);
  const { usage } = result.state;
  logger.info(event, {
    ...logFields,
    agent: summary.agent,
    handoffs: summary.handoffs,
    tools: summary.toolCalls.map((c) => c.name),
    model: typeof agent.model === 'string' && agent.model ? agent.model : getDefaultModel(),
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    durationMs: Date.now() - startedAt,
  });
  if (logger.isEnabled('debug')) {
    logger.debug(`${event}.detail`, {
      ...logFields,
      ...request.debugFields,
      toolCalls: summary.toolCalls,
      reply: text,
      systemPrompt: await result.lastAgent?.getSystemPrompt(new RunContext(context)),
    });
  }
  return { text, inputTokens: usage.inputTokens, outputTokens: usage.outputTokens };
}
