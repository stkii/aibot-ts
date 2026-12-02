import { Agent, type AgentConfiguration, type Tool } from '@openai/agents';

import {
  HISTORIAN_ROLE,
  LAWYER_ROLE,
  MATHEMATICIAN_ROLE,
  PROGRAMMER_ROLE,
  SCIENTIST_ROLE,
  TRIAGE_ROLE,
} from './roles';

type Instructions<TContext> = AgentConfiguration<TContext>['instructions'];

export interface AgentTeamOptions<TContext> {
  /** Name of the entry agent, shown in handoff logs. */
  name: string;
  /** Wraps a role prompt into the full instructions for one agent. */
  instructionsFor(role: string): Instructions<TContext>;
  /** Tools every agent in the team can use. */
  tools?: Tool<TContext>[];
  /** Model name; the SDK default is used when omitted. */
  model?: string | undefined;
}

/**
 * Builds an entry agent that answers casual messages itself and hands
 * specialist questions off to a mathematician, lawyer, scientist, historian or programmer.
 * @returns The entry agent
 */
export function createAgentTeam<TContext>(options: AgentTeamOptions<TContext>): Agent<TContext> {
  const shared = {
    tools: options.tools ?? [],
    ...(options.model ? { model: options.model } : {}),
  };
  const specialist = (name: string, handoffDescription: string, role: string) =>
    new Agent<TContext>({
      name,
      handoffDescription,
      instructions: options.instructionsFor(role),
      ...shared,
    });

  return new Agent<TContext>({
    name: options.name,
    instructions: options.instructionsFor(TRIAGE_ROLE),
    handoffs: [
      specialist(
        'Mathematician',
        'Answers math questions: calculations, proofs, equations, statistics, etc.',
        MATHEMATICIAN_ROLE,
      ),
      specialist(
        'Lawyer',
        'Answers legal questions: laws, rights, contracts, disputes, etc.',
        LAWYER_ROLE,
      ),
      specialist(
        'Scientist',
        'Answers natural science questions: physics, chemistry, biology, earth science, astronomy, and everyday "why does this happen?" phenomena. Pure math and computation go to Mathematician; the history of science goes to Historian.',
        SCIENTIST_ROLE,
      ),
      specialist(
        'Historian',
        'Answers history questions: world and Japanese history, events, people, eras, causes and consequences, including the history of science and technology.',
        HISTORIAN_ROLE,
      ),
      specialist(
        'Programmer',
        'Answers programming questions: writing and reviewing code, debugging errors, software design, tools and technology choices.',
        PROGRAMMER_ROLE,
      ),
    ],
    ...shared,
  });
}
