export type AbiParameter = { name?: string; type: string; components?: AbiParameter[] };
export type AbiEntry = { type: string; name?: string; inputs?: AbiParameter[] };
export type AbiValue = string | number | bigint | boolean | null | AbiValue[];

const MASK = (1n << 64n) - 1n;
const ROUND_CONSTANTS = [0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n, 0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n, 0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an, 0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n, 0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an, 0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n];
const ROTATIONS = [[0, 36, 3, 41, 18], [1, 44, 10, 45, 2], [62, 6, 43, 15, 61], [28, 55, 25, 21, 56], [27, 20, 39, 8, 14]];

function rotl(value: bigint, shift: number): bigint {
  if (shift === 0) return value;
  const bits = BigInt(shift);
  return ((value << bits) | (value >> (64n - bits))) & MASK;
}

function keccakF(state: bigint[]): void {
  for (let round = 0; round < 24; round += 1) {
    const c = new Array<bigint>(5).fill(0n);
    for (let x = 0; x < 5; x += 1) {
      c[x] = state[x] ^ state[x + 5] ^ state[x + 10] ^ state[x + 15] ^ state[x + 20];
    }
    for (let x = 0; x < 5; x += 1) {
      const d = c[(x + 4) % 5] ^ rotl(c[(x + 1) % 5], 1);
      for (let y = 0; y < 5; y += 1) state[x + 5 * y] ^= d;
    }
    const b = new Array<bigint>(25).fill(0n);
    for (let x = 0; x < 5; x += 1) {
      for (let y = 0; y < 5; y += 1) {
        b[y + 5 * ((2 * x + 3 * y) % 5)] = rotl(state[x + 5 * y], ROTATIONS[x][y]);
      }
    }
    for (let x = 0; x < 5; x += 1) {
      for (let y = 0; y < 5; y += 1) {
        state[x + 5 * y] = b[x + 5 * y] ^ ((~b[(x + 1) % 5 + 5 * y]) & b[(x + 2) % 5 + 5 * y]);
      }
    }
    state[0] ^= ROUND_CONSTANTS[round];
  }
}

