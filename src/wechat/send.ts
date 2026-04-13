import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { WeChatApi } from './api.js';
import { MessageItemType, MessageType, MessageState, type MessageItem, type OutboundMessage } from './types.js';
import { logger } from '../logger.js';
import { encryptAesEcb } from './crypto.js';

export function createSender(api: WeChatApi, botAccountId: string) {
  let clientCounter = 0;

  function generateClientId(): string {
    return `wcc-${Date.now()}-${++clientCounter}`;
  }

  async function sendText(toUserId: string, contextToken: string, text: string): Promise<void> {
    const clientId = generateClientId();

    const items: MessageItem[] = [
      {
        type: MessageItemType.TEXT,
        text_item: { text },
      },
    ];

    const msg: OutboundMessage = {
      from_user_id: botAccountId,
      to_user_id: toUserId,
      client_id: clientId,
      message_type: MessageType.BOT,
      message_state: MessageState.FINISH,
      context_token: contextToken,
      item_list: items,
    };

    logger.info('Sending text message', { toUserId, clientId, textLength: text.length });
    await api.sendMessage({ msg });
    logger.info('Text message sent', { toUserId, clientId });
  }

  async function sendFile(toUserId: string, contextToken: string, filePath: string): Promise<void> {
    const clientId = generateClientId();
    const fileName = basename(filePath);

    let fileData: Buffer;
    try {
      fileData = readFileSync(filePath);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      logger.error('Failed to read file', { filePath, error: errMsg });
      throw new Error(`Failed to read file: ${errMsg}`);
    }

    const fileSize = fileData.length;
    logger.info('Preparing to send file', { fileName, fileSize, toUserId });

    const ext = fileName.split('.').pop()?.toLowerCase() || '';
    const fileTypeMap: Record<string, string> = {
      'pdf': 'application/pdf',
      'doc': 'application/msword',
      'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'xls': 'application/vnd.ms-excel',
      'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'txt': 'text/plain',
      'zip': 'application/zip',
      'png': 'image/png',
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
    };
    const fileType = fileTypeMap[ext] || 'application/octet-stream';

    const uploadInfo = await api.getUploadUrl(fileType, fileSize, fileName);
    if (uploadInfo.errcode !== 0) {
      throw new Error(`Failed to get upload URL: errcode=${uploadInfo.errcode}`);
    }

    logger.info('Got upload URL', { url: uploadInfo.url });

    const aesKey = Buffer.from(uploadInfo.aes_key, 'base64');
    const encryptedData = encryptAesEcb(aesKey, fileData);

    const uploadResponse = await fetch(uploadInfo.url, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(encryptedData.length),
      },
      body: new Uint8Array(encryptedData),
    });

    if (!uploadResponse.ok) {
      const respText = await uploadResponse.text();
      throw new Error(`Failed to upload file: ${uploadResponse.status} ${respText}`);
    }

    logger.info('File uploaded successfully');

    const items: MessageItem[] = [
      {
        type: MessageItemType.FILE,
        file_item: {
          cdn_media: {
            aes_key: uploadInfo.aes_key,
            encrypt_query_param: uploadInfo.encrypt_query_param,
          },
          file_name: fileName,
        },
      },
    ];

    const msg: OutboundMessage = {
      from_user_id: botAccountId,
      to_user_id: toUserId,
      client_id: clientId,
      message_type: MessageType.BOT,
      message_state: MessageState.FINISH,
      context_token: contextToken,
      item_list: items,
    };

    logger.info('Sending file message', { toUserId, clientId, fileName });
    await api.sendMessage({ msg });
    logger.info('File message sent', { toUserId, clientId, fileName });
  }

  async function sendImage(toUserId: string, contextToken: string, imagePath: string): Promise<void> {
    const clientId = generateClientId();
    const fileName = basename(imagePath);

    let imageData: Buffer;
    try {
      imageData = readFileSync(imagePath);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      logger.error('Failed to read image', { imagePath, error: errMsg });
      throw new Error(`Failed to read image: ${errMsg}`);
    }

    const fileSize = imageData.length;
    logger.info('Preparing to send image', { fileName, fileSize, toUserId });

    let fileType = 'image/jpeg';
    if (imageData[0] === 0x89 && imageData[1] === 0x50) fileType = 'image/png';
    else if (imageData[0] === 0x47 && imageData[1] === 0x49) fileType = 'image/gif';

    const uploadInfo = await api.getUploadUrl(fileType, fileSize, fileName);
    if (uploadInfo.errcode !== 0) {
      throw new Error(`Failed to get upload URL: errcode=${uploadInfo.errcode}`);
    }

    const aesKey = Buffer.from(uploadInfo.aes_key, 'base64');
    const encryptedData = encryptAesEcb(aesKey, imageData);

    const uploadResponse = await fetch(uploadInfo.url, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(encryptedData.length),
      },
      body: new Uint8Array(encryptedData),
    });

    if (!uploadResponse.ok) {
      const respText = await uploadResponse.text();
      throw new Error(`Failed to upload image: ${uploadResponse.status} ${respText}`);
    }

    logger.info('Image uploaded successfully');

    const items: MessageItem[] = [
      {
        type: MessageItemType.IMAGE,
        image_item: {
          cdn_media: {
            aes_key: uploadInfo.aes_key,
            encrypt_query_param: uploadInfo.encrypt_query_param,
          },
        },
      },
    ];

    const msg: OutboundMessage = {
      from_user_id: botAccountId,
      to_user_id: toUserId,
      client_id: clientId,
      message_type: MessageType.BOT,
      message_state: MessageState.FINISH,
      context_token: contextToken,
      item_list: items,
    };

    logger.info('Sending image message', { toUserId, clientId, fileName });
    await api.sendMessage({ msg });
    logger.info('Image message sent', { toUserId, clientId, fileName });
  }

  return { sendText, sendFile, sendImage };
}
