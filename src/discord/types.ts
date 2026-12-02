import type {
  AutocompleteInteraction,
  ChatInputCommandInteraction,
  ModalSubmitInteraction,
  SlashCommandOptionsOnlyBuilder,
  SlashCommandSubcommandsOnlyBuilder,
} from 'discord.js';

export type SlashCommandData = SlashCommandOptionsOnlyBuilder | SlashCommandSubcommandsOnlyBuilder;

export interface SlashCommand {
  data: SlashCommandData;
  execute(interaction: ChatInputCommandInteraction): Promise<void>;
  /**
   * Handles modals opened by this command.
   * Modal custom IDs must start with `<command name>:` to be routed here.
   */
  handleModal?(interaction: ModalSubmitInteraction): Promise<void>;
  /** Suggests values for options that have autocomplete enabled. */
  autocomplete?(interaction: AutocompleteInteraction): Promise<void>;
}
