import { z } from 'zod';

import { MAX_CURRENCY_CENTS } from '@/utils/currency';

export const PIX_SETTINGS_KEY = 'payments.pix';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const randomKeyPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const internationalPhonePattern = /^\+[1-9]\d{9,14}$/;

export const pixKeySchema = z
  .string()
  .trim()
  .min(1, 'Informe a chave Pix.')
  .max(77, 'A chave Pix deve ter no máximo 77 caracteres.')
  .transform(normalizePixKey)
  .refine((value): value is string => value !== null, {
    message: 'Informe um CPF, CNPJ, e-mail, telefone internacional ou chave aleatória válida.',
  });

export interface PixSettings {
  key: string;
}

export interface PixPayloadInput {
  key: string;
  amountCents: number;
  receiverName: string;
  receiverCity: string;
  transactionId?: string;
}

export function normalizePixKey(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  if (emailPattern.test(trimmed)) return trimmed.toLowerCase();
  if (randomKeyPattern.test(trimmed)) return trimmed.toLowerCase();

  const compactPhone = trimmed.replace(/[\s()-]/g, '');
  if (internationalPhonePattern.test(compactPhone)) return compactPhone;

  const document = trimmed.replace(/[.\-/\s]/g, '');
  if (/^\d{11}$/.test(document) || /^\d{14}$/.test(document)) return document;

  return null;
}

export function buildPixPayload(input: PixPayloadInput): string {
  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0) {
    throw new RangeError('O valor do Pix deve ser positivo e expresso em centavos inteiros.');
  }
  if (input.amountCents > MAX_CURRENCY_CENTS) {
    throw new RangeError('O valor do Pix ultrapassa o limite aceito.');
  }

  const key = pixKeySchema.parse(input.key);
  const receiverName = normalizeEmvText(input.receiverName, 25, 'FIADOS MOREIRA');
  const receiverCity = normalizeEmvText(input.receiverCity, 15, 'FORTALEZA');
  const transactionId = normalizeTransactionId(input.transactionId);
  const merchantAccount = tlv('00', 'br.gov.bcb.pix') + tlv('01', key);
  const additionalData = tlv('05', transactionId);
  const payloadWithoutCrc =
    tlv('00', '01') +
    tlv('01', '11') +
    tlv('26', merchantAccount) +
    tlv('52', '0000') +
    tlv('53', '986') +
    tlv('54', formatPixAmount(input.amountCents)) +
    tlv('58', 'BR') +
    tlv('59', receiverName) +
    tlv('60', receiverCity) +
    tlv('62', additionalData) +
    '6304';

  return `${payloadWithoutCrc}${crc16Ccitt(payloadWithoutCrc)}`;
}

export function crc16Ccitt(value: string): string {
  let crc = 0xffff;
  for (let index = 0; index < value.length; index += 1) {
    crc ^= value.charCodeAt(index) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 0x8000) !== 0 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function tlv(id: string, value: string): string {
  if (value.length > 99) throw new RangeError(`O campo Pix ${id} ultrapassa 99 caracteres.`);
  return `${id}${value.length.toString().padStart(2, '0')}${value}`;
}

function formatPixAmount(amountCents: number): string {
  const reais = Math.floor(amountCents / 100);
  const cents = amountCents % 100;
  return `${reais}.${cents.toString().padStart(2, '0')}`;
}

function normalizeEmvText(value: string, maxLength: number, fallback: string): string {
  const normalized = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 $%*+\-./:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
  return (normalized || fallback).slice(0, maxLength);
}

function normalizeTransactionId(value: string | undefined): string {
  if (!value?.trim()) return '***';
  const normalized = value.replace(/[^A-Za-z0-9]/g, '').slice(0, 25);
  return normalized || '***';
}
