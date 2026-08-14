import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { encodeFunctionCall, parseAbi, type AbiValue } from './abi.ts';

function usage(): string {
  return [
    'Usage:',
    '  node --experimental-strip-types src/cli.ts <abi.json> <function> --args <value,value>',
    '  node --experimental-strip-types src/cli.ts <abi.json> --jsonl < calls.jsonl',
  ].join(String.fromCharCode(10));
}

function splitArgs(text: string): AbiValue[] {
  if (text.trim() === '') return [];
  return text.split(',').map((part) => {
    const value = part.trim();
    if (value.startsWith('[') || value.startsWith('{')) return JSON.parse(value) as AbiValue;
    if (value === 'true') return true;
    if (value === 'false') return false;
    if (/^-?[0-9]+$/.test(value)) return BigInt(value);
    return value;
  });
}

function readJsonl(abiPath: string): number {
  const abi = parseAbi(readFileSync(abiPath, 'utf8'));
  const input = readFileSync(0, 'utf8');
  for (const rawLine of input.split(String.fromCharCode(10))) {
    const trimmed = rawLine.trim();
    if (trimmed === '') continue;
    const record = JSON.parse(trimmed) as { function?: string; name?: string; args?: AbiValue[]; arguments?: AbiValue[] };
    const name = record.function ?? record.name;
    if (!name) throw new Error('JSONL record needs function or name');
    const args = record.args ?? record.arguments ?? [];
    console.log(encodeFunctionCall(abi, name, args));
  }
  return 0;
}

export function main(argv: string[]): number {
  if (argv.length < 2) {
    console.error(usage());
    return 2;
  }
  const [abiPath, command, ...rest] = argv;
  try {
    if (command === '--jsonl') return readJsonl(abiPath);
    const index = rest.indexOf('--args');
    if (!command || index === -1) {
      console.error(usage());
      return 2;
    }
    const abi = parseAbi(readFileSync(abiPath, 'utf8'));
    const args = splitArgs(rest[index + 1] ?? '');
    console.log(encodeFunctionCall(abi, command, args));
    return 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 3;
  }
}

const entry = process.argv[1] ? pathToFileURL(process.argv[1]).href : '';
if (import.meta.url === entry) {
  process.exitCode = main(process.argv.slice(2));
}
