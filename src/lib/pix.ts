export interface PixPayloadInput {
  key: string;
  merchantName?: string;
  merchantCity?: string;
  amount?: number;
  txid?: string;
  description?: string;
}

function sanitizeAscii(input: string, maxLen: number, fallback = ''): string {
  const cleaned = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 .\-/@+]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const base = cleaned || fallback;
  return base.slice(0, maxLen);
}

function sanitizeTxid(input?: string): string {
  const cleaned = (input ?? 'MEGABOLAO')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();
  if (!cleaned) return '***';
  return cleaned.slice(0, 25);
}

function tlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

/**
 * Calcula CRC16-CCITT (polinômio 0x1021, valor inicial 0xFFFF)
 * exigido pelo padrão EMVCo BR Code do Banco Central.
 */
export function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Gera string Pix Copia e Cola (EMVCo BR Code) estática com CRC16 válido.
 */
export function generatePixPayload(input: PixPayloadInput): string {
  const key = input.key.trim();
  if (!key) return '';

  const merchantName = sanitizeAscii(
    input.merchantName ?? 'BOLAO FAMILIAR',
    25,
    'BOLAO FAMILIAR'
  ).toUpperCase();
  const merchantCity = sanitizeAscii(
    input.merchantCity ?? 'SAO PAULO',
    15,
    'SAO PAULO'
  ).toUpperCase();
  const txid = sanitizeTxid(input.txid);

  let gui = tlv('00', 'br.gov.bcb.pix') + tlv('01', key);
  if (input.description && input.description.trim()) {
    const desc = sanitizeAscii(input.description, 40);
    // Garante limite total de 99 caracteres no campo 26
    if (desc && gui.length + 4 + desc.length <= 99) {
      gui += tlv('02', desc);
    }
  }

  const parts: string[] = [
    tlv('00', '01'),
    tlv('26', gui),
    tlv('52', '0000'),
    tlv('53', '986'),
  ];

  if (typeof input.amount === 'number' && Number.isFinite(input.amount) && input.amount > 0) {
    parts.push(tlv('54', input.amount.toFixed(2)));
  }

  parts.push(
    tlv('58', 'BR'),
    tlv('59', merchantName),
    tlv('60', merchantCity),
    tlv('62', tlv('05', txid))
  );

  const withoutCrc = `${parts.join('')}6304`;
  return `${withoutCrc}${crc16Ccitt(withoutCrc)}`;
}
