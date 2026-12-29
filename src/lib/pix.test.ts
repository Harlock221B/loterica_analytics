import { describe, expect, it } from 'vitest';
import { crc16Ccitt, generatePixPayload } from './pix';

describe('pix EMVCo BR Code', () => {
  it('calcula CRC16-CCITT padrão ("123456789" -> "29B1")', () => {
    expect(crc16Ccitt('123456789')).toBe('29B1');
  });

  it('gera payload válido com valor, sanitização de acentos e CRC16 conferido', () => {
    const payload = generatePixPayload({
      key: 'maria@exemplo.com',
      merchantName: 'Maria da Conceição Silva',
      merchantCity: 'São Paulo',
      amount: 35.5,
      txid: 'bolao-2026!',
    });

    expect(payload.startsWith('000201')).toBe(true);
    expect(payload).toContain('br.gov.bcb.pix');
    expect(payload).toContain('maria@exemplo.com');
    expect(payload).toContain('540535.50');
    expect(payload).toContain('MARIA DA CONCEICAO SILVA');
    expect(payload).toContain('SAO PAULO');
    expect(payload).toContain('BOLAO2026');

    const bodyWithoutCrc = payload.slice(0, -4);
    const providedCrc = payload.slice(-4);
    expect(crc16Ccitt(bodyWithoutCrc)).toBe(providedCrc);
  });

  it('omite campo 54 quando amount não é informado e retorna vazio sem chave', () => {
    expect(generatePixPayload({ key: '   ' })).toBe('');
    const payload = generatePixPayload({ key: '12345678901' });
    expect(payload).not.toContain('540');
    expect(payload.slice(-4)).toBe(crc16Ccitt(payload.slice(0, -4)));
  });
});