export function keccak256(data: Uint8Array): Uint8Array {
  const rate = 136;
  const padded = new Uint8Array(Math.ceil((data.length + 1) / rate) * rate);
  padded.set(data);
  padded[data.length] ^= 0x01;
  padded[padded.length - 1] ^= 0x80;
  const state = new Array<bigint>(25).fill(0n);
  for (let offset = 0; offset < padded.length; offset += rate) {
    for (let i = 0; i < rate; i += 1) {
      const lane = i >> 3;
      state[lane] ^= BigInt(padded[offset + i]) << BigInt(8 * (i & 7));
    }
    keccakF(state);
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i += 1) {
    const lane = i >> 3;
    const byte = Number((state[lane] >> BigInt(8 * (i & 7))) & 0xffn);
    out[i] = byte;
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (const byte of bytes) out += byte.toString(16).padStart(2, '0');
  return out;
}

function stripHex(value: string): string {
  const text = value.startsWith('0x') || value.startsWith('0X') ? value.slice(2) : value;
  if (!/^[0-9a-fA-F]*$/.test(text) || text.length % 2 !== 0) throw new Error(`invalid hex: ${value}`);
  return text.toLowerCase();
}

function word(value: bigint): string {
  return value.toString(16).padStart(64, '0');
}

function padRight(hex: string): string {
  const pad = (64 - (hex.length % 64)) % 64;
  return hex + '0'.repeat(pad);
}

function splitArray(type: string): { base: string; length: string } | null {
  const match = /^(.*)\[([0-9]*)\]$/.exec(type);
  if (!match) return null;
  return { base: match[1], length: match[2] };
}

function isDynamic(param: AbiParameter): boolean {
  const array = splitArray(param.type);
  if (array) {
    if (array.length === '') return true;
    return isDynamic({ ...param, type: array.base });
  }
  if (param.type === 'string' || param.type === 'bytes') return true;
  if (param.type === 'tuple') return (param.components ?? []).some(isDynamic);
  return false;
}

function encodeStatic(param: AbiParameter, value: AbiValue): string {
  const type = param.type;
  if (type === 'address') {
    const hex = stripHex(String(value));
    if (hex.length !== 40) throw new Error('address must be 20 bytes');
    return hex.padStart(64, '0');
  }
  if (type === 'bool') {
    const truth = value === true || value === 'true' || value === 1 || value === '1';
    return word(truth ? 1n : 0n);
  }
  const uint = /^uint([0-9]+)?$/.exec(type);
  if (uint) {
    const bits = uint[1] ? Number(uint[1]) : 256;
    const n = BigInt(value as bigint | number | string);
    if (n < 0n || n >= (1n << BigInt(bits))) throw new Error(`uint${bits} out of range`);
    return word(n);
  }
  const int = /^int([0-9]+)?$/.exec(type);
  if (int) {
    const bits = int[1] ? Number(int[1]) : 256;
    let n = BigInt(value as bigint | number | string);
    const min = -(1n << BigInt(bits - 1));
    const max = (1n << BigInt(bits - 1)) - 1n;
    if (n < min || n > max) throw new Error(`int${bits} out of range`);
    if (n < 0n) n = (1n << 256n) + n;
    return word(n);
  }
  const fixed = /^bytes([0-9]+)$/.exec(type);
  if (fixed) {
    const size = Number(fixed[1]);
    if (size < 1 || size > 32) throw new Error('invalid bytes size');
    const hex = stripHex(String(value));
    if (hex.length !== size * 2) throw new Error(`bytes${size} length mismatch`);
    return hex.padEnd(64, '0');
  }
  throw new Error(`unsupported type: ${type}`);
}

function encodeValue(param: AbiParameter, value: AbiValue): string {
  if (param.type === 'string') {
    const bytes = new TextEncoder().encode(String(value));
    return word(BigInt(bytes.length)) + padRight(bytesToHex(bytes));
  }
  if (param.type === 'bytes') {
    const hex = stripHex(String(value));
    return word(BigInt(hex.length / 2)) + padRight(hex);
  }
  const array = splitArray(param.type);
  if (array) {
    const items = Array.isArray(value) ? value : JSON.parse(String(value)) as AbiValue[];
    const element = { ...param, type: array.base };
    if (array.length === '') {
      return word(BigInt(items.length)) + encodeTuple(items.map(() => element), items);
    }
    const expected = Number(array.length);
    if (items.length !== expected) throw new Error(`expected ${expected} array items`);
    return encodeTuple(items.map(() => element), items);
  }
  if (param.type === 'tuple') {
    const components = param.components ?? [];
    const items = Array.isArray(value) ? value : JSON.parse(String(value)) as AbiValue[];
    if (items.length !== components.length) throw new Error('tuple length mismatch');
    return encodeTuple(components, items);
  }
  return encodeStatic(param, value);
}

function encodeTuple(params: AbiParameter[], values: AbiValue[]): string {
  if (params.length !== values.length) throw new Error('argument count mismatch');
  const encoded = params.map((param, index) => encodeValue(param, values[index]));
  let headSize = 0;
  for (let i = 0; i < params.length; i += 1) {
    headSize += isDynamic(params[i]) ? 32 : encoded[i].length / 2;
  }
  let head = '';
  let tail = '';
  for (let i = 0; i < params.length; i += 1) {
    if (isDynamic(params[i])) {
      head += word(BigInt(headSize + tail.length / 2));
      tail += encoded[i];
    } else {
      head += encoded[i];
    }
  }
  return head + tail;
}

export function encodeFunctionCall(abi: AbiEntry[], functionName: string, args: AbiValue[]): string {
  const entry = abi.find((item) => item.type === 'function' && item.name === functionName);
  if (!entry) throw new Error(`function not found: ${functionName}`);
  const inputs = entry.inputs ?? [];
  const signature = `${functionName}(${inputs.map((input) => input.type).join(',')})`;
  const selector = bytesToHex(keccak256(new TextEncoder().encode(signature))).slice(0, 8);
  return `0x${selector}${encodeTuple(inputs, args)}`;
}

export function parseAbi(text: string): AbiEntry[] {
  const parsed = JSON.parse(text) as AbiEntry[] | { abi: AbiEntry[] };
  const abi = Array.isArray(parsed) ? parsed : parsed.abi;
  if (!Array.isArray(abi)) throw new Error('ABI must be an array or an object with abi');
  return abi;
}
