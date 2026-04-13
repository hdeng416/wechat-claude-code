import type { Session } from '../session.js';
import { findSkill } from '../claude/skill-scanner.js';
import { logger } from '../logger.js';
import { handleHelp, handleClear, handleCwd, handleModel, handlePermission, handleStatus, handleSkills, handleHistory, handleReset, handleCompact, handleUndo, handleVersion, handleUnknown, handleSendFile } from './handlers.js';

export interface Sender {
  sendText: (toUserId: string, contextToken: string, text: string) => Promise<void>;
  sendFile: (toUserId: string, contextToken: string, filePath: string) => Promise<void>;
  sendImage: (toUserId: string, contextToken: string, imagePath: string) => Promise<void>;
}

export interface CommandContext {
  accountId: string;
  session: Session;
  updateSession: (partial: Partial<Session>) => void;
  clearSession: () => Session;
  getChatHistoryText?: (limit?: number) => string;
  rejectPendingPermission?: () => boolean;
  text: string;
  sender?: Sender;
  toUserId?: string;
  contextToken?: string;
}

export interface CommandResult {
  reply?: string;
  handled: boolean;
  claudePrompt?: string;
}

export function routeCommand(ctx: CommandContext): CommandResult | Promise<CommandResult> {
  const text = ctx.text.trim();

  if (!text.startsWith('/')) {
    return { handled: false };
  }

  const spaceIdx = text.indexOf(' ');
  const cmd = (spaceIdx === -1 ? text.slice(1) : text.slice(1, spaceIdx)).toLowerCase();
  const args = spaceIdx === -1 ? '' : text.slice(spaceIdx + 1).trim();

  logger.info(`Slash command: /${cmd} ${args}`.trimEnd());

  switch (cmd) {
    case 'help':
      return handleHelp(args);
    case 'clear':
      return handleClear(ctx);
    case 'reset':
      return handleReset(ctx);
    case 'cwd':
      return handleCwd(ctx, args);
    case 'model':
      return handleModel(ctx, args);
    case 'permission':
      return handlePermission(ctx, args);
    case 'status':
      return handleStatus(ctx);
    case 'skills':
      return handleSkills(args);
    case 'history':
      return handleHistory(ctx, args);
    case 'undo':
      return handleUndo(ctx, args);
    case 'compact':
      return handleCompact(ctx);
    case 'version':
    case 'v':
      return handleVersion();
    case 'sendfile':
    case 'sf':
      return handleSendFile(ctx, args);
    default:
      return handleUnknown(cmd, args);
  }
}
