import type { RunItem } from '@openai/agents';

export interface ToolCallEntry {
  name: string;
  arguments: string;
  output: string;
}

export interface RunSummary {
  /** Name of the agent that wrote the final reply. */
  agent: string;
  /** Handoffs in order, e.g. "Chat -> Mathematician". */
  handoffs: string[];
  toolCalls: ToolCallEntry[];
}

/**
 * Extracts the handoffs and tool calls made during a run.
 * @param items - `newItems` of the run result
 * @param lastAgentName - Name of the agent that finished the run
 */
export function summarizeRun(items: RunItem[], lastAgentName: string): RunSummary {
  // Pair each function call with its output by call ID
  const toolCalls = new Map<string, ToolCallEntry>();
  const handoffs: string[] = [];
  for (const item of items) {
    if (item.type === 'handoff_output_item') {
      handoffs.push(`${item.sourceAgent.name} -> ${item.targetAgent.name}`);
    } else if (item.type === 'tool_call_item' && item.rawItem.type === 'function_call') {
      toolCalls.set(item.rawItem.callId, {
        name: item.rawItem.name,
        arguments: item.rawItem.arguments,
        output: '',
      });
    } else if (item.type === 'tool_call_output_item' && 'callId' in item.rawItem) {
      const call = toolCalls.get(item.rawItem.callId);
      if (call) {
        call.output = typeof item.output === 'string' ? item.output : JSON.stringify(item.output);
      }
    }
  }
  return { agent: lastAgentName, handoffs, toolCalls: [...toolCalls.values()] };
}
