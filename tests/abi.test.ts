import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeFunctionCall, keccak256 } from '../src/abi.ts';

const erc20 = [
  {
    type: 'function',
    name: 'transfer',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
  },
];

test('keccak256 empty input', () => {
  assert.equal(Buffer.from(keccak256(new Uint8Array())).toString('hex'), 'c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470');
});

test('erc20 transfer selector and words', () => {
  const out = encodeFunctionCall(erc20, 'transfer', ['0x000000000000000000000000000000000000dEaD', 100n]);
  assert.equal(out.slice(0, 10), '0xa9059cbb');
  assert.equal(out.slice(10, 74), '000000000000000000000000000000000000000000000000000000000000dead');
  assert.equal(out.slice(74), '0000000000000000000000000000000000000000000000000000000000000064');
});

test('dynamic string uses offset and length', () => {
  const abi = [{ type: 'function', name: 'set', inputs: [{ type: 'string' }] }];
  const out = encodeFunctionCall(abi, 'set', ['hello']);
  assert.equal(out.slice(10, 74), '0000000000000000000000000000000000000000000000000000000000000020');
  assert.equal(out.slice(74, 138), '0000000000000000000000000000000000000000000000000000000000000005');
  assert.equal(out.slice(138, 202), '68656c6c6f000000000000000000000000000000000000000000000000000000');
});

test('dynamic array encodes length and items', () => {
  const abi = [{ type: 'function', name: 'sum', inputs: [{ type: 'uint256[]' }] }];
  const out = encodeFunctionCall(abi, 'sum', [[1n, 2n]]);
  assert.equal(out.slice(10, 74), '0000000000000000000000000000000000000000000000000000000000000020');
  assert.equal(out.slice(74, 138), '0000000000000000000000000000000000000000000000000000000000000002');
  assert.equal(out.slice(138, 202), '0000000000000000000000000000000000000000000000000000000000000001');
});
