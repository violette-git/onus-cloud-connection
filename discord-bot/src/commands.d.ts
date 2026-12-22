/** Types for commands.js: the /onus slash command as Discord's API takes it. */
export interface CommandOption {
  type: number;
  name: string;
  description: string;
  required?: boolean;
  max_length?: number;
  choices?: Array<{ name: string; value: string }>;
  options?: CommandOption[];
}
export interface Command {
  name: string;
  description: string;
  type: number;
  contexts?: number[];
  integration_types?: number[];
  options: CommandOption[];
}
export const COMMANDS: Command[];
