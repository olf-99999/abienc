# abienc

Encode EVM function calldata from a JSON ABI without a web3 SDK.

## Quick start

```sh
git clone https://github.com/olf-99999/abienc.git
cd abienc
node --experimental-strip-types src/cli.ts erc20.json transfer --args 0x000000000000000000000000000000000000dEaD,100
```

```text
0xa9059cbb000000000000000000000000000000000000000000000000000000000000dead0000000000000000000000000000000000000000000000000000000000000064
```

The CLI reads the function entry, builds the canonical signature, hashes it with Keccak-256, and appends ABI-encoded arguments.

## Usage

```text
node --experimental-strip-types src/cli.ts <abi.json> <function> --args <value,value>
node --experimental-strip-types src/cli.ts <abi.json> --jsonl < calls.jsonl
```

| Input | Meaning |
| --- | --- |
| `<abi.json>` | A JSON array or an object with an `abi` array |
| `<function>` | Function name to look up in the ABI |
| `--args` | Comma-separated values in input order |
| `--jsonl` | Read one call record per line from stdin |

Arguments are converted by ABI type: integers become `bigint`, booleans accept `true`/`false`, arrays and tuples use JSON, and all other values stay as strings.

## JSONL streams

Each non-empty line must contain a function name and an argument array.

```json
{"function":"transfer","args":["0x000000000000000000000000000000000000dEaD",100]}
```

The command prints one calldata hex string per input record. Blank lines are skipped. A bad record stops the stream with exit code `3`.

## Project layout

```text
src/abi.ts      ABI parsing, Keccak-256, value encoding
src/cli.ts      argument parsing and JSONL streaming
tests/          encoder and selector checks
```

## Development and tests

```sh
node --experimental-strip-types --check src/abi.ts
node --experimental-strip-types --check src/cli.ts
node --experimental-strip-types --test tests/*.test.ts
```

The implementation uses only Node built-ins and erasable TypeScript syntax.

## Limitations and license

Fixed-size arrays, dynamic arrays, bytes, strings, tuples, and common integer widths are supported. Overloaded functions resolve to the first ABI entry with the requested name. String arguments cannot contain commas in `--args`; use JSONL for those values.

Released under the MIT license.
